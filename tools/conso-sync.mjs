#!/usr/bin/env node
// Synchro « cloud » de la consommation : appelé par les hooks de .claude/settings.json (Stop, SubagentStop, SessionEnd).
// Lit les transcriptions de la session, en tire un JSON ANONYME (tokens, familles, types d'agents, heures ; jamais le texte
// des prompts, ni descriptions, ni chemins) et le pousse sur la branche orpheline `conso` (fichier conso.json), que
// tools/conso.html lit depuis n'importe quel appareil. Le dépôt est public : l'anonymat est vérifié avant chaque push.
// Sans dépendance. Ne doit JAMAIS gêner le hook : le travail se fait dans un processus détaché, toute erreur est avalée
// (journal : <tmp>/conso-sync.log), code de sortie 0. Jamais de --force ; l'arbre de travail et l'index réels ne sont pas touchés.
// Usage : node tools/conso-sync.mjs            (hook : lance le travail en tâche de fond puis rend la main)
//         node tools/conso-sync.mjs --a-sec <fichier.json> [dossier]   (test : écrit le JSON anonyme, sans git)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url));
const depot = path.resolve(ici, '..');
const tmp = os.tmpdir(), LOG = path.join(tmp, 'conso-sync.log'), ETAT = path.join(tmp, 'conso-sync.etat'), VERROU = path.join(tmp, 'conso-sync.verrou');
const DELAI = 20000; // pas plus d'un push toutes les 20 s
const journal = m => { try { if (fs.existsSync(LOG) && fs.statSync(LOG).size > 100000) fs.truncateSync(LOG); fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); } catch {} };

const Parseur = new Function(fs.readFileSync(path.join(ici, 'conso.html'), 'utf8').match(/<script id="parseur">([\s\S]*?)<\/script>/)[1] + '\nreturn Parseur;')();

/* ---------- Lecture des transcriptions ---------- */
const lireTout = async dossier => {
  const fichiers = [];
  const parcourir = d => { let e; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) parcourir(p); else if (x.name.endsWith('.jsonl') || x.name.endsWith('.meta.json')) fichiers.push(p); } };
  parcourir(dossier);
  const acc = Parseur.nouveau();
  for (const f of fichiers.filter(f => f.endsWith('.meta.json'))) {
    const id = path.basename(f).match(/^agent-(.+)\.meta\.json$/)?.[1];
    try { if (id) Parseur.ajouterMeta(acc, id, JSON.parse(fs.readFileSync(f, 'utf8'))); } catch {}
  }
  for (const f of fichiers.filter(f => f.endsWith('.jsonl'))) {
    const rl = readline.createInterface({ input: fs.createReadStream(f, { encoding: 'utf8' }), crlfDelay: Infinity });
    for await (const l of rl) Parseur.lire(acc, l);
  }
  return Parseur.finir(acc);
};

/* ---------- Anonymat : vérification finale ---------- */
// Structurelle (titres = « Requête N » ou constante entre parenthèses, descriptions et dossier vides), puis par recherche
// des textes d'origine (titres, descriptions, nom de dossier) dans le JSON final. Lève une erreur au moindre doute.
const CONST = ['(avant la première requête)', '(session sans requête lisible)'];
const verifier = (json, brut) => {
  const d = JSON.parse(json);
  for (const S of d.sessions) {
    if (S.p) throw new Error('dossier non vidé');
    for (const r of S.reqs) if (!(/^Requête \d+$/.test(r.titre) || CONST.includes(r.titre))) throw new Error('titre non anonyme');
    for (const m of S.mis) if (m.d) throw new Error('description non vidée');
  }
  const sens = new Set();
  for (const S of brut) { if (S.p) sens.add(S.p); S.reqs.forEach(r => sens.add(r.titre)); S.mis.forEach(m => sens.add(m.d)); }
  for (const t of sens) if (t && t.length >= 6 && !/^Requête \d+$/.test(t) && !CONST.includes(t) && json.includes(t)) throw new Error('texte d\'origine retrouvé dans le JSON');
};

/* ---------- Fusion (même règle que la page : session la plus complète gagne) ---------- */
const nbAppels = S => S.reqs.reduce((s, R) => s + R.b.reduce((a, b) => a + b[8], 0), 0);
const fusionne = (base, neuves) => { const m = new Map(base.map(s => [s.id, s]));
  for (const s of neuves) { const o = m.get(s.id); if (!o || s.t1 > o.t1 || nbAppels(s) > nbAppels(o)) m.set(s.id, s); }
  return [...m.values()].sort((a, b) => a.t0 - b.t0); };

