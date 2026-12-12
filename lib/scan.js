// Parcourt le dossier des jeux et reconnaît la console de chaque fichier.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { CONSOLES, byId, UNIQUE_EXT } from './consoles.js';

const BIOS_DIR = 'BIOS';

/** Crée le dossier des jeux avec un sous-dossier par console (et un pour les BIOS). */
export function ensureFolders(root) {
  fs.mkdirSync(root, { recursive: true });
  for (const c of CONSOLES) fs.mkdirSync(path.join(root, c.folder), { recursive: true });
  fs.mkdirSync(path.join(root, BIOS_DIR), { recursive: true });
  const readme = path.join(root, 'Lis-moi.txt');
  if (!fs.existsSync(readme)) fs.writeFileSync(readme, [
    'Ludo — où ranger tes jeux',
    '',
    'Mets chaque jeu dans le dossier de sa console (GameCube, Wii, PS2…).',
    'Les fichiers .nds, .gb et .gbc sont reconnus même s\'ils sont posés à la racine.',
    '',
    'BIOS : la PS2 a besoin du BIOS de ta console (fichier .bin d\'environ 4 Mo) dans le dossier BIOS.',
    '',
  ].join('\n'));
}
export const biosDir = (root) => path.join(root, BIOS_DIR);

/** Lit quelques octets d'un fichier. */
function peek(file, offset, length) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(length);
    const n = fs.readSync(fd, b, 0, length, offset);
    return b.subarray(0, n);
  } catch { return Buffer.alloc(0); } finally { if (fd !== undefined) fs.closeSync(fd); }
}

const GC_MAGIC = 0xc2339f3d, WII_MAGIC = 0x5d1c9ea3;

/** En-tête d'un disque Nintendo (ISO brut ou RVZ/WIA) : console, identifiant et titre. */
function nintendoDisc(file, ext) {
  let head;
  if (ext === 'rvz' || ext === 'wia') {
    const h = peek(file, 0, 0x58 + 0x80);
    if (h.length < 0xd8) return null;
    const type = h.readUInt32BE(0x48); // 1 = GameCube, 2 = Wii
    head = h.subarray(0x58);
    return { console: type === 2 ? 'wii' : 'gc', ...discInfo(head) };
  }
  if (ext === 'wbfs') {
    const h = peek(file, 0x200, 0x80); // le disque commence au secteur 1
    return h.length ? { console: 'wii', ...discInfo(h) } : null;
  }
  head = peek(file, 0, 0x80);
  if (head.length < 0x80) return null;
  if (head.readUInt32BE(0x1c) === GC_MAGIC) return { console: 'gc', ...discInfo(head) };
  if (head.readUInt32BE(0x18) === WII_MAGIC) return { console: 'wii', ...discInfo(head) };
  return null;
}
function discInfo(h) {
  const id = h.subarray(0, 6).toString('latin1').replace(/[^\w]/g, '');
  const title = h.subarray(0x20, 0x60).toString('latin1').replace(/\0.*$/s, '').trim();
  return { discId: id, discTitle: title };
}

/** PARAM.SFO d'un jeu PS3 : titre, code (BLES00142…) et catégorie. */
export function readSfo(file) {
  let b;
  try { b = Buffer.isBuffer(file) ? file : fs.readFileSync(file); } catch { return null; }
  if (b.length < 20 || b.readUInt32BE(0) !== 0x00505346) return null;
  const keys = b.readUInt32LE(8), data = b.readUInt32LE(12), n = b.readUInt32LE(16), out = {};
  for (let i = 0; i < n && 20 + i * 16 + 16 <= b.length; i++) {
    const e = 20 + i * 16;
    const kOff = keys + b.readUInt16LE(e), fmt = b.readUInt16LE(e + 2), len = b.readUInt32LE(e + 4), dOff = data + b.readUInt32LE(e + 12);
    const key = b.subarray(kOff, b.indexOf(0, kOff)).toString('latin1');
    out[key] = fmt === 0x0404 ? b.readUInt32LE(dOff) : b.subarray(dOff, dOff + len).toString('utf8').replace(/\0+$/, '');
  }
  return out;
}
/** Dossier d'un jeu PS3 : un dossier disque (…/PS3_GAME/PARAM.SFO) ou un jeu PSN installé (…/PARAM.SFO + USRDIR). */
function ps3Folder(dir) {
  const disc = path.join(dir, 'PS3_GAME', 'PARAM.SFO');
  if (fs.existsSync(disc)) return { sfo: disc, boot: path.join(dir, 'PS3_GAME', 'USRDIR', 'EBOOT.BIN') };
  return null;
}
const ps3Region = (id) => ({ E: 'Europe', U: 'USA', J: 'Japon', A: 'Asie', K: 'Asie', H: 'Asie' })[id?.[2]] || '';

