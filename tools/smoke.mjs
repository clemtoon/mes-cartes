// Harnais de test : ouvre l'app (beta/ par défaut, ou la racine avec « . ») dans Chromium (Playwright) avec une base Supabase
// simulée et une date figée.
// Usage : node tools/smoke.mjs <dossier de sortie> [dossier de l'app = beta]   → captures (.png), textes (.txt) et summary.json.
// Le dossier de l'app est relatif à la racine du dépôt : « beta » pour la beta, « . » pour l'app principale.
// Code de sortie 1 si une erreur JS / console est apparue ou si une étape a échoué ; comparer deux dossiers avec tools/compare.mjs.
import { createRequire } from 'module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const outDir = process.argv[2];
if (!outDir) { console.error('Usage : node tools/smoke.mjs <outDir> [appDir=beta]'); process.exit(2); }
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(REPO, process.argv[3] || 'beta');
// Sortie dans le dépôt : les captures finissaient publiées avec la beta (« smoke.mjs beta » écrivait dans beta/).
if (!path.relative(REPO, path.resolve(outDir)).startsWith('..')) { console.error('Dossier de sortie hors du dépôt, ex. le scratchpad'); process.exit(2); }
fs.mkdirSync(outDir, { recursive: true });
if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.error(`Pas d'index.html dans ${ROOT}`); process.exit(2); }
const started = Date.now();

// ---------- Serveur statique ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp', '.gif': 'image/gif', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ---------- Images factices ----------
function png(w, h, [r, g, b]) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; // 8 bits, RGB
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const CARD_PNG = png(20, 28, [70, 130, 180]), SPRITE_PNG = png(8, 8, [220, 90, 60]);
// GIF 1×1, une image, délai 10/100 s (bloc 21 F9 04).
const GIF = Buffer.from('47494638396101000100800000ff0000ffffff21f904000a000000002c00000000010001000002024401003b', 'hex');

