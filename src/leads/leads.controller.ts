import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { parseOrBadRequest } from '../common/zod/parse-or-bad-request';
import { LeadService } from './leads.service';
import {
  handoffLeadSchema,
  leadIdParamSchema,
  listLeadsQuerySchema,
  updateAutomationSchema,
  updateLeadStatusSchema,
} from './leads.schemas';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leadService: LeadService) {}

  @Get()
  async listLeads(@Query() query: unknown) {
    const pagination = parseOrBadRequest(listLeadsQuerySchema, query);
    return this.leadService.listLeads(pagination);
  }

  @Get(':id')
  async getLead(@Param() params: unknown) {
    const { id } = parseOrBadRequest(leadIdParamSchema, params);
    const lead = await this.leadService.getLeadWithHistory(id);

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    return lead;
  }

  @Patch(':id/status')
  async updateStatus(@Param() params: unknown, @Body() body: unknown) {
    const { id } = parseOrBadRequest(leadIdParamSchema, params);
    const { status } = parseOrBadRequest(updateLeadStatusSchema, body);
    return this.leadService.updateStatus(id, status);
  }

  @Post(':id/handoff')
  async handoff(@Param() params: unknown, @Body() body: unknown) {
    const { id } = parseOrBadRequest(leadIdParamSchema, params);
    const { reason } = parseOrBadRequest(handoffLeadSchema, body ?? {});
    return this.leadService.markNeedsHuman(id, reason ?? 'Handoff manual solicitado.');
  }

  @Patch(':id/automation')
  async updateAutomation(@Param() params: unknown, @Body() body: unknown) {
    const { id } = parseOrBadRequest(leadIdParamSchema, params);
    const { enabled } = parseOrBadRequest(updateAutomationSchema, body);

    if (enabled) {
      return this.leadService.enableAutomation(id);
    }

    return this.leadService.disableAutomation(id);
  }
}
