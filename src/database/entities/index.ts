import { AutomationLogEntity } from './automation-log.entity';
import { ConversationMessageEntity } from './conversation-message.entity';
import { HumanHandoffEntity } from './human-handoff.entity';
import { LeadEntity } from './lead.entity';
import { ServiceEntity } from './service.entity';

export const databaseEntities = [
  LeadEntity,
  ConversationMessageEntity,
  ServiceEntity,
  HumanHandoffEntity,
  AutomationLogEntity,
];

export {
  AutomationLogEntity,
  ConversationMessageEntity,
  HumanHandoffEntity,
  LeadEntity,
  ServiceEntity,
};
