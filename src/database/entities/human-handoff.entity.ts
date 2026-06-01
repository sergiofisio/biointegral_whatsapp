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
import { LeadEntity } from './lead.entity';

@Entity('HumanHandoff')
@Index('HumanHandoff_leadId_resolved_idx', ['leadId', 'resolved'])
export class HumanHandoffEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  leadId!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'boolean', default: false })
  resolved!: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt!: Date;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  resolvedAt!: Date | null;

  @ManyToOne(() => LeadEntity, (lead) => lead.handoffs, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'leadId' })
  lead!: LeadEntity;

  @BeforeInsert()
  setId() {
    this.id ||= randomUUID();
  }
}
