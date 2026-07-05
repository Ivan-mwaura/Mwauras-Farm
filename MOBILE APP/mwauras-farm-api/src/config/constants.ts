/** App-wide constants. */
export const MINOR_PER_UNIT = 100; // money: 1 KES = 100 minor units
export const MILLI = 1000; // quantity scale

export const DB_POOL_SIZE = 10; // tune to the host's connection limit
export const BCRYPT_ROUNDS = 10;

export const ROLES = ['owner', 'manager', 'clerk'] as const;
export type Role = (typeof ROLES)[number];
