import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutomationLogEntity, LeadEntity } from '../database/entities';
import { HumanHandoffModule } from '../human-handoff/human-handoff.module';
import { LeadsController } from './leads.controller';
import { LeadService } from './leads.service';

@Module({
  imports: [TypeOrmModule.forFeature([LeadEntity, AutomationLogEntity]), HumanHandoffModule],
  controllers: [LeadsController],
  providers: [LeadService],
  exports: [LeadService],
})
export class LeadsModule {}
