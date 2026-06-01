import { randomUUID } from 'node:crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { JsonValue } from '../json.types';
import { LeadEntity } from './lead.entity';

@Entity('AutomationLog')
@Index('AutomationLog_leadId_createdAt_idx', ['leadId', 'createdAt'])
export class AutomationLogEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  leadId!: string;

  @Column({ type: 'text' })
  event!: string;

  @Column({ type: 'jsonb', nullable: true })
  payload!: JsonValue | null;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt!: Date;

  @ManyToOne(() => LeadEntity, (lead) => lead.automationLogs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'leadId' })
  lead!: LeadEntity;

  @BeforeInsert()
  setId() {
    this.id ||= randomUUID();
  }
}
