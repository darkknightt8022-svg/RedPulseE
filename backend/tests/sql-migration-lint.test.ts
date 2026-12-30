import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');
const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const allSql = migrationFiles
  .map((file) => fs.readFileSync(path.join(migrationsDir, file), 'utf8'))
  .join('\n');

const REQUIRED_TABLES = [
  'profiles',
  'hospitals',
  'blood_banks',
  'donors',
  'blood_inventory',
  'blood_requests',
  'request_matches',
  'request_responses',
  'donor_appointments',
  'notifications',
  'audit_logs',
];

describe('SQL Migrations & Security Linting', () => {
  it('defines all 11 required tables', () => {
    for (const table of REQUIRED_TABLES) {
      assert.match(
        allSql,
        new RegExp(`CREATE TABLE public\\.${table}\\b`),
        `Missing CREATE TABLE public.${table}`
      );
    }
  });

  it('enables Row Level Security on all 11 tables', () => {
    for (const table of REQUIRED_TABLES) {
      assert.match(
        allSql,
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
        `Missing RLS enablement on public.${table}`
      );
    }
  });

  it('never uses deprecated auth.role() in RLS policies', () => {
    assert.equal(/\bauth\.role\s*\(/i.test(allSql), false);
  });

  it('enforces Level 1 and Level 2 matching only (no Level 3)', () => {
    assert.match(allSql, /CREATE TYPE public\.match_level_type AS ENUM \(\s*'level_1',\s*'level_2'\s*\)/);
    assert.equal(/level_3/i.test(allSql), false);
  });

  it('enforces security_invoker = true on views', () => {
    assert.match(allSql, /CREATE OR REPLACE VIEW public\.available_blood_stock_summary\s+WITH \(security_invoker = true\)/);
  });

  it('includes server-side urgency trigger on blood_requests', () => {
    assert.match(allSql, /CREATE TRIGGER trg_blood_requests_compute_urgency/);
  });
});
