import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import {
  defaultCancellationHours,
  demoRooms,
  hashedDemoAccounts,
} from '../../fixtures.js';

/** @typedef {ReturnType<import('./database.js').openDatabase>} Database */
const version = '001_initial';
const migrationFile = new URL(
  '../../../db/migrations/001_initial.sql',
  import.meta.url,
);

/** @param {Database} db */
export async function migrate(db) {
  const ddl = await readFile(migrationFile, 'utf8');
  await db.transaction(async (client) => {
    await db.query(
      'migrations.lock',
      'SELECT pg_advisory_xact_lock(2026112302)',
      [],
      client,
    );
    await db.query(
      'migrations.ensure_table',
      'CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)',
      [],
      client,
    );
    const { rows } = await db.sql(
      'migrations.current',
      client,
    )`SELECT version FROM schema_migrations WHERE version = ${version}`;
    if (rows.length) return;
    await db.query('migrations.apply_initial', ddl, [], client);
    await db.sql(
      'migrations.save_version',
      client,
    )`INSERT INTO schema_migrations (version) VALUES (${version})`;
  });
}

/** @param {Database} db */
export function seed(db, accounts = hashedDemoAccounts()) {
  return db.transaction(async (client) => {
    for (const user of accounts) {
      await db.sql('seed.account', client)`
        INSERT INTO accounts (id, email, role, password_hash)
        VALUES (${user.id}, ${user.email}, ${user.role}, ${user.passwordHash}) ON CONFLICT (id) DO NOTHING`;
    }
    for (const room of demoRooms) {
      await db.sql('seed.room', client)`
        INSERT INTO rooms (id, number) VALUES (${room.id}, ${room.number}) ON CONFLICT (id) DO NOTHING`;
    }
    await db.sql('seed.settings', client)`
      INSERT INTO hotel_settings (singleton, minimum_cancellation_hours)
      VALUES (true, ${defaultCancellationHours}) ON CONFLICT (singleton) DO NOTHING`;
  });
}
