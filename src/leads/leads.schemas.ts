import { z } from 'zod';
import { LeadStatus } from '../database/database.enums';

export const listLeadsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const leadIdParamSchema = z.object({
  id: z.string().min(1),
});

export const updateLeadStatusSchema = z.object({
  status: z.nativeEnum(LeadStatus),
});

export const handoffLeadSchema = z.object({
  reason: z.string().min(1).max(500).optional(),
});

export const updateAutomationSchema = z.object({
  enabled: z.boolean(),
});

export type ListLeadsQuery = z.infer<typeof listLeadsQuerySchema>;