/** PARAM.SFO lu directement dans un ISO de PS3 (système de fichiers ISO 9660). */
function ps3IsoSfo(file) {
  const pvd = peek(file, 16 * 2048, 2048);
  if (pvd.length < 190 || pvd.subarray(1, 6).toString('latin1') !== 'CD001') return null;
  const find = (lba, size, name) => {
    const dir = peek(file, lba * 2048, Math.min(size, 64 * 1024));
    for (let o = 0; o < dir.length;) {
      const len = dir[o];
      if (!len) { o = (Math.floor(o / 2048) + 1) * 2048; continue; }
      const n = dir.subarray(o + 33, o + 33 + dir[o + 32]).toString('latin1').replace(/;1$/, '');
      if (n.toUpperCase() === name) return { lba: dir.readUInt32LE(o + 2), size: dir.readUInt32LE(o + 10) };
      o += len;
    }
    return null;
  };
  const game = find(pvd.readUInt32LE(156 + 2), pvd.readUInt32LE(156 + 10), 'PS3_GAME');
  const sfo = game && find(game.lba, game.size, 'PARAM.SFO');
  return sfo && sfo.size < 64 * 1024 ? readSfo(peek(file, sfo.lba * 2048, sfo.size)) : null;
}

/** Un ISO de PS3 porte la mention PS3VOLUME dans son en-tête. */
function isPs3Iso(file) {
  return peek(file, 0x8000, 0x800).includes('PS3VOLUME');
}

/** Un ISO de PSP contient un dossier PSP_GAME près du début. */
function isPspIso(file) {
  return peek(file, 0, 0x60000).includes('PSP_GAME');
}

/** Titre lisible depuis le nom de fichier : « Zelda - Wind Waker (Europe) (En,Fr) [!].rvz » → « Zelda - Wind Waker ». */
export function cleanTitle(name) {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(.+?), (The|Le|La|Les)\b(.*)$/, '$2 $1$3'); // « Legend of Zelda, The - … » → « The Legend of Zelda - … »
}
const regionOf = (name) => {
  const m = name.match(/\((Europe|USA|Japan|France|World|En,Fr[^)]*|Fr[^)]*)\)/i);
  if (!m) return '';
  const r = m[1].toLowerCase();
  return r.startsWith('eu') ? 'Europe' : r === 'usa' ? 'USA' : r === 'japan' ? 'Japon' : r === 'world' ? 'Monde' : 'Europe';
};

/** Région d'un disque Nintendo d'après la 4e lettre de son code (GZLP01 → Europe). */
const discRegion = (id) => ({ P: 'Europe', F: 'Europe', D: 'Europe', S: 'Europe', I: 'Europe', X: 'Europe', Y: 'Europe', E: 'USA', J: 'Japon' })[id?.[3]] || '';

function walk(dir, depth, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (ps3Folder(p)) out.push(p); // un jeu PS3 en dossier : on ne descend pas dedans
      else if (depth > 0 && e.name !== BIOS_DIR) walk(p, depth - 1, out);
    }
    else if (e.isFile() || e.isSymbolicLink()) out.push(p);
  }
}

/** Console d'un fichier d'après son dossier, son extension, puis son contenu. */
function consoleFor(root, file, ext) {
  if (ext === 'ps3dir') {
    const f = ps3Folder(file), sfo = readSfo(f.sfo) || {};
    return { id: 'ps3', boot: f.boot, disc: { discId: sfo.TITLE_ID || '', discTitle: sfo.TITLE || '' } };
  }
  const top = path.relative(root, file).split(path.sep)[0];
  const byFolder = CONSOLES.find((c) => c.folder.toLowerCase() === top.toLowerCase());
  if (byFolder) {
    if (!byFolder.ext.includes(ext)) return null;
    if (byFolder.id === 'ps3') { const sfo = ps3IsoSfo(file) || {}; return { id: 'ps3', disc: { discId: sfo.TITLE_ID || '', discTitle: sfo.TITLE || '' } }; }
    if (byFolder.emu === 'dolphin') { const d = nintendoDisc(file, ext); return d ? { id: d.console, disc: d } : { id: byFolder.id }; }
    return { id: byFolder.id };
  }
  if (['iso', 'rvz', 'wia', 'gcz', 'ciso', 'wbfs', 'gcm'].includes(ext)) {
    const d = nintendoDisc(file, ext);
    if (d) return { id: d.console, disc: d };
    if (ext === 'iso' && isPs3Iso(file)) { const sfo = ps3IsoSfo(file) || {}; return { id: 'ps3', disc: { discId: sfo.TITLE_ID || '', discTitle: sfo.TITLE || '' } }; }
    if (ext === 'iso') return { id: isPspIso(file) ? 'psp' : 'ps2' };
  }
  if (UNIQUE_EXT[ext]) return { id: UNIQUE_EXT[ext] };
  return null;
}

