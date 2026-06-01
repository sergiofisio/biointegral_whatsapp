import { randomUUID } from 'node:crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AutomationLogEntity } from './automation-log.entity';
import { ConversationMessageEntity } from './conversation-message.entity';
import { HumanHandoffEntity } from './human-handoff.entity';
import { LeadStatus, MessageIntent } from '../database.enums';

@Entity('Lead')
export class LeadEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text', nullable: true })
  name!: string | null;

  @Column({ type: 'text', unique: true })
  phone!: string;

  @Column({ type: 'enum', enum: LeadStatus, enumName: 'LeadStatus', default: LeadStatus.NEW })
  status!: LeadStatus;

  @Column({ type: 'enum', enum: MessageIntent, enumName: 'MessageIntent', nullable: true })
  intent!: MessageIntent | null;

  @Column({ type: 'text', nullable: true })
  serviceInterest!: string | null;

  @Column({ type: 'text', nullable: true })
  painPoint!: string | null;

  @Column({ type: 'text', nullable: true })
  preferredModality!: string | null;

  @Column({ type: 'text', default: 'whatsapp' })
  source!: string;

  @Column({ type: 'boolean', default: true })
  automationEnabled!: boolean;

  @Column({ type: 'boolean', default: false })
  needsHuman!: boolean;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  lastMessageAt!: Date | null;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt!: Date;

  @OneToMany(() => ConversationMessageEntity, (message) => message.lead)
  messages!: ConversationMessageEntity[];

  @OneToMany(() => HumanHandoffEntity, (handoff) => handoff.lead)
  handoffs!: HumanHandoffEntity[];

  @OneToMany(() => AutomationLogEntity, (log) => log.lead)
  automationLogs!: AutomationLogEntity[];

  @BeforeInsert()
  setId() {
    this.id ||= randomUUID();
  }
}
