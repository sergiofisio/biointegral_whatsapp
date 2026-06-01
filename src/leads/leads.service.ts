import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeadStatus, MessageIntent } from '../database/database.enums';
import { AutomationLogEntity, LeadEntity } from '../database/entities';
import { JsonValue } from '../database/json.types';
import { HumanHandoffService } from '../human-handoff/human-handoff.service';
import { GeneratedReply, IntentClassification } from '../openai/openai.schemas';
import { ListLeadsQuery } from './leads.schemas';

@Injectable()
export class LeadService {
  constructor(
    @InjectRepository(LeadEntity)
    private readonly leadRepository: Repository<LeadEntity>,
    @InjectRepository(AutomationLogEntity)
    private readonly automationLogRepository: Repository<AutomationLogEntity>,
    private readonly humanHandoffService: HumanHandoffService,
  ) {}

  async findOrCreateByPhone(phone: string, name?: string) {
    const existingLead = await this.leadRepository.findOne({ where: { phone } });

    if (existingLead) {
      if (name && existingLead.name !== name) {
        return this.leadRepository.save({
          ...existingLead,
          name,
        });
      }

      return existingLead;
    }

    return this.leadRepository.save(
      this.leadRepository.create({
        phone,
        name: name ?? null,
        source: 'whatsapp',
        lastMessageAt: new Date(),
      }),
    );
  }

  async getLeadWithHistory(id: string) {
    return this.leadRepository.findOne({
      where: { id },
      relations: {
        messages: true,
        handoffs: true,
        automationLogs: true,
      },
      order: {
        messages: { createdAt: 'ASC' },
        handoffs: { createdAt: 'DESC' },
        automationLogs: { createdAt: 'DESC' },
      },
    });
  }

  async updateLeadFromClassification(leadId: string, classification: IntentClassification) {
    const lead = await this.assertExists(leadId);

    lead.intent = classification.intent;
    lead.serviceInterest = emptyToNull(classification.serviceInterest);
    lead.painPoint = emptyToNull(classification.painPoint);
    lead.preferredModality =
      classification.preferredModality === 'unknown' ? null : classification.preferredModality;
    lead.needsHuman = classification.needsHuman;
    lead.status = nextStatusFromClassification(classification);
    lead.lastMessageAt = new Date();

    return this.leadRepository.save(lead);
  }

  async applyReplyOutcome(leadId: string, reply: GeneratedReply) {
    const lead = await this.assertExists(leadId);
    const suggestedService = emptyToNull(reply.suggestedService);

    lead.status = reply.nextStatus;
    lead.needsHuman = reply.needsHuman;

    if (suggestedService) {
      lead.serviceInterest = suggestedService;
    }

    if (reply.needsHuman) {
      lead.automationEnabled = false;
    }

    return this.leadRepository.save(lead);
  }

  async disableAutomation(leadId: string) {
    const lead = await this.assertExists(leadId);
    lead.automationEnabled = false;
    const savedLead = await this.leadRepository.save(lead);
    await this.logAutomationEvent(leadId, 'AUTOMATION_DISABLED', { manual: true });
    return savedLead;
  }

  async enableAutomation(leadId: string) {
    const lead = await this.assertExists(leadId);
    lead.automationEnabled = true;
    lead.needsHuman = false;
    lead.status = LeadStatus.QUALIFYING;
    const savedLead = await this.leadRepository.save(lead);

    await this.humanHandoffService.resolveOpenHandoffs(leadId);
    await this.logAutomationEvent(leadId, 'AUTOMATION_ENABLED', { manual: true });
    return savedLead;
  }

  async markNeedsHuman(leadId: string, reason: string) {
    const lead = await this.assertExists(leadId);
    lead.needsHuman = true;
    lead.automationEnabled = false;
    lead.status = LeadStatus.WAITING_HUMAN;
    const savedLead = await this.leadRepository.save(lead);

    await this.humanHandoffService.createOrKeepOpen(leadId, reason);
    await this.logAutomationEvent(leadId, 'HUMAN_HANDOFF', { reason });
    return savedLead;
  }

  async listLeads(pagination: ListLeadsQuery) {
    const skip = (pagination.page - 1) * pagination.limit;
    const [items, total] = await this.leadRepository.findAndCount({
      order: { updatedAt: 'DESC' },
      skip,
      take: pagination.limit,
    });

    return {
      items,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async updateStatus(leadId: string, status: LeadStatus) {
    const lead = await this.assertExists(leadId);

    lead.status = status;
    lead.needsHuman = status === LeadStatus.WAITING_HUMAN;
    if (status === LeadStatus.WAITING_HUMAN) {
      lead.automationEnabled = false;
    }

    const savedLead = await this.leadRepository.save(lead);

    if (status === LeadStatus.WAITING_HUMAN) {
      await this.humanHandoffService.createOrKeepOpen(leadId, 'Status alterado manualmente.');
    } else {
      await this.humanHandoffService.resolveOpenHandoffs(leadId);
    }

    await this.logAutomationEvent(leadId, 'STATUS_UPDATED', { status });
    return savedLead;
  }

  async assertExists(leadId: string) {
    const lead = await this.leadRepository.findOne({ where: { id: leadId } });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    return lead;
  }

  async logAutomationEvent(leadId: string, event: string, payload?: JsonValue) {
    return this.automationLogRepository.save(
      this.automationLogRepository.create({
        leadId,
        event,
        payload: payload ?? null,
      }),
    );
  }
}

function nextStatusFromClassification(classification: IntentClassification): LeadStatus {
  if (classification.needsHuman) {
    return LeadStatus.WAITING_HUMAN;
  }

  if (classification.intent === MessageIntent.SCHEDULE) {
    return LeadStatus.SCHEDULE_INTEREST;
  }

  const hasQualifiedSignals =
    Boolean(classification.serviceInterest.trim()) ||
    Boolean(classification.painPoint.trim()) ||
    classification.preferredModality !== 'unknown';

  return hasQualifiedSignals ? LeadStatus.QUALIFIED : LeadStatus.QUALIFYING;
}

function emptyToNull(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
