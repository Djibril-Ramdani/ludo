// Ludo — serveur local : bibliothèque de jeux, jaquettes, lancement des émulateurs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { CONSOLES, byId } from './lib/consoles.js';
import { state, save, gameState } from './lib/store.js';
import { scan, ensureFolders, biosDir } from './lib/scan.js';
import { coverFor } from './lib/covers.js';
import * as emu from './lib/emulators.js';
import { evaluate } from './lib/trophies.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 17990);

/* ------------------------------------------------------------ bibliothèque */

let library = [];
let scannedAt = 0;
function rescan() {
  ensureFolders(state.settings.gamesDir);
  library = scan(state.settings.gamesDir);
  scannedAt = Date.now();
  broadcast('library', { count: library.length });
  // jaquettes en tâche de fond, quelques-unes à la fois
  const queue = library.slice();
  const worker = async () => { for (let g; (g = queue.shift());) await coverFor(g).catch(() => {}); };
  for (let i = 0; i < 4; i++) worker();
}

// le dossier des jeux est surveillé : ajouter un fichier le fait apparaître tout seul
let watcher, debounce;
function watch() {
  try { watcher?.close(); } catch {}
  try {
    watcher = fs.watch(state.settings.gamesDir, { recursive: true }, () => { clearTimeout(debounce); debounce = setTimeout(rescan, 1500); });
  } catch {}
}

/* ------------------------------------------------------------ musiques perso : Jeux/Musiques/<titre du jeu>.mp3 */
const AUDIO = { '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.aiff': 'audio/aiff', '.aif': 'audio/aiff' };
const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const musicDir = () => path.join(state.settings.gamesDir, 'Musiques');
let musicCache = { t: 0, files: [] };
function musicFor(g) {
  if (Date.now() - musicCache.t > 5000) {
    let files = [];
    try { files = fs.readdirSync(musicDir()).filter((f) => AUDIO[path.extname(f).toLowerCase()]); } catch {}
    musicCache = { t: Date.now(), files };
  }
  const t = norm(g.title), c = byId[g.console];
  const score = (f) => { const b = norm(path.basename(f, path.extname(f))); if (b.length < 3) return 0;
    if (b === t) return 3; if (t.includes(b) || b.includes(t)) return 2; if (b === norm(c.folder) || b === norm(c.short)) return 1; return 0; };
  const best = musicCache.files.map((f) => [score(f), f]).filter(([n]) => n).sort((a, b) => b[0] - a[0])[0];
  return best ? path.join(musicDir(), best[1]) : null;
}

const view = (g) => {
  const s = state.games[g.id] || {};
  return { id: g.id, title: g.title, console: g.console, region: g.region, size: g.size, ext: g.ext, added: g.added,
    playtime: s.playtime || 0, lastPlayed: s.lastPlayed || 0, plays: s.plays || 0, fav: !!s.fav, file: g.file, music: !!musicFor(g) };
};

/* ------------------------------------------------------------ événements (SSE) */

const clients = new Set();
function broadcast(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(msg);
}
emu.onChange((cur) => {
  broadcast('running', cur);
  if (!cur) setTimeout(() => { const r = evaluate(library); if (r.fresh.length) broadcast('trophies', r.fresh); }, 300);
});