// ---------- Base simulée ----------
const HEAD = ['Nom', 'Date', 'ED1', 'Holo', 'Achat', 'Frais', 'FDP', 'Total', '+15%', '+30%', '+50%', 'Vente', 'Marge', 'Marge %', 'Image', 'Vendeur', 'UID', 'Vendu le', 'Binder', 'Note', 'Etat', 'Ref'];
const fr = n => n.toFixed(2).replace('.', ',');
// [nom, date, ed1, holo, achat, frais, fdp, img, vendeur, uid, binder, note, cond, ref, vente, vendu le]
function row(name, date, ed1, holo, achat, frais, fdp, img, seller, uid, binder, note, cond, ref, vente = '', soldOn = '') {
  const t = achat + frais + fdp, r = Array(22).fill('');
  Object.assign(r, [name, date, ed1 ? 'x' : '', holo ? 'x' : '', fr(achat), fr(frais), fr(fdp), fr(t) + ' €',
    String(Math.round(t * 1.15)), String(Math.round(t * 1.3)), String(Math.round(t * 1.5))]);
  r[14] = img; r[15] = seller; r[16] = uid; r[18] = binder ? 'x' : ''; r[19] = note; r[20] = cond; r[21] = ref;
  if (vente !== '') {
    r[11] = fr(vente); r[12] = fr(vente - t) + ' €'; r[13] = ((vente - t) / t * 100).toFixed(1).replace('.', ',') + '%'; r[17] = soldOn;
  }
  return r;
}
const ROWS = [HEAD,
  // À vendre
  row('Dracaufeu', '02/12/2026', false, true, 180, 5, 4, 'base/base1/4', 'Vinted · jean42', 'a0000001', false, 'Petite rayure au dos', 'EX', 'B1-4'),
  row('Pikachu', '10/12/2026', false, false, 2, 0.7, 0, 'base/base1/58', 'Vinted · lea_tcg', 'a0000002', false, '', 'NM', 'B1-58'),
  row('Pikachu', '11/12/2026', false, false, 3, 0.7, 2.5, 'base/base1/58', 'Vinted · lea_tcg', 'a0000003', false, '', 'LP', 'B1-58-2'),
  row('Mew', '20/11/2026', false, false, 15, 1.2, 3, 'en/base/basep/8', 'eBay · mewfan', 'a0000004', false, '', 'MT', 'P-8'),
  row('Typhlosion', '05/09/2026', true, true, 45, 2.3, 4, 'neo/neo1/17', 'Whatnot · neo_shop', 'a0000005', false, '', 'GD', 'N1-17'),
  row('Professeur Chen', '02/03/2026', true, false, 4, 0, 0, 'base/base1/88', 'Autre · brocante', 'a0000006', false, 'Carte qui dort', 'PL', 'B1-88'),
  row('Lot de vieilles cartes', '14/12/2026', false, false, 12, 0, 0, '', 'Vinted · bob', 'a0000007', false, '', '', ''),
  row('Dracaufeu obscur', '28/11/2026', false, true, 60, 3.1, 4.5, 'base/base5/4', 'Vinted · rocket', 'a0000008', false, '', 'PO', 'B5-4'),
  // Vendues
  row('Tortank', '05/01/2026', false, true, 40, 2, 4, 'base/base1/2', 'Vinted · jean42', 'b0000001', false, '', 'NM', 'B1-2', 80, '20/01/2026'),
  row('Alakazam', '10/02/2026', true, true, 70, 3.5, 4, 'base/base1/1', 'eBay · kanto', 'b0000002', false, '', 'EX', 'B1-1', 60, '15/03/2026'),
  row('Lugia', '01/04/2026', false, true, 90, 4, 5, 'neo/neo1/9', 'Vinted · johto', 'b0000003', false, '', 'NM', 'N1-9', 150, '22/05/2026'),
  row('Pikachu', '12/05/2026', false, false, 1, 0.7, 0, 'base/base1/58', 'Vinted · lea_tcg', 'b0000004', false, '', 'GD', 'B1-58', 5, '30/06/2026'),
  row('Léviator', '03/07/2026', false, true, 55, 2.8, 4, 'base/base1/6', 'Whatnot · gyara', 'b0000005', false, '', 'LP', 'B1-6', 50, '18/08/2026'),
  row('Mew', '15/08/2026', false, false, 8, 1, 3, 'en/base/basep/9', 'Vinted · mewfan', 'b0000006', false, '', 'NM', 'P-9', 30, '02/10/2026'),
  row('Entei', '20/09/2026', true, true, 35, 2, 4, 'neo/neo3/6', 'Vinted · neo_shop', 'b0000007', false, '', 'MT', 'N3-6', 41, '05/11/2026'),
  row('Carte sans image', '01/11/2026', false, false, 5, 0, 0, '', 'Autre · ami', 'b0000008', false, '', '', '', 4, '01/12/2026'),
  row('Leveinard', '15/10/2026', false, true, 25, 1.5, 3, 'base/base1/3', 'eBay · kanto', 'b0000009', false, '', 'EX', 'B1-3', 60, '10/12/2026'),
  // Binder
  row('Nidoran ♀', '04/04/2026', true, false, 3, 0.7, 0, 'base/base2/57', 'Vinted · nido', 'c0000001', true, '', 'NM', 'B2-57'),
  row('Magicarpe Brillant', '18/06/2026', false, true, 30, 1.8, 4, 'neo/neo3/66', 'Vinted · shiny', 'c0000002', true, '', 'EX', 'N3-66'),
  row('Professeur Orme', '10/07/2026', false, false, 1, 0, 0, 'neo/neo1/96', 'Autre · brocante', 'c0000003', true, '', 'GD', 'N1-96'),
  row('Dracaufeu', '20/02/2026', false, true, 200, 5, 5, 'base/base1/4', 'eBay · kanto', 'c0000004', true, 'Pièce maîtresse', 'NM', 'B1-4'),
];
const INBOX = [{ txn: 't1', date: '2026-12-01', seller: 'bob', items: ['Pikachu 58/102', 'Mew black star promo holo'], article: '20', frais: '1,50', fdp: '3', total: '24,50' }];

// ---------- Navigateur ----------
const errors = [], steps = [], apiCalls = [], aborted = new Set();
let down = 0; // > 0 : les N prochains enregistrements reçoivent un 503 (base en panne)
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce',
  locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' });
