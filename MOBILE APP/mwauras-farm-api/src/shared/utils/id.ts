import { randomUUID } from 'node:crypto';

/** Canonical UUID v4 for primary keys. */
export const uuid = (): string => randomUUID();