const construire = async (dossier, existant) => {
  const brut = await lireTout(dossier), locales = Parseur.anonymise(brut);
  const sessions = fusionne(existant, locales);
  const json = JSON.stringify({ v: 1, sessions });
  verifier(json, brut);
  return json;
};

/* ---------- Git (plomberie : ni arbre de travail ni index réel) ---------- */
const git = (args, o = {}) => execFileSync('git', args, { cwd: depot, encoding: 'utf8', timeout: 40000, stdio: ['pipe', 'pipe', 'pipe'], ...o });
const lireDistant = () => { try { git(['fetch', '--quiet', 'origin', 'conso']); } catch { return { sessions: [], parent: null, brut: null }; } // branche absente au premier passage
  try { const brut = git(['show', 'origin/conso:conso.json']); const d = JSON.parse(brut); return { sessions: Array.isArray(d.sessions) ? d.sessions : [], parent: git(['rev-parse', 'origin/conso']).trim(), brut }; }
  catch { return { sessions: [], parent: git(['rev-parse', '--verify', '-q', 'origin/conso']).trim(), brut: null }; } };
const commit = (json, parent) => {
  const idx = path.join(tmp, 'conso-sync-index-' + process.pid), env = { ...process.env, GIT_INDEX_FILE: idx };
  if (!git(['config', 'user.name']).trim()) Object.assign(env, { GIT_AUTHOR_NAME: 'conso', GIT_COMMITTER_NAME: 'conso', GIT_AUTHOR_EMAIL: 'conso@users.noreply.github.com', GIT_COMMITTER_EMAIL: 'conso@users.noreply.github.com' });
  try {
    const blob = git(['hash-object', '-w', '--stdin'], { input: json }).trim();
    git(['update-index', '--add', '--cacheinfo', `100644,${blob},conso.json`], { env });
    const arbre = git(['write-tree'], { env }).trim();
    return git(['commit-tree', arbre, ...(parent ? ['-p', parent] : []), '-m', 'conso : mise à jour'], { env }).trim();
  } finally { try { fs.unlinkSync(idx); } catch {} }
};

const dormir = ms => new Promise(r => setTimeout(r, ms));
const travail = async () => {
  // Verrou : un seul synchroniseur à la fois ; un verrou de plus de 3 minutes est considéré comme abandonné.
  try { if (Date.now() - fs.statSync(VERROU).mtimeMs > 180000) fs.unlinkSync(VERROU); } catch {}
  let fd; try { fd = fs.openSync(VERROU, 'wx'); } catch { return; } // déjà en cours : celui-là lira de toute façon les dernières transcriptions
  try {
    // Limite de fréquence : plutôt que d'abandonner (on perdrait la fin de session), on attend la fin du délai, puis on lit.
    let dernier = 0; try { dernier = +fs.readFileSync(ETAT, 'utf8') || 0; } catch {}
    const reste = dernier + DELAI - Date.now(); if (reste > 0) await dormir(reste);
    const dossier = path.join(os.homedir(), '.claude', 'projects');
    for (let essai = 0; essai < 3; essai++) { // 1 essai + 2 reprises si une autre session a poussé entre-temps
      const dist = lireDistant(), json = await construire(dossier, dist.sessions);
      if (dist.brut !== null && JSON.stringify({ v: 1, sessions: dist.sessions }) === json) { journal('inchangé'); break; }
      const c = commit(json, dist.parent);
      try { git(['push', '--quiet', 'origin', `${c}:refs/heads/conso`]); journal('poussé ' + c.slice(0, 7) + ' (' + json.length + ' o)'); break; }
      catch (e) { journal('push refusé (essai ' + (essai + 1) + ') : ' + String(e.stderr || e.message).split('\n')[0]); }
    }
    fs.writeFileSync(ETAT, String(Date.now()));
  } finally { try { fs.closeSync(fd); fs.unlinkSync(VERROU); } catch {} }
};

/* ---------- Point d'entrée ---------- */
const args = process.argv.slice(2);
try {
  if (args[0] === '--a-sec') { // test : pas de git, erreurs visibles
    const json = await construire(args[2] || path.join(os.homedir(), '.claude', 'projects'), []);
    fs.writeFileSync(args[1], json); console.log('Écrit : ' + args[1]);
  } else if (args[0] === '--travail') {
    await travail().catch(e => journal('erreur : ' + (e && e.message)));
  } else {
    spawn(process.execPath, [fileURLToPath(import.meta.url), '--travail'], { detached: true, stdio: 'ignore', cwd: depot }).unref();
  }
} catch (e) {
  if (args[0] === '--a-sec') { console.error('ÉCHEC : ' + e.message); process.exitCode = 1; } else journal('erreur : ' + (e && e.message));
}