await context.addInitScript(() => { if (!localStorage.getItem('key')) localStorage.setItem('key', '0123456789abcdef0123'); });
await context.route('**/*', async route => {
  const req = route.request(), url = req.url();
  if (url.startsWith(BASE)) return route.continue();
  if (url.startsWith('https://kgxxqzmpqseaukqybikt.supabase.co/rest/v1/rpc/api')) {
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST' } });
    let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
    if (down > 0 && body.action !== 'rows') { down--; return route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' }); }
    apiCalls.push({ action: body.action, args: body.args });
    const res = body.action === 'rows' ? { data: ROWS, inbox: INBOX } : { data: ROWS };
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(res) });
  }
  const cors = { 'Access-Control-Allow-Origin': '*' };
  if (url.startsWith('https://assets.tcgdex.net/')) return route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: CARD_PNG });
  if (url.startsWith('https://raw.githubusercontent.com/')) return url.endsWith('.gif')
    ? route.fulfill({ status: 200, contentType: 'image/gif', headers: cors, body: GIF })
    : route.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: SPRITE_PNG });
  if (url.startsWith('https://api.tcgdex.net/')) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ pricing: { cardmarket: { avg30: 10 } } }) });
  aborted.add(url.split('?')[0]);
  return route.abort();
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
await page.clock.setFixedTime(new Date('2026-12-16T12:00:00+01:00'));
page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));
page.on('console', m => { if (m.type() === 'error' && !/status of 503/.test(m.text())) errors.push('console: ' + m.text() + (m.location().url ? ' @ ' + m.location().url : '')); });
// Fichier local introuvable (chemin d'image, de données ou de police oublié après un déplacement) : erreur, même si l'app le tolère.
page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) errors.push(`http ${r.status()}: ${r.url().slice(BASE.length)}`); });

const wait = ms => page.waitForTimeout(ms);
async function step(name, fn) {
  const t = Date.now();
  try { const note = await fn(); steps.push({ name, ok: true, ms: Date.now() - t, ...(note ? { note } : {}) }); }
  catch (e) {
    steps.push({ name, ok: false, ms: Date.now() - t, error: String(e.message || e).split('\n')[0] }); console.error(`✗ ${name}: ${e.message}`);
    await page.screenshot({ path: path.join(outDir, 'FAIL-' + steps.length + '.png') }).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
}
// Images : toutes chargées (les « lazy » hors écran aussi) avant une capture, pour des captures identiques d'une fois sur l'autre.
async function settle(ms = 400) {
  await wait(ms);
  await page.evaluate(async () => {
    document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager');
    await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 3000); })));
    await document.fonts.ready;
  });
  await wait(50);
}
const text = sel => page.evaluate(s => { const n = document.querySelector(s); return n ? n.innerText : ''; }, sel);
async function dump(name) {
  await settle();
  await page.screenshot({ path: path.join(outDir, name + '.png'), fullPage: true, animations: 'disabled' });
  fs.writeFileSync(path.join(outDir, name + '.txt'), `#info: ${await text('#info')}\n#list:\n${await text('#list')}\n`);
}
const formValues = () => page.evaluate(() => [...document.querySelectorAll('#add [name], #add input[id]')].map(i =>
  `${i.name || '#' + i.id} = ${i.type === 'checkbox' || i.type === 'radio' ? (i.checked ? '[x]' : '[ ]') + (i.type === 'radio' ? ' ' + i.value : '') : i.value}`).join('\n'));
const calls = action => apiCalls.filter(c => c.action === action).length;
const closeFx = async () => { if (await page.locator('#fx').isVisible()) await page.click('#fx'); await wait(400); };
const sheetOpen = () => page.evaluate(() => document.getElementById('sheetWrap').classList.contains('open'));
async function escape() { await page.keyboard.press('Escape'); await wait(400); if (await sheetOpen()) throw new Error('la fiche ne se ferme pas'); }

