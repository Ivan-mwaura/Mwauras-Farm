import { boolean, index, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { pk, timestamps } from './_shared';

/** Application users (owner / manager / clerk). */
export const users = mysqlTable(
  'user',
  {
    id: pk(),
    name: varchar('name', { length: 120 }).notNull(),
    email: varchar('email', { length: 160 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    role: varchar('role', { length: 16 }).notNull().default('clerk'),
    active: boolean('active').notNull().default(true),
    ...timestamps,
  },
  (t) => ({
    emailIdx: index('user_email_idx').on(t.email),
  }),
);

/** Immutable audit trail — who did what, when (every create/post/void). */
export const auditLog = mysqlTable(
  'audit_log',
  {
    id: pk(),
    actorId: varchar('actor_id', { length: 36 }),
    actor: varchar('actor', { length: 120 }).notNull(),
    action: varchar('action', { length: 24 }).notNull(),
    entity: varchar('entity', { length: 40 }),
    entityId: varchar('entity_id', { length: 36 }),
    summary: varchar('summary', { length: 255 }).notNull(),
    ...timestamps,
  },
  (t) => ({
    entityIdx: index('audit_entity_idx').on(t.entity, t.entityId),
  }),
);

/** Key-value system settings (e.g. the accounting period-lock date). */
export const systemSettings = mysqlTable('system_setting', {
  id: varchar('id', { length: 64 }).primaryKey(),
  value: varchar('value', { length: 255 }),
  ...timestamps,
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
