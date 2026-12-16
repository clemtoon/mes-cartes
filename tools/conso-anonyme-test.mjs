#!/usr/bin/env node
// Test automatique de l'anonymat : fabrique de fausses transcriptions pleines de textes « secrets » (prompt, prompt commençant
// par une parenthèse, description de sous-agent, dossier), lance la synchro en mode sec et échoue si un seul secret survit.
// Usage : node tools/conso-anonyme-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ici = path.dirname(fileURLToPath(import.meta.url));
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'conso-test-')), proj = path.join(d, 'p', 'sess-1');
fs.mkdirSync(path.join(proj, 'subagents'), { recursive: true });
const SECRETS = ['MOTDEPASSESECRET42', '(parenthese-secrete-abcdef)', 'DESCRIPTION-SOUS-AGENT-XYZ', 'dossier-prive-xyz'];
const u = (t, o = {}) => JSON.stringify({ type: 'user', sessionId: 'sess-1', cwd: '/home/x/' + SECRETS[3], timestamp: t, message: { content: o.txt }, ...o.extra });
const a = (t, id, extra = {}) => JSON.stringify({ type: 'assistant', sessionId: 'sess-1', cwd: '/home/x/' + SECRETS[3], timestamp: t, requestId: id, message: { model: 'claude-sonnet-5-5', usage: { input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 100 } }, ...extra });
fs.writeFileSync(path.join(d, 'p', 'sess-1.jsonl'), [
  u('2026-01-01T10:00:00Z', { txt: 'Bonjour ' + SECRETS[0] }), a('2026-01-01T10:00:05Z', 'r1'),
  u('2026-01-01T10:05:00Z', { txt: SECRETS[1] + ' fais ceci' }), a('2026-01-01T10:05:05Z', 'r2'),
  a('2026-01-01T10:05:09Z', 'r3', { agentId: 'ag1', isSidechain: true })].join('\n'));
fs.writeFileSync(path.join(proj, 'subagents', 'agent-ag1.meta.json'), JSON.stringify({ agentType: 'dev', description: SECRETS[2] }));
const out = path.join(d, 'sortie.json');
const r = spawnSync(process.execPath, [path.join(ici, 'conso-sync.mjs'), '--a-sec', out, d], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr.trim()); process.exit(1); }
const txt = fs.readFileSync(out, 'utf8'), j = JSON.parse(txt);
const rate = SECRETS.filter(s => txt.includes(s));
const titres = j.sessions[0].reqs.map(r => r.titre).join('|');
if (rate.length || titres !== 'Requête 1|Requête 2' || !txt.includes('"dev"')) { console.error('ÉCHEC anonymat : ' + (rate.join(', ') || 'titres = ' + titres)); process.exit(1); }
console.log('OK : aucun secret dans le JSON, titres = ' + titres);
fs.rmSync(d, { recursive: true });