await step('chargement', async () => {
  await page.goto(BASE + '/index.html');
  await page.waitForSelector('#list .card');
  await page.waitForSelector('#splash', { state: 'detached', timeout: 5000 });
});
// Deux mises en page : barre d'onglets en bas (.tabbar, bouton Filtres #fBtn) ou, avant la promotion, onglets en haut (.seg) et résumé « Filtres » seul.
const NEW = (await page.locator('.tabbar').count()) > 0;
const tab = f => f === 'binder' ? '.binderBtn' : NEW ? `.tabbar [data-f=${f}]` : `.seg [data-f=${f}]`; // le bouton Binder est dans l'en-tête (.binderBtn)
// Ouvre / ferme le bloc de filtres : #fBtn dans la nouvelle mise en page, le résumé dans l'ancienne.
const toggleFilters = () => page.click(NEW ? '#fBtn' : 'details.filters > summary');
// Un champ qui a le focus cache la barre d'onglets : on le quitte (Entrée) avant de cliquer ailleurs.
const leaveInput = async () => {
  if (await page.evaluate(() => document.activeElement && document.activeElement.id === 'q')) await page.keyboard.press('Enter'); // Entrée dans la recherche
  await page.evaluate(() => { const a = document.activeElement; if (a && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName)) a.blur(); }); // liste déroulante des filtres
  await wait(100);
};
await step('onglet todo', () => dump('todo'));
await step('onglet sold', async () => { await page.click(tab('sold')); await dump('sold'); });
await step('onglet stats', async () => { await page.click(tab('stats')); await dump('stats'); });
await step('onglet marge', async () => { await page.click('#heroMarge'); await dump('marge'); });
await step('retour stats', async () => { await page.click('#back'); await dump('stats-back'); });
await step('onglet binder', async () => {
  await page.click(tab('binder')); await dump('binder');
  if (NEW) {
    if (!(await page.locator('[data-f=binder].on').count())) throw new Error('onglet Binder pas actif');
    await page.click(tab('binder')); await wait(300); // un 2e appui ramène à « À vendre »
    if (await page.evaluate(() => document.body.classList.contains('inBinder'))) throw new Error('le 2e appui est resté dans le binder');
    await page.click(tab('binder')); await wait(300); // et on y retourne pour la suite du scénario
  }
});
await step('stats du binder', async () => { // dans l'onglet Stats ; seulement la beta qui l'a
  await page.click(tab('stats')); await wait(300);
  if (!(await page.locator('#ssBtn').count())) return;
  await page.click('#ssBtn'); await dump('binder-stats');
  if (!(await page.locator('.dexS').count())) throw new Error('pas de stats du binder');
  await page.click('#ssBtn'); await wait(200);
  if (!(await page.locator('#export').count())) throw new Error('retour aux ventes raté');
});
await step('retour todo', async () => {
  await leaveInput();
  await page.click(NEW ? tab('todo') : tab('binder')); await dump('todo-back');
  if (!(await page.locator(`${tab('todo')}.on`).count())) throw new Error('pas revenu sur À vendre');
});
await step('filtres période 30 j', async () => {
  await toggleFilters(); await wait(100);
  await page.selectOption('[data-af=period]', '30');
  await dump('todo-filtered');
  await page.click('#afReset'); await wait(300);
  if (await page.locator('details.filters.on').count()) throw new Error('filtres pas effacés');
});
if (NEW) await step('filtres repliés : pastille et résumé', async () => {
  await leaveInput();
  if (await page.locator('details.filters[open]').count()) await toggleFilters(); // l'étape précédente les laisse ouverts : on part de fermé
  await toggleFilters(); await wait(100); // ouvre
  if (!(await page.locator('details.filters[open]').count())) throw new Error('filtres pas ouverts');
  await page.selectOption('[data-af=period]', '30'); await wait(200);
  await leaveInput();
  await toggleFilters(); await wait(200); // referme
  if (await page.locator('details.filters[open]').count()) throw new Error('filtres pas repliés');
  const badge = await page.locator('#fBtn .badge').innerText();
  if (badge.trim() !== '1') throw new Error('pastille = « ' + badge + ' »');
  if (!(await page.locator('details.filters > summary').isVisible())) throw new Error('résumé masqué');
  if (!(await page.locator('#afReset').isVisible())) throw new Error('✕ masqué');
  // la pastille suit aussi une page restaurée du cache (autre onglet puis retour)
  await leaveInput();
  await page.click(tab('sold')); await wait(200); await page.click(tab('todo')); await wait(200);
  if ((await page.locator('#fBtn .badge').innerText()).trim() !== '1') throw new Error('pastille perdue après changement d\'onglet');
  await page.click('#afReset'); await wait(300);
  if (await page.locator('details.filters.on').count()) throw new Error('filtres pas effacés');
  if (await page.evaluate(() => document.getElementById('fBtn').dataset.n) !== '0') throw new Error('pastille pas remise à 0');
  await toggleFilters(); await wait(100); // referme
});
await step('recherche pika', async () => {
  await page.locator('#q').pressSequentially('pika'); await wait(300); await settle(0);
  fs.writeFileSync(path.join(outDir, 'search.txt'), `#info: ${await text('#info')}\n#sugg: ${await text('#sugg')}\n#list:\n${await text('#list')}\n`);
  await page.click('#qx'); await wait(300);
  if (await page.inputValue('#q')) throw new Error('recherche pas vidée');
  await leaveInput(); // Entrée : le champ perd le focus, la barre du bas revient
  if (NEW && !(await page.locator('.tabbar').isVisible())) throw new Error('barre d\'onglets toujours cachée');
});
await step('fiche ajout', async () => {
  const before = calls('add');
  await leaveInput();
  await page.click('#toggleAdd'); await wait(300);
  await page.locator('input[name=name]').pressSequentially('Dracau');
  await page.waitForSelector('#ac button');
  await settle(800); // image déduite du nom : après 300 ms d'attente dans l'app
  await page.screenshot({ path: path.join(outDir, 'sheet-add.png'), animations: 'disabled' });
  fs.writeFileSync(path.join(outDir, 'sheet-add.txt'), await text('#ac') + '\n');
  await page.click('#ac button >> nth=0');
  await page.fill('input[name=achat]', '10');
  await page.click('#submitBtn');
  await wait(1000); await closeFx();
  if (calls('add') <= before) throw new Error('aucun appel add');
  // Après un ajout, l'app cherche la carte ajoutée : on vide la recherche (sinon la boîte de réception est masquée).
  if (await page.inputValue('#q')) { await page.click('#qx'); await wait(300); }
  return 'add ×' + (calls('add') - before);
});
await step('fiche modification', async () => {
  if (await sheetOpen()) await escape();
  await page.waitForSelector('#toast:not(.show)'); // message « Carte ajoutée » parti : capture stable
  await page.click('#list [data-edit] >> nth=0'); await wait(500); await settle(0);
  await page.screenshot({ path: path.join(outDir, 'sheet-edit.png'), animations: 'disabled' });
  fs.writeFileSync(path.join(outDir, 'sheet-edit.txt'), `#formTitle: ${await text('#formTitle')}\n${await formValues()}\n`);
  await escape();
});
await step('vente', async () => {
  const before = calls('sold');
  await page.fill('form.sell input[name=price] >> nth=0', '99');
  await page.click('form.sell button >> nth=0');
  await wait(1000); await closeFx();
  if (calls('sold') <= before) throw new Error('aucun appel sold');
});
// File hors ligne : une vente faite pendant une panne reste sur le téléphone, puis part au retour de la base.
await step('vente pendant une panne', async () => {
  const before = calls('sold'), outbox = () => page.evaluate(() => JSON.parse(localStorage.getItem('outbox') || '[]').length);
  down = 3; // l'app tente 3 fois avant d'abandonner pour cette fois
  await page.fill('form.sell input[name=price] >> nth=0', '50');
  await page.click('form.sell button >> nth=0');
  await wait(1000); await closeFx(); await wait(5500);
  if (await outbox() !== 1) throw new Error('vente pas gardée dans la file');
  if (!(await text('#sub')).includes('en attente')) throw new Error('« en attente » absent');
  await page.click('#refresh'); await wait(1500);
  if (await outbox() !== 0 || calls('sold') <= before) throw new Error('file pas envoyée au retour de la base');
  await page.waitForSelector('#toast:not(.show)', { timeout: 6000 });
});
await step('lot depuis la boîte de réception', async () => {
  await page.click('[data-ib] >> nth=0'); await wait(800);
  fs.writeFileSync(path.join(outDir, 'inbox.txt'), `#formTitle: ${await text('#formTitle')}\n#lotInfo: ${await text('#lotInfo')}\n`
    + `#vtInfo: ${await text('#vtInfo')}\nname = ${await page.inputValue('input[name=name]')}\nachat = ${await page.inputValue('input[name=achat]')}\n`);
  await escape();
});
await step('binder : poche manquante', async () => {
  await leaveInput();
  await page.click(tab('binder')); await wait(400);
  await page.click('[data-miss] >> nth=0'); await wait(400);
  const v = await page.inputValue('input[name=name]');
  if (!v) throw new Error('nom vide');
  await escape();
  await leaveInput();
  await page.click(NEW ? tab('todo') : tab('binder')); await wait(300);
  return 'nom = ' + v;
});

await browser.close();
server.close();
const summary = { errors, steps, apiCalls: apiCalls.map(c => c.action), apiDetails: apiCalls, aborted: [...aborted].sort(), ms: Date.now() - started };
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
const failed = steps.filter(s => !s.ok);
console.log(`${steps.length - failed.length}/${steps.length} étapes OK · ${errors.length} erreur(s) · API : ${summary.apiCalls.join(', ')} · ${(summary.ms / 1000).toFixed(1)} s`);
for (const e of errors) console.log('  ' + e);
for (const s of failed) console.log(`  ✗ ${s.name} : ${s.error}`);
process.exit(errors.length || failed.length ? 1 : 0);
