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
import { MessageDirection, MessageIntent, MessageRole } from '../database.enums';
import { JsonValue } from '../json.types';
import { LeadEntity } from './lead.entity';

@Entity('ConversationMessage')
@Index('ConversationMessage_leadId_createdAt_idx', ['leadId', 'createdAt'])
export class ConversationMessageEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  leadId!: string;

  @Column({ type: 'text', nullable: true, unique: true })
  externalMessageId!: string | null;

  @Column({ type: 'enum', enum: MessageRole, enumName: 'MessageRole' })
  role!: MessageRole;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'enum', enum: MessageDirection, enumName: 'MessageDirection' })
  direction!: MessageDirection;

  @Column({ type: 'enum', enum: MessageIntent, enumName: 'MessageIntent', nullable: true })
  intent!: MessageIntent | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: JsonValue | null;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt!: Date;

  @ManyToOne(() => LeadEntity, (lead) => lead.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'leadId' })
  lead!: LeadEntity;

  @BeforeInsert()
  setId() {
    this.id ||= randomUUID();
  }
}
