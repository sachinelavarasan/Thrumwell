import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Opt a route out of the gateway access-token check (health, privacy). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
