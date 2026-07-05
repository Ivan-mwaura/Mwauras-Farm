import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { uuid } from '../utils/id';
import { NotFound } from '../errors/AppError';

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Generic table-backed CRUD service. Every master-data resource reuses this;
 * entity-specific concerns (validation, denormalised fields) are handled by the
 * Zod schema + a `prepare` hook in the router config.
 */
const clean = (data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));

/** `omit` strips sensitive columns (e.g. passwordHash) from every response. */
export function crudService(table: any, opts: { omit?: string[] } = {}) {
  const order = table.code ?? table.name ?? table.id;
  const strip = (row: any): any => {
    if (!row || !opts.omit?.length) return row;
    const clone: any = { ...row };
    for (const k of opts.omit) delete clone[k];
    return clone;
  };
  return {
    async list() {
      const rows = await db.select().from(table).orderBy(order);
      return opts.omit?.length ? rows.map(strip) : rows;
    },

    async getById(id: string) {
      const [row] = await db.select().from(table).where(eq(table.id, id));
      if (!row) throw NotFound('Not found');
      return strip(row);
    },

    async create(data: Record<string, unknown>) {
      const id = (data.id as string) ?? uuid();
      await db.insert(table).values({ ...clean(data), id });
      const [row] = await db.select().from(table).where(eq(table.id, id));
      return strip(row);
    },

    async update(id: string, data: Record<string, unknown>) {
      const { id: _omit, ...rest } = clean(data);
      await db.update(table).set(rest).where(eq(table.id, id));
      const [row] = await db.select().from(table).where(eq(table.id, id));
      if (!row) throw NotFound('Not found');
      return strip(row);
    },

    async remove(id: string) {
      await db.delete(table).where(eq(table.id, id));
      return { ok: true };
    },
  };
}

export type CrudService = ReturnType<typeof crudService>;
