// Trophées de Ludo : gagnés en jouant (temps, sessions, habitudes), sans compte ni internet.
import { state, save } from './store.js';

export const POINTS = { bronze: 15, silver: 30, gold: 90, platinum: 180 };
const H = 3600;

/** Paliers par jeu : clé `g:<id>:<palier>`. */
export const GAME_TIERS = [
  { tier: 'first', name: 'Première partie', desc: 'Lancer le jeu', grade: 'bronze', need: (g) => [g.plays > 0 ? 1 : 0, 1] },
  { tier: '1h', name: 'Accroché', desc: '1 heure de jeu', grade: 'bronze', need: (g) => [g.playtime, H] },
  { tier: '5h', name: 'Passionné', desc: '5 heures de jeu', grade: 'silver', need: (g) => [g.playtime, 5 * H] },
  { tier: '15h', name: 'Inconditionnel', desc: '15 heures de jeu', grade: 'gold', need: (g) => [g.playtime, 15 * H] },
  { tier: '40h', name: 'Légende', desc: '40 heures de jeu', grade: 'platinum', need: (g) => [g.playtime, 40 * H] },
];

const dayKey = (t) => new Date(t).toLocaleDateString('en-CA');
function streak(days) {
  const set = new Set(days); let best = 0;
  for (const d of set) {
    let n = 1, x = new Date(d + 'T12:00');
    for (;;) { x.setDate(x.getDate() + 1); if (set.has(dayKey(x))) n++; else break; }
    best = Math.max(best, n);
  }
  return best;
}

/** Trophées généraux : [clé, nom, description, grade, (ctx) → [valeur, objectif], secret]. */
const GLOBAL = [
  ['welcome', 'Bienvenue', 'Lancer ton premier jeu', 'bronze', (c) => [c.played.length ? 1 : 0, 1]],
  ['night', 'Oiseau de nuit', 'Jouer entre minuit et 5 h du matin', 'bronze', (c) => [c.sessions.some((s) => new Date(s.start).getHours() < 5) ? 1 : 0, 1]],
  ['session1h', 'Session sérieuse', 'Jouer 1 heure d\'affilée', 'silver', (c) => [c.longest, H]],
  ['marathon', 'Marathon', 'Jouer 3 heures d\'affilée', 'gold', (c) => [c.longest, 3 * H]],
  ['five', 'Touche-à-tout', 'Lancer 5 jeux différents', 'silver', (c) => [c.played.length, 5]],
  ['tour', 'Tour du monde', 'Jouer sur chaque console de ta collection', 'gold', (c) => [c.consolesPlayed, Math.max(2, c.consolesOwned)]],
  ['collector', 'Collectionneur', 'Avoir 10 jeux dans Ludo', 'silver', (c) => [c.library.length, 10]],
  ['favs', 'Coups de cœur', 'Mettre 3 jeux en favoris', 'bronze', (c) => [c.favs, 3]],
  ['weekend', 'Week-end gamer', 'Jouer le samedi et le dimanche du même week-end', 'bronze', (c) => [c.weekend ? 1 : 0, 1]],
  ['streak3', 'En série', 'Jouer 3 jours d\'affilée', 'bronze', (c) => [c.streak, 3]],
  ['streak7', 'Inarrêtable', 'Jouer 7 jours d\'affilée', 'gold', (c) => [c.streak, 7]],
  ['days10', 'Habitué', 'Jouer 10 jours différents', 'silver', (c) => [c.days, 10]],
  ['gameboy', 'Nostalgique', 'Passer 1 heure sur la Game Boy', 'bronze', (c) => [c.byConsole.gb || 0, H]],
  ['total24', 'Un jour entier', '24 heures de jeu au total', 'gold', (c) => [c.total, 24 * H]],
  ['total100', 'Centenaire', '100 heures de jeu au total', 'platinum', (c) => [c.total, 100 * H]],
  ['springfield', 'D\'oh !', 'Passer 2 heures à Springfield', 'silver', (c) => [c.simpsons, 2 * H], true],
  ['hyrule', 'Héros du vent', 'Passer 5 heures à Hyrule', 'silver', (c) => [c.zelda, 5 * H], true],
];

function context(library) {
  const lib = new Map(library.map((g) => [g.id, g]));
  // seuls les jeux encore dans la bibliothèque comptent (ex. la PS3 retirée)
  const games = Object.fromEntries(Object.entries(state.games).filter(([id]) => lib.has(id)));
  const sessions = state.sessions.filter((s) => lib.has(s.id));
  const played = Object.entries(games).filter(([id, g]) => g.plays > 0 && lib.has(id)).map(([id]) => id);
  const byConsole = {};
  for (const [id, g] of Object.entries(games)) { const x = lib.get(id); if (x) byConsole[x.console] = (byConsole[x.console] || 0) + g.playtime; }
  const days = sessions.map((s) => dayKey(s.start));
  const set = new Set(days);
  const weekend = [...set].some((d) => new Date(d + 'T12:00').getDay() === 6 && set.has(dayKey(new Date(d + 'T12:00').getTime() + 86400e3)));
  const timeFor = (re) => Object.entries(games).filter(([id]) => re.test(lib.get(id)?.title || '')).reduce((a, [, g]) => a + g.playtime, 0);
  return {
    library, played, sessions, byConsole, weekend,
    longest: Math.max(0, ...sessions.map((s) => s.secs)),
    total: Object.values(games).reduce((a, g) => a + g.playtime, 0),
    consolesPlayed: Object.keys(byConsole).filter((k) => byConsole[k] > 0).length,
    consolesOwned: new Set(library.map((g) => g.console)).size,
    favs: Object.values(games).filter((g) => g.fav).length,
    streak: streak(days), days: set.size,
    simpsons: timeFor(/simpson/i), zelda: timeFor(/zelda/i),
  };
}

/** Liste complète, avec progression ; enregistre les nouveaux trophés et les renvoie à part. */
export function evaluate(library) {
  const c = context(library), now = Date.now(), fresh = [], list = [];
  const add = (key, t) => {
    const [v, goal] = t.progress;
    const done = v >= goal;
    if (done && !state.trophies[key]) { state.trophies[key] = now; fresh.push(key); }
    list.push({ key, ...t, progress: Math.min(1, goal ? v / goal : 0), value: v, goal, unlocked: state.trophies[key] || 0 });
  };
  for (const [key, name, desc, grade, fn, secret] of GLOBAL) add(key, { name, desc, grade, secret: !!secret, progress: fn(c) });
  for (const g of library) {
    const gs = state.games[g.id] || { playtime: 0, plays: 0 };
    for (const t of GAME_TIERS) add(`g:${g.id}:${t.tier}`, { name: t.name, desc: t.desc, grade: t.grade, game: g.id, gameTitle: g.title, progress: t.need(gs) });
  }
  if (fresh.length) save();
  const pts = list.filter((t) => t.unlocked).reduce((a, t) => a + POINTS[t.grade], 0);
  const level = Math.floor(Math.sqrt(pts / 12)) + 1;
  const floor = 12 * (level - 1) ** 2, next = 12 * level ** 2;
  return { list, fresh: list.filter((t) => fresh.includes(t.key)), points: pts, level, levelProgress: (pts - floor) / (next - floor), ctx: c };
}
