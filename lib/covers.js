// Jaquettes : catalogue libretro-thumbnails (GitHub), rapproché par titre puis mis en cache.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './store.js';
import { byId } from './consoles.js';

const DIR = path.join(DATA_DIR, 'covers');
const IDX = path.join(DATA_DIR, 'thumb-index');
fs.mkdirSync(DIR, { recursive: true });
fs.mkdirSync(IDX, { recursive: true });
const UA = { 'User-Agent': 'Ludo-local-library' };

const norm = (s) => String(s).toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\s*[([][^)\]]*[)\]]/g, '')
  .replace(/^the\s+|,\s*the\b/g, '')
  .replace(/&/g, '') // libretro remplace « & » par « _ » dans ses noms de fichiers
  .replace(/[^a-z0-9]+/g, '');

/** Noms des jaquettes disponibles pour un dépôt libretro (mis en cache 30 jours). */
const indexes = new Map();
async function indexFor(repo) {
  if (indexes.has(repo)) return indexes.get(repo);
  const p = (async () => {
    const file = path.join(IDX, repo + '.json');
    try {
      const st = fs.statSync(file);
      if (Date.now() - st.mtimeMs < 30 * 86400e3) return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}
    // seulement le sous-dossier des jaquettes (l'arbre complet est trop gros pour certaines consoles)
    const get = async (u) => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('index ' + r.status); return r.json(); };
    const root = await get(`https://api.github.com/repos/libretro-thumbnails/${repo}/git/trees/master`);
    const sub = root.tree.find((t) => t.path === 'Named_Boxarts');
    if (!sub) throw new Error('pas de jaquettes');
    const j = await get(`https://api.github.com/repos/libretro-thumbnails/${repo}/git/trees/${sub.sha}`);
    const names = j.tree.filter((t) => t.path.endsWith('.png')).map((t) => t.path.slice(0, -4));
    fs.writeFileSync(file, JSON.stringify(names));
    return names;
  })();
  indexes.set(repo, p);
  p.catch(() => indexes.delete(repo));
  return p;
}

const REGION_PREF = ['(Europe)', '(France)', '(USA)', '(World)', '(Japan)'];
function bestMatch(names, game) {
  const want = [norm(game.title), game.discTitle && norm(game.discTitle)].filter(Boolean);
  const raw = game.name.replace(/\.[^.]+$/, '').replace(/[&*/:`<>?\\|"]/g, '_');
  if (names.includes(raw)) return raw; // nom No-Intro / Redump exact
  let best = null, bestScore = -1;
  for (const n of names) {
    const k = norm(n);
    let score = -1;
    if (want.includes(k)) score = 100;
    else if (want.some((w) => w.length > 5 && (k.startsWith(w) || w.startsWith(k)) && Math.min(k.length, w.length) / Math.max(k.length, w.length) > 0.7)) score = 60;
    if (score < 0) continue;
    if (game.region && n.includes(game.region === 'Europe' ? '(Europe' : game.region === 'USA' ? '(USA' : '(Japan')) score += 8;
    const ri = REGION_PREF.findIndex((r) => n.includes(r.slice(0, -1)));
    score += ri < 0 ? 0 : 5 - ri;
    if (/\((Beta|Proto|Demo|Sample)/i.test(n)) score -= 20;
    if (score > bestScore) { bestScore = score; best = n; }
  }
  return best;
}

const pending = new Map();
const MISS = '.miss';

/** Chemin de la jaquette d'un jeu, téléchargée si besoin ; null si introuvable. */
export async function coverFor(game) {
  const file = path.join(DIR, game.id + '.png');
  if (fs.existsSync(file)) return file;
  const miss = file + MISS;
  try { if (Date.now() - fs.statSync(miss).mtimeMs < 7 * 86400e3) return null; } catch {}
  if (pending.has(game.id)) return pending.get(game.id);
  const job = (async () => {
    const c = byId[game.console];
    // Disques avec un code (BLES00142, RSNF69…) : GameTDB a les jaquettes françaises, et presque toute la PS3
    const tdb = { ps3: (l, id) => `ps3/coverM/${l}/${id}.jpg`, wii: (l, id) => `wii/cover/${l}/${id}.png`, gc: (l, id) => `wii/cover/${l}/${id}.png` }[game.console];
    if (tdb && game.discId) {
      for (const lang of ['FR', 'EN', 'US']) {
        try {
          const r = await fetch('https://art.gametdb.com/' + tdb(lang, game.discId), { headers: UA, signal: AbortSignal.timeout(20000) });
          if (r.ok && /image/.test(r.headers.get('content-type') || '')) { fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file; }
        } catch { return null; } // réseau indisponible : on réessaiera plus tard
      }
    }
    const repo = c.thumbsAlt?.[game.ext] || c.thumbs;
    try {
      const name = bestMatch(await indexFor(repo), game);
      if (!name) { fs.writeFileSync(miss, ''); return null; }
      const url = `https://raw.githubusercontent.com/libretro-thumbnails/${repo}/master/Named_Boxarts/${encodeURIComponent(name)}.png`;
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (!r.ok) { fs.writeFileSync(miss, ''); return null; }
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return file;
    } catch { return null; } // réseau indisponible : on réessaiera plus tard
  })();
  pending.set(game.id, job);
  job.finally(() => pending.delete(game.id));
  return job;
}