/* ------------------------------------------------------------ HTTP */

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
async function body(req) {
  let s = ''; for await (const c of req) s += c;
  try { return s ? JSON.parse(s) : {}; } catch { return {}; }
}
const findGame = (id) => library.find((g) => g.id === id);

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname; const m = req.method;

  if (p === '/api/state') {
    return json(res, {
      consoles: CONSOLES.map(({ id, name, short, folder, color, year, emu: e }) => ({ id, name, short, folder, color, year, emu: e })),
      games: library.map(view), running: emu.current(), settings: state.settings, scannedAt,
      setup: emu.status(), biosDir: biosDir(state.settings.gamesDir),
    });
  }
  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('retry: 1500\n\n');
    clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clients.delete(res); clearInterval(ping); });
    return;
  }
  let d;
  if ((d = p.match(/^\/api\/cover\/(\w+)$/))) {
    const g = findGame(d[1]);
    const file = g && (await coverFor(g));
    if (!file) { res.writeHead(404, { 'Cache-Control': 'max-age=60' }); return res.end(); }
    const st = fs.statSync(file), etag = `"${st.size}-${Math.round(st.mtimeMs)}"`; // une jaquette remplacée se met à jour tout de suite
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
    const jpg = fs.readFileSync(file).subarray(0, 2).equals(Buffer.from([0xff, 0xd8])); // jaquettes GameTDB en JPEG
    res.writeHead(200, { 'Content-Type': jpg ? 'image/jpeg' : 'image/png', 'Cache-Control': 'no-cache', ETag: etag });
    return fs.createReadStream(file).pipe(res);
  }
  if ((d = p.match(/^\/api\/play\/(\w+)$/)) && m === 'POST') {
    const g = findGame(d[1]);
    if (!g) return json(res, { error: 'Jeu introuvable : il a peut-être été déplacé.' }, 404);
    try { return json(res, emu.launch(g)); } catch (e) { return json(res, { error: e.message }, e.status || 500); }
  }
  if (p === '/api/profile') {
    const r = evaluate(library);
    const lib = new Map(library.map((g) => [g.id, g]));
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i); const k = d.toLocaleDateString('en-CA');
      days.push({ day: k, secs: r.ctx.sessions.filter((x) => new Date(x.start).toLocaleDateString('en-CA') === k).reduce((a, x) => a + x.secs, 0) });
    }
    const top = Object.entries(state.games).filter(([id, g]) => lib.has(id) && g.playtime > 0).sort((a, b) => b[1].playtime - a[1].playtime).slice(0, 5).map(([id, g]) => ({ id, title: lib.get(id).title, console: lib.get(id).console, playtime: g.playtime }));
    const per = (id) => { const ss = state.sessions.filter((x) => x.id === id); return { sessions: ss.length, longest: Math.max(0, ...ss.map((x) => x.secs)) }; };
    return json(res, { trophies: r.list, points: r.points, level: r.level, levelProgress: r.levelProgress, total: r.ctx.total, longest: r.ctx.longest,
      sessions: r.ctx.sessions.length, byConsole: r.ctx.byConsole, days, top, streak: r.ctx.streak, perGame: Object.fromEntries(library.map((g) => [g.id, per(g.id)])) });
  }
  if ((d = p.match(/^\/api\/music\/(\w+)$/))) { // musique perso, avec lecture par plages (nécessaire au lecteur audio)
    const g = findGame(d[1]); const f = g && musicFor(g);
    if (!f) { res.writeHead(404); return res.end(); }
    const size = fs.statSync(f).size, type = AUDIO[path.extname(f).toLowerCase()];
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(f, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    return fs.createReadStream(f).pipe(res);
  }
  if (p === '/api/stop' && m === 'POST') return json(res, { stopped: emu.stop() });
  if ((d = p.match(/^\/api\/fav\/(\w+)$/)) && m === 'POST') {
    const gs = gameState(d[1]); gs.fav = !gs.fav; save();
    return json(res, { fav: gs.fav });
  }
  if (p === '/api/rescan' && m === 'POST') { rescan(); return json(res, { count: library.length }); }
  if (p === '/api/settings' && m === 'PUT') {
    const b = await body(req);
    if (b.quality && ['performance', 'equilibre', 'beaute'].includes(b.quality)) state.settings.quality = b.quality;
    if (typeof b.resume === 'boolean') state.settings.resume = b.resume;
    if (typeof b.music === 'boolean') { state.settings.music = b.music; broadcast('settings', state.settings); }
    if (typeof b.uiSounds === 'boolean') state.settings.uiSounds = b.uiSounds;
    if (typeof b.padName === 'string' && b.padName.length < 80) state.settings.padName = b.padName;
    if (typeof b.volume === 'number' && b.volume >= 0 && b.volume <= 1) state.settings.volume = b.volume;
    if (typeof b.gamesDir === 'string' && path.isAbsolute(b.gamesDir)) { state.settings.gamesDir = b.gamesDir; rescan(); watch(); }
    save();
    return json(res, state.settings);
  }
  if (p === '/api/reveal' && m === 'POST') {
    const b = await body(req);
    const g = b.id && findGame(b.id);
    if (b.folder === 'music') { fs.mkdirSync(musicDir(), { recursive: true }); execFile('open', [musicDir()], () => {}); return json(res, { ok: true }); }
    const target = g ? g.file : b.folder === 'bios' ? biosDir(state.settings.gamesDir)
      : b.folder && byId[b.folder] ? path.join(state.settings.gamesDir, byId[b.folder].folder) : state.settings.gamesDir;
    execFile('open', g ? ['-R', target] : [target], () => {});
    return json(res, { ok: true });
  }
  if ((d = p.match(/^\/api\/open-emulator\/(\w+)$/)) && m === 'POST') {
    const e = emu.EMULATORS[d[1]];
    if (e) execFile('open', ['-a', e.app], () => {});
    return json(res, { ok: !!e });
  }
  if (p.startsWith('/api/')) return json(res, { error: 'Introuvable' }, 404);

  // fichiers de l'interface
  const file = path.join(PUB, p === '/' ? 'index.html' : path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}

rescan();
watch();
http.createServer((req, res) => route(req, res).catch((e) => { console.error(e); if (!res.headersSent) json(res, { error: e.message }, 500); }))
  .listen(PORT, '127.0.0.1', () => console.log(`  ◆ Ludo est prêt → http://localhost:${PORT}`));
