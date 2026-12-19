// Idempotent seed script for RAAH Supabase tables (resources, sources, documents).
// Run with Node 18+:
//   node --env-file=.env scripts/seed.mjs

import fs from 'node:fs';
import path from 'node:path';

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, '');
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  process.exit(1);
}

async function upsert(table, rows) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify(rows),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upsert to ${table} failed (${res.status}): ${text}`);
  }
}

const resourcesRaw = JSON.parse(fs.readFileSync(path.resolve('data/resources.json'), 'utf8'));
const resourceRows = resourcesRaw.map(({ source_url, ...rest }) => rest);
const sourceRows = resourcesRaw.map((r) => ({
  id: `src-${r.id}`,
  resource_id: r.id,
  url: r.source_url,
  fetched_at: new Date().toISOString(),
}));

const documentRows = JSON.parse(
  fs.readFileSync(path.resolve('data/documents/official-guides.json'), 'utf8')
);

await upsert('resources', resourceRows);
await upsert('sources', sourceRows);
await upsert('documents', documentRows);

console.log(
  `Seeded ${resourceRows.length} resources, ${sourceRows.length} sources, and ${documentRows.length} documents.`
);
