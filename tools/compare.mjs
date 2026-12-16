// Comparaison de deux dossiers produits par tools/smoke.mjs : textes (.txt) à l'identique, captures (.png) pixel par pixel.
// Usage : node tools/compare.mjs <dossierA> <dossierB>   → liste les différences (lignes changées, % de pixels différents).
// Code de sortie 1 si un .txt diffère, si un fichier manque d'un côté ou si une capture diffère de plus de 0,1 %.
import { createRequire } from 'module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [a, b] = process.argv.slice(2);
if (!a || !b) { console.error('Usage : node tools/compare.mjs <dirA> <dirB>'); process.exit(2); }
const list = d => fs.readdirSync(d).filter(f => /\.(txt|png)$/.test(f) && !f.startsWith('FAIL-'));
const names = [...new Set([...list(a), ...list(b)])].sort();
let bad = 0;

// Diff ligne à ligne (plus longue sous-suite commune), affiché façon « unified » sans contexte.
function diff(x, y) {
  const n = x.length, m = y.length, L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) { i++; j++; }
    else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) out.push(`  +${j + 1}: ${y[j++]}`);
    else out.push(`  -${i + 1}: ${x[i++]}`);
  }
  return out;
}

const pngs = [];
for (const f of names) {
  const pa = path.join(a, f), pb = path.join(b, f);
  if (!fs.existsSync(pa) || !fs.existsSync(pb)) { console.log(`✗ ${f} : absent de ${fs.existsSync(pa) ? b : a}`); bad++; continue; }
  if (f.endsWith('.png')) { pngs.push(f); continue; }
  const ta = fs.readFileSync(pa, 'utf8'), tb = fs.readFileSync(pb, 'utf8');
  if (ta === tb) continue;
  bad++;
  const d = diff(ta.split('\n'), tb.split('\n'));
  console.log(`✗ ${f} : ${d.length} ligne(s) différente(s)`);
  d.slice(0, 60).forEach(l => console.log(l));
  if (d.length > 60) console.log(`  … ${d.length - 60} de plus`);
}

if (pngs.length) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const f of pngs) {
    const [da, db] = [a, b].map(d => 'data:image/png;base64,' + fs.readFileSync(path.join(d, f)).toString('base64'));
    const r = await page.evaluate(async ([da, db]) => {
      const load = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
      const pixels = img => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
      const [ia, ib] = await Promise.all([load(da), load(db)]);
      const sa = ia.naturalWidth + '×' + ia.naturalHeight, sb = ib.naturalWidth + '×' + ib.naturalHeight;
      if (sa !== sb) return { size: [sa, sb] };
      const pa = pixels(ia), pb = pixels(ib);
      let n = 0, top = -1;
      for (let k = 0; k < pa.length; k += 4) if (pa[k] !== pb[k] || pa[k + 1] !== pb[k + 1] || pa[k + 2] !== pb[k + 2] || pa[k + 3] !== pb[k + 3]) { n++; if (top < 0) top = (k / 4 / ia.naturalWidth) | 0; }
      return { pct: n / (pa.length / 4) * 100, n, top, dim: sa };
    }, [da, db]);
    if (r.size) { console.log(`✗ ${f} : dimensions ${r.size[0]} ≠ ${r.size[1]}`); bad++; }
    else if (r.n) {
      const over = r.pct > 0.1; if (over) bad++;
      console.log(`${over ? '✗' : '~'} ${f} : ${r.pct.toFixed(3)} % de pixels différents (${r.n} px sur ${r.dim}, première ligne y=${r.top})`);
    }
  }
  await browser.close();
}
console.log(bad ? `${bad} différence(s) sur ${names.length} fichiers` : `Identiques : ${names.length} fichiers`);
process.exit(bad ? 1 : 0);
