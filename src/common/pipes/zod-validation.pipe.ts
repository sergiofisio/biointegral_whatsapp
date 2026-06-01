import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { ZodError, ZodSchema } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    const schema = metadata.metatype as unknown;

    if (!schema || typeof schema !== 'object' || !('safeParse' in schema)) {
      return value;
    }

    const result = (schema as ZodSchema).safeParse(value);

    if (!result.success) {
      throw new BadRequestException(formatZodError(result.error));
    }

    return result.data as unknown;
  }
}

function formatZodError(error: ZodError) {
  return error.errors.map((item) => `${item.path.join('.')}: ${item.message}`).join('; ');
}
