// Teste la migration du socle (V3) sur un PostgreSQL 15 ou 16 local, dans une base jetable :
//   PGHOST=localhost PGPORT=5432 PGUSER=postgres npm run supabase:tester
// Applique supabase/tests/00_auth_simule.sql (schéma auth simulé), les migrations, puis supabase/tests/01_politiques.sql.
// Ne jamais lancer sur la base Supabase de production.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const base = `socle_test_${process.pid}`;
const psql = (args, options = {}) => spawnSync('psql', ['-v', 'ON_ERROR_STOP=1', '-q', ...args], { stdio: 'inherit', ...options });

if (spawnSync('psql', ['--version']).status !== 0) {
  console.error('[supabase:tester] psql est introuvable : installez PostgreSQL (client et serveur) ou lancez ce test dans le conteneur.');
  process.exit(1);
}
if (psql(['-d', 'postgres', '-c', `create database ${base}`]).status !== 0) {
  console.error('[supabase:tester] Impossible de créer la base de test : vérifiez PGHOST, PGPORT et PGUSER.');
  process.exit(1);
}
const migrations = readdirSync('supabase/migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => join('supabase/migrations', f));
const fichiers = ['supabase/tests/00_auth_simule.sql', ...migrations, 'supabase/tests/01_politiques.sql'];
const r = psql(['-d', base, ...fichiers.flatMap((f) => ['-f', f])]);
psql(['-d', 'postgres', '-c', `drop database ${base}`]);
process.exit(r.status ?? 1);
