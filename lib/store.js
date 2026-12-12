// État persistant : réglages, temps de jeu, favoris.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const DATA_DIR = process.env.LUDO_DATA || path.join(os.homedir(), 'Library/Application Support/Ludo');
const FILE = path.join(DATA_DIR, 'state.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

const defaults = () => ({
  settings: { gamesDir: path.join(os.homedir(), 'Jeux'), quality: 'equilibre', resume: true, music: true, volume: 0.5, uiSounds: true },
  games: {}, // id → { playtime (s), lastPlayed (ms), plays, fav }
  sessions: [], // { id, c (console), start (ms), secs }
  trophies: {}, // clé → date d'obtention (ms)
});

export const state = (() => {
  try {
    const s = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const d = defaults();
    const st = { ...d, ...s, settings: { ...d.settings, ...s.settings } };
    // anciennes parties (avant l'historique) : une session par jeu déjà joué
    if (!s.sessions) for (const [id, g] of Object.entries(st.games)) if (g.playtime > 0 && g.lastPlayed) st.sessions.push({ id, c: '', start: g.lastPlayed, secs: g.playtime });
    return st;
  } catch { return defaults(); }
})();

let timer;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 1));
    fs.renameSync(tmp, FILE);
  }, 200);
}

export const gameState = (id) => (state.games[id] ||= { playtime: 0, lastPlayed: 0, plays: 0, fav: false });
