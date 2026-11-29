import { pgTable, pgPolicy, uuid, text, varchar, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const userIdentities = pgTable('user_identities', {
  id: uuid('id').defaultRandom().primaryKey(),
  issuer: text('issuer').notNull(),
  externalId: text('external_id').notNull(),
}, table => ({
  identity: uniqueIndex('user_identities_issuer_external_id').on(table.issuer, table.externalId),
  isolation: pgPolicy('identity_owner', {
    for: 'all',
    using: sql`${table.issuer} = current_setting('orbit.issuer', true) AND ${table.externalId} = current_setting('orbit.subject', true)`,
    withCheck: sql`${table.issuer} = current_setting('orbit.issuer', true) AND ${table.externalId} = current_setting('orbit.subject', true)`,
  }),
})).enableRLS();

export const subjects = pgTable('subjects', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => userIdentities.id),
  name: varchar('name', { length: 100 }).notNull(),
  teacher: varchar('teacher', { length: 100 }).notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => ({
  owner: index('subjects_user_id_idx').on(table.userId),
  isolation: pgPolicy('subject_owner', {
    for: 'all',
    using: sql`${table.userId} = nullif(current_setting('orbit.user_id', true), '')::uuid`,
    withCheck: sql`${table.userId} = nullif(current_setting('orbit.user_id', true), '')::uuid`,
  }),
})).enableRLS();
