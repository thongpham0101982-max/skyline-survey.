const { createClient } = require('@libsql/client');
require('dotenv').config();
const path = require('path');

async function applyColumns(client, label) {
  const columns = [
    { name: 'isCompleted', ddl: 'ALTER TABLE "Exam" ADD COLUMN "isCompleted" BOOLEAN NOT NULL DEFAULT false' },
    { name: 'completedAt', ddl: 'ALTER TABLE "Exam" ADD COLUMN "completedAt" DATETIME' },
    { name: 'completedBy', ddl: 'ALTER TABLE "Exam" ADD COLUMN "completedBy" TEXT' },
  ];

  const info = await client.execute('PRAGMA table_info("Exam")');
  const existing = new Set(info.rows.map((r) => String(r.name)));

  for (const col of columns) {
    if (existing.has(col.name)) {
      console.log(`[${label}] Column Exam.${col.name} already exists, skipping.`);
      continue;
    }
    await client.execute(col.ddl);
    console.log(`[${label}] Added column Exam.${col.name}`);
  }
}

async function run() {
  const localDbPath = path.resolve(process.cwd(), 'local.db').replace(/\\/g, '/');
  const localClient = createClient({ url: `file:${localDbPath}` });
  await applyColumns(localClient, 'local.db');

  const rawUrl = (process.env.TURSO_DATABASE_URL || process.env.TURSO_URL || '').trim().replace(/^["']|["']$/g, '');
  const rawToken = (process.env.TURSO_AUTH_TOKEN || '').trim().replace(/^["']|["']$/g, '');
  if (rawUrl && !rawUrl.startsWith('file:') && rawToken) {
    try {
      const tursoClient = createClient({
        url: rawUrl.replace(/^libsql:\/\//i, 'https://'),
        authToken: rawToken,
      });
      await applyColumns(tursoClient, 'Turso Cloud');
    } catch (err) {
      console.warn('[Turso Cloud] Sync warning (non-fatal):', err.message);
    }
  }
  console.log('Done.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
