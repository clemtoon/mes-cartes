#!/usr/bin/env node
// Serveur local « direct » : sert tools/conso.html et pousse en Server-Sent Events les sessions modifiées
// au fil de l'écriture des transcriptions de Claude Code. Aucune dépendance ; écoute sur 127.0.0.1 uniquement.
// Usage : node tools/conso-serve.mjs [dossier-de-transcriptions] [--port 8787]
// Même parseur que la page (extrait de son <script id="parseur">) : les appels sont dédupliqués par requestId.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const ip = args.indexOf('--port');
const port = +(ip >= 0 ? args.splice(ip, 2)[1] : 8787) || 8787;
const dossier = args[0] || path.join(os.homedir(), '.claude', 'projects');
if (!fs.existsSync(dossier)) { console.error('Dossier introuvable : ' + dossier); process.exit(1); }

const pageFic = path.join(ici, 'conso.html');
const Parseur = new Function(fs.readFileSync(pageFic, 'utf8').match(/<script id="parseur">([\s\S]*?)<\/script>/)[1] + '\nreturn Parseur;')();
const acc = Parseur.nouveau(); acc.touche = new Set();

/* Relecture incrémentale : on garde l'offset d'octets de chaque fichier et on ne lit que la suite,
   jusqu'à la dernière fin de ligne (une ligne à moitié écrite attend le prochain passage). */
const offs = new Map(), metasVues = new Map();
const lireSuite = f => {
  let taille; try { taille = fs.statSync(f).size; } catch { return; }
  let off = offs.get(f) || 0;
  if (taille < off) off = 0; // fichier tronqué : on repart du début
  if (taille === off) return;
  const fd = fs.openSync(f, 'r');
  try {
    while (off < taille) {
      const buf = Buffer.alloc(Math.min(8 << 20, taille - off)), n = fs.readSync(fd, buf, 0, buf.length, off);
      const fin = buf.lastIndexOf(10, n - 1);
      if (fin < 0) break;
      buf.toString('utf8', 0, fin).split('\n').forEach(l => Parseur.lire(acc, l));
      off += fin + 1;
    }
  } finally { fs.closeSync(fd); }
  offs.set(f, off);
};
// Le .meta.json d'un sous-agent donne son type (dev, designer…) ; il arrive parfois après sa première ligne.
const lireMeta = f => {
  let m; try { m = fs.statSync(f).mtimeMs; } catch { return; }
  if (metasVues.get(f) === m) return; metasVues.set(f, m);
  const id = path.basename(f).match(/^agent-(.+)\.meta\.json$/)?.[1], sess = f.split(path.sep).slice(-3, -2)[0];
  try { if (id) { Parseur.ajouterMeta(acc, id, JSON.parse(fs.readFileSync(f, 'utf8'))); if (sess) acc.touche.add(sess); } } catch {}
};
const balayer = () => {
  const rec = d => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) rec(p); else if (e.name.endsWith('.meta.json')) lireMeta(p); else if (e.name.endsWith('.jsonl')) lireSuite(p); } };
  rec(dossier);
};

/* Diffusion */
const clients = new Set();
const envoyer = (res, ss) => res.write('event: maj\ndata: ' + JSON.stringify({ sessions: ss }) + '\n\n');
const diffuser = () => {
  balayer();
  const ids = [...acc.touche]; acc.touche.clear();
  if (ids.length && clients.size) { const ss = Parseur.finir(acc, ids); clients.forEach(r => envoyer(r, ss)); }
};
let tempo = 0; const bientot = () => { clearTimeout(tempo); tempo = setTimeout(diffuser, 150); };
try { fs.watch(dossier, { recursive: true }, bientot).on('error', () => {}); } catch { /* repli : le balayage ci-dessous suffit */ }
setInterval(diffuser, 2000); // fs.watch est peu fiable (réseau, conteneurs) : on balaie aussi
balayer(); acc.touche.clear();

const FICS = { '/': [pageFic, 'text/html; charset=utf-8'], '/conso.html': [pageFic, 'text/html; charset=utf-8'] };
const polices = path.join(ici, '..', 'beta', 'fonts');
const srv = http.createServer((req, res) => {
  // Contre le « DNS rebinding » : seules les adresses locales sont acceptées (les transcriptions sont privées).
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) { res.writeHead(403).end(); return; }
  const u = req.url.split('?')[0];
  if (u === '/live') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 2000\n\n'); envoyer(res, Parseur.finir(acc)); clients.add(res);
    const k = setInterval(() => res.write(': ping\n\n'), 15000);
    req.on('close', () => { clearInterval(k); clients.delete(res); }); return;
  }
  let fic = FICS[u];
  const pol = u.match(/^\/beta\/fonts\/([\w-]+\.woff2)$/);
  if (pol) fic = [path.join(polices, pol[1]), 'font/woff2'];
  if (!fic || !fs.existsSync(fic[0])) { res.writeHead(404).end('Introuvable'); return; }
  res.writeHead(200, { 'Content-Type': fic[1], 'Cache-Control': 'no-cache' }); fs.createReadStream(fic[0]).pipe(res);
});
srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} déjà utilisé : essaie --port ${port + 1}` : e.message); process.exit(1); });
srv.listen(port, '127.0.0.1', () => console.log(`Conso en direct : http://localhost:${port}  (surveille ${dossier}, Ctrl+C pour arrêter)`));
