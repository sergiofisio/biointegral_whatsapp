import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HumanHandoffEntity } from '../database/entities';

@Injectable()
export class HumanHandoffService {
  constructor(
    @InjectRepository(HumanHandoffEntity)
    private readonly handoffRepository: Repository<HumanHandoffEntity>,
  ) {}

  async createOrKeepOpen(leadId: string, reason: string) {
    const openHandoff = await this.handoffRepository.findOne({
      where: {
        leadId,
        resolved: false,
      },
      order: { createdAt: 'DESC' },
    });

    if (openHandoff) {
      return openHandoff;
    }

    return this.handoffRepository.save(
      this.handoffRepository.create({
        leadId,
        reason,
      }),
    );
  }

  async resolveOpenHandoffs(leadId: string) {
    await this.handoffRepository.update(
      {
        leadId,
        resolved: false,
      },
      {
        resolved: true,
        resolvedAt: new Date(),
      },
    );
  }
}
