import { createZodDto as base } from 'nestjs-zod';
import type { z, ZodTypeAny } from 'zod';

export interface ZodDtoClass<T extends ZodTypeAny> {
  new (): z.infer<T>;
  schema: T;
  create(input: unknown): z.infer<T>;
}

/**
 * `nestjs-zod`'s `createZodDto` is typed against its bundled `@nest-zod/z`
 * fork; our schemas come from plain `zod` (shared with the mobile app). The
 * runtime only calls `.safeParse`/`.parse`, so this wrapper keeps the real
 * `zod` inferred type while satisfying the pipe.
 */
export function createZodDto<T extends ZodTypeAny>(schema: T): ZodDtoClass<T> {
  return base(schema as never) as unknown as ZodDtoClass<T>;
}
