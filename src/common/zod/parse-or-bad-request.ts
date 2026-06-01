import { BadRequestException } from '@nestjs/common';
import { z, ZodTypeAny } from 'zod';

export function parseOrBadRequest<TSchema extends ZodTypeAny>(
  schema: TSchema,
  value: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new BadRequestException(
      result.error.errors.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
    );
  }

  const parsed: z.output<TSchema> = result.data;
  return parsed;
}
