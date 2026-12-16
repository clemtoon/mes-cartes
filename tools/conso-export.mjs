#!/usr/bin/env node
// Exporte la consommation de tokens de Claude Code dans un petit fichier conso-AAAA-MM-JJ.json
// (sans les transcriptions complètes) que la page tools/conso.html sait charger.
// Usage : node tools/conso-export.mjs [dossier-de-transcriptions] [--out dossier-de-sortie]
// Par défaut : ~/.claude/projects (récursif). Sans dépendance.
// --anonyme : sans le texte des requêtes (« Requête N »), ni descriptions de missions, ni dossier de travail.
// Le parseur n'existe qu'en un exemplaire : le <script id="parseur"> de conso.html, extrait et exécuté ici.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const anonyme = args.includes('--anonyme') && args.splice(args.indexOf('--anonyme'), 1);
const io = args.indexOf('--out');
const sortie = io >= 0 ? args.splice(io, 2)[1] : '.';
const dossier = args[0] || path.join(os.homedir(), '.claude', 'projects');

const page = fs.readFileSync(path.join(ici, 'conso.html'), 'utf8');
const m = page.match(/<script id="parseur">([\s\S]*?)<\/script>/);
if (!m) { console.error('conso.html : <script id="parseur"> introuvable'); process.exit(1); }
const Parseur = new Function(m[1] + '\nreturn Parseur;')();

// Parcours récursif ; un dossier illisible est ignoré plutôt que d'arrêter l'export.
const fichiers = [];
const parcourir = d => {
  let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) parcourir(p);
    else if (e.name.endsWith('.jsonl') || e.name.endsWith('.meta.json')) fichiers.push(p);
  }
};
if (!fs.existsSync(dossier)) { console.error('Dossier introuvable : ' + dossier); process.exit(1); }
parcourir(dossier);

const acc = Parseur.nouveau();
// Les .meta.json d'abord : ils donnent le type d'agent (dev, designer…) à chaque sous-agent.
for (const f of fichiers.filter(f => f.endsWith('.meta.json'))) {
  const id = path.basename(f).match(/^agent-(.+)\.meta\.json$/)?.[1];
  try { if (id) Parseur.ajouterMeta(acc, id, JSON.parse(fs.readFileSync(f, 'utf8'))); } catch {}
}
const jsonl = fichiers.filter(f => f.endsWith('.jsonl'));
for (const f of jsonl) {
  const rl = readline.createInterface({ input: fs.createReadStream(f, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const l of rl) Parseur.lire(acc, l);
}
const sessions = anonyme ? Parseur.anonymise(Parseur.finir(acc)) : Parseur.finir(acc);
const jour = new Date().toISOString().slice(0, 10);
const fic = path.join(sortie, `conso-${jour}.json`);
fs.writeFileSync(fic, JSON.stringify({ v: 1, genere: new Date().toISOString(), sessions }));

let tok = 0, usd = 0, nreq = 0;
for (const s of sessions) for (const r of s.reqs) { nreq++; for (const b of r.b) { tok += b[3] + b[4] + b[5] + b[6] + b[7]; usd += Parseur.cout(b, Parseur.PRIX); } }
console.log(`${jsonl.length} transcription(s) lue(s), ${acc.ignorees} ligne(s) invalide(s) ignorée(s)`);
console.log(`${sessions.length} session(s), ${nreq} requête(s), ${tok.toLocaleString('fr-FR')} tokens, ~${usd.toFixed(2)} $ (estimation)`);
console.log(`Écrit : ${fic} (${(fs.statSync(fic).size / 1024).toFixed(1)} Ko). ${anonyme ? 'Anonyme.' : 'Attention : il contient le début de tes requêtes.'}`);
