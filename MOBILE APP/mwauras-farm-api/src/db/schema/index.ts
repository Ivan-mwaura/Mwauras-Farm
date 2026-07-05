/**
 * Schema barrel — every table-group is re-exported here so Drizzle and the
 * migration tooling see the full schema in one place.
 */
export * from './system';
export * from './core';
export * from './documents';
export * from './accounting';
export * from './masterdata';
export * from './inventory';
export * from './enterprise';
export * from './assets';