/** Fichiers à ne pas montrer : pistes .bin d'un .cue, disques listés dans un .m3u. */
function hiddenParts(files) {
  const hide = new Set();
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    if (ext !== '.cue' && ext !== '.m3u') continue;
    let txt = '';
    try { txt = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const dir = path.dirname(f);
    if (ext === '.cue') for (const m of txt.matchAll(/FILE\s+"([^"]+)"/gi)) hide.add(path.join(dir, m[1]));
    else for (const line of txt.split(/\r?\n/)) if (line.trim() && !line.startsWith('#')) hide.add(path.join(dir, line.trim()));
  }
  return hide;
}

export const gameId = (root, file) => crypto.createHash('sha1').update(path.relative(root, file)).digest('hex').slice(0, 12);

/** Liste complète des jeux. Les en-têtes de disque sont mis en cache selon taille + date. */
const discCache = new Map();
export function scan(root) {
  const files = [];
  walk(root, 3, files);
  const hidden = hiddenParts(files);
  const games = [];
  for (const file of files) {
    if (hidden.has(file)) continue;
    let st; try { st = fs.statSync(file); } catch { continue; }
    const ext = st.isDirectory() ? 'ps3dir' : path.extname(file).slice(1).toLowerCase();
    if (!ext || ext === 'txt' || ext === 'sav' || ext === 'srm') continue;
    const key = file + '|' + st.size + '|' + st.mtimeMs;
    let found = discCache.get(key);
    if (found === undefined) { found = consoleFor(root, file, ext); discCache.set(key, found); }
    if (!found || !byId[found.id]) continue; // console retirée de Ludo (ex. PS3)
    const c = byId[found.id];
    const name = path.basename(file);
    let title = cleanTitle(ext === 'ps3dir' ? name + '.dir' : name);
    if (found.disc?.discTitle && /^[A-Z0-9]{4,6}$|^[A-Z]{4}-?\d{5}/.test(title)) title = found.disc.discTitle; // nommé par son code
    games.push({
      id: gameId(root, file), file, name, ext, console: c.id, title,
      ...(found.boot ? { boot: found.boot } : {}),
      region: regionOf(name) || (c.id === 'ps3' ? ps3Region(found.disc?.discId) : discRegion(found.disc?.discId)), size: st.isDirectory() ? 0 : st.size, added: st.birthtimeMs || st.mtimeMs,
      discId: found.disc?.discId || '', discTitle: found.disc?.discTitle || '',
    });
  }
  games.sort((a, b) => a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' }));
  return games;
}

/** Jeux PSN installés dans RPCS3 (paquets .pkg) : ils vivent dans son disque dur virtuel. */
const RPCS3_GAMES = path.join(os.homedir(), 'Library/Application Support/rpcs3/dev_hdd0/game');
function psnGames(root) {
  let ents = [];
  try { ents = fs.readdirSync(RPCS3_GAMES, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of ents) {
    if (!e.isDirectory()) continue;
    const dir = path.join(RPCS3_GAMES, e.name), boot = path.join(dir, 'USRDIR', 'EBOOT.BIN');
    const sfo = readSfo(path.join(dir, 'PARAM.SFO'));
    if (!sfo || sfo.CATEGORY !== 'HG' || !fs.existsSync(boot)) continue; // HG = jeu ; les mises à jour (GD) sont ignorées
    let st; try { st = fs.statSync(dir); } catch { continue; }
    out.push({
      id: gameId(root, dir), file: dir, boot, name: e.name, ext: 'ps3dir', console: 'ps3', title: sfo.TITLE || e.name,
      region: ps3Region(sfo.TITLE_ID), size: 0, added: st.birthtimeMs || st.mtimeMs, discId: sfo.TITLE_ID || '', discTitle: sfo.TITLE || '',
    });
  }
  return out;
}
