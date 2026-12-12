// Ludo — interface : bibliothèque, fiche de jeu, réglages. Pilotable à la souris, au clavier et à la manette.
import { h, render } from 'preact';
import { useState, useEffect, useMemo, useRef, useCallback } from 'hooks';
import htm from 'htm';
import { playTheme, stopTheme, sfx as rawSfx, setVolume } from './music.js';
const html = htm.bind(h);
const prefs = { music: true, ui: true };
const sfx = (n) => prefs.ui && rawSfx(n);

/* ------------------------------------------------------------ données */

const api = async (p, opts = {}) => {
  const r = await fetch('/api/' + p, { method: opts.method || 'GET', headers: opts.body ? { 'Content-Type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
  return j;
};
const native = (msg) => { try { window.webkit?.messageHandlers?.ludo?.postMessage(msg); } catch {} };

const fmtTime = (s) => {
  if (!s) return 'Jamais lancé';
  if (s < 60) return 'Moins d\'une minute';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
};
const fmtAgo = (t) => {
  if (!t) return '';
  const d = (Date.now() - t) / 1000;
  if (d < 3600) return 'il y a ' + Math.max(1, Math.round(d / 60)) + ' min';
  if (d < 86400) return 'il y a ' + Math.round(d / 3600) + ' h';
  const j = Math.round(d / 86400);
  return j === 1 ? 'hier' : j < 30 ? `il y a ${j} jours` : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
};
const fmtSize = (b) => (b > 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' Go' : Math.max(1, Math.round(b / 1e6)) + ' Mo');
const greeting = () => { const h = new Date().getHours(); return h < 6 ? 'Encore debout ?' : h < 12 ? 'Bonjour.' : h < 18 ? 'Bon après-midi.' : 'Bonsoir.'; };

/* ------------------------------------------------------------ navigation manette / clavier */

/** Élément focusable le plus proche dans une direction (navigation « spatiale », comme sur une console). */
function moveFocus(dir) {
  const scope = [...document.querySelectorAll('[data-scope]')].pop() || document.getElementById('app');
  const items = [...scope.querySelectorAll('[data-nav]')].filter((e) => e.offsetParent !== null);
  const cur = document.activeElement?.closest?.('[data-nav]');
  if (!cur || !scope.contains(cur)) { items[0]?.focus(); return; }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    let main, side;
    if (dir === 'left') { if (b.right > a.left + 4) continue; main = -dx; side = Math.abs(dy); }
    else if (dir === 'right') { if (b.left < a.right - 4) continue; main = dx; side = Math.abs(dy); }
    else if (dir === 'up') { if (b.bottom > a.top + 4) continue; main = -dy; side = Math.abs(dx); }
    else { if (b.top < a.bottom - 4) continue; main = dy; side = Math.abs(dx); }
    const score = main + side * (dir === 'left' || dir === 'right' ? 3 : 0.6);
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) { sfx('move'); best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
}

const padHandlers = new Set();
/** Appelé par la fenêtre native quand on appuie sur la manette PS5 (et par le clavier). */
window.ludoPad = (btn) => {
  for (const fn of [...padHandlers].reverse()) if (fn(btn) === true) return;
  if (['up', 'down', 'left', 'right'].includes(btn)) return moveFocus(btn);
  if (btn === 'cross') document.activeElement?.closest?.('[data-nav]')?.click();
};
const usePad = (fn, deps) => useEffect(() => { padHandlers.add(fn); return () => padHandlers.delete(fn); }, deps);

window.addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea') && !['ArrowDown', 'ArrowUp', 'Escape'].includes(e.key)) return;
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'circle' };
  if (map[e.key]) { e.preventDefault(); window.ludoPad(map[e.key]); }
});

/* ------------------------------------------------------------ composants */

function Cover({ game, consoles, big }) {
  const [ok, setOk] = useState(true);
  const c = consoles[game.console];
  useEffect(() => setOk(true), [game.id]);
  if (!ok) return html`<div class=${'cover fallback' + (big ? ' big' : '')} style=${{ '--c': c.color }}>
    <span class="fb-console">${c.short}</span><span class="fb-title">${game.title}</span></div>`;
  const src = '/api/cover/' + game.id;
  return html`<div class=${'cover' + (big ? ' big' : '')} style=${{ '--c': c.color }}>
    <img class="cover-bg" src=${src} alt="" aria-hidden="true" />
    <img class="cover-img" src=${src} alt=${game.title} loading="lazy" onError=${() => setOk(false)} />
  </div>`;
}

function Card({ game, consoles, onOpen }) {
  const c = consoles[game.console];
  return html`<button class="card" data-nav onClick=${() => onOpen(game)} title=${game.title}>
    <${Cover} game=${game} consoles=${consoles} />
    ${game.fav && html`<span class="card-fav" aria-label="Favori">♥</span>`}
    <span class="card-meta"><b>${game.title}</b><small><i style=${{ background: c.color }}></i>${c.name}</small></span>
  </button>`;
}

function Row({ title, games, consoles, onOpen, action }) {
  if (!games.length) return null;
  return html`<section class="row">
    <header class="row-head"><h2>${title}</h2>${action}</header>
    <div class="row-track">${games.map((g) => html`<${Card} key=${g.id} game=${g} consoles=${consoles} onOpen=${onOpen} />`)}</div>
  </section>`;
}

function Hero({ game, consoles, onPlay, onOpen }) {
  const c = consoles[game.console];
  return html`<section class="hero" style=${{ '--c': c.color }}>
    <img class="hero-bg" src=${'/api/cover/' + game.id} alt="" aria-hidden="true" onError=${(e) => (e.target.style.display = 'none')} />
    <div class="hero-cover"><${Cover} game=${game} consoles=${consoles} big /></div>
    <div class="hero-body">
      <span class="eyebrow">${game.playtime ? 'Reprendre' : 'À découvrir'}</span>
      <h1>${game.title}</h1>
      <p class="hero-meta"><span class="pill" style=${{ '--c': c.color }}>${c.name}</span>
        ${game.playtime ? html`<span>${fmtTime(game.playtime)} de jeu</span><span>·</span><span>${fmtAgo(game.lastPlayed)}</span>` : html`<span>Pas encore lancé</span>`}</p>
      <div class="hero-actions">
        <button class="btn primary big" data-nav autofocus onClick=${() => onPlay(game)}><span class="glyph">✕</span> ${game.playtime ? 'Reprendre' : 'Jouer'}</button>
        <button class="btn glass big" data-nav onClick=${() => onOpen(game)}>Fiche du jeu</button>
      </div>
    </div>
  </section>`;
}

/** Couleur dominante d'une jaquette (pour teinter la fiche). */
const colorCache = {};
function useCoverColor(id) {
  const [col, setCol] = useState(colorCache[id] || null);
  useEffect(() => {
    if (colorCache[id]) return setCol(colorCache[id]);
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = 24;
        const x = cv.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
        const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); const w = (mx - mn) / 255 + 0.05; if (mx < 30) continue; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w; }
        if (n) { const c = `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`; colorCache[id] = c; setCol(c); }
      } catch {}
    };
    img.src = '/api/cover/' + id;
  }, [id]);
  return col;
}

const GRADE = { bronze: 'Bronze', silver: 'Argent', gold: 'Or', platinum: 'Platine' };
function TrophyIcon({ grade, locked, size = 34 }) {
  return html`<span class=${'tro ' + grade + (locked ? ' locked' : '')} style=${{ width: size + 'px', height: size + 'px' }}>
    <svg viewBox="0 0 24 24"><path d="M7 3h10v3h3v2a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v4H8v-4h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V6h3V3zm10 5v2a2 2 0 0 0 1-1.7V8h-1zM6 8v.3A2 2 0 0 0 7 10V8H6z"/></svg></span>`;
}

function GameSheet({ game, consoles, setup, profile, onClose, onPlay, onFav }) {
  const c = consoles[game.console];
  const glow = useCoverColor(game.id);
  usePad((b) => {
    if (b === 'circle') { sfx('back'); onClose(); return true; }
    if (b === 'triangle') { onFav(game); return true; }
  }, [game]);
  const ref = useRef();
  useEffect(() => { ref.current?.querySelector('.btn.primary')?.focus(); sfx('open'); if (prefs.music) playTheme(game); return () => stopTheme(); }, [game.id]);
  const tros = (profile?.trophies || []).filter((t) => t.game === game.id);
  const got = tros.filter((t) => t.unlocked).length;
  const nextT = tros.find((t) => !t.unlocked);
  const pg = profile?.perGame?.[game.id];
  const needBios = c.id === 'ps2' && !setup.bios.ps2;
  const needFw = c.id === 'ps3' && !setup.bios.ps3;
  return html`<div class="modal-wrap" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="modal sheet" data-scope ref=${ref} style=${{ '--c': c.color, '--glow': glow || c.color }}>
      <img class="sheet-bg" src=${'/api/cover/' + game.id} alt="" aria-hidden="true" onError=${(e) => (e.target.style.display = 'none')} />
      <div class="sheet-cover"><${Cover} game=${game} consoles=${consoles} big /></div>
      <div class="sheet-body">
        <span class="pill" style=${{ '--c': c.color }}>${c.name}${game.region ? ' · ' + game.region : ''}</span>
        <h1>${game.title}</h1>
        <dl class="facts">
          <div><dt>Temps de jeu</dt><dd>${fmtTime(game.playtime)}</dd></div>
          <div><dt>Dernière partie</dt><dd>${game.lastPlayed ? fmtAgo(game.lastPlayed) : '—'}</dd></div>
          <div><dt>Sessions</dt><dd>${pg?.sessions || game.plays || 0}${pg?.longest >= 60 ? html`<small> · record ${fmtTime(pg.longest)}</small>` : ''}</dd></div>
          <div><dt>Fichier</dt><dd>${game.ext === 'ps3dir' ? 'Dossier' : game.ext.toUpperCase() + ' · ' + fmtSize(game.size)}</dd></div>
        </dl>
        ${tros.length > 0 && html`<div class="sheet-tros">
          <div class="tros-row">${tros.map((t) => html`<span class="tro-wrap" title=${t.name + ' — ' + t.desc}><${TrophyIcon} grade=${t.grade} locked=${!t.unlocked} size=${30} /></span>`)}</div>
          <div class="tros-text"><b>${got}/${tros.length} trophées</b>${nextT ? html`<small>Prochain : ${nextT.name} · ${nextT.desc} (${Math.round(nextT.progress * 100)} %)</small>` : html`<small>Tout est débloqué. Respect.</small>`}</div>
          ${nextT && html`<div class="bar"><i style=${{ width: Math.round(nextT.progress * 100) + '%' }}></i></div>`}
        </div>`}
        <p class="now-playing">${prefs.music ? html`<span class="eq"><i></i><i></i><i></i></span> ${game.music ? 'Ta musique' : 'Thème de ' + game.title}` : ''}</p>
        ${needFw && html`<p class="warn">${setup.bios.ps3Pup ? 'Le firmware PS3 n\'est pas encore installé : appuie sur Jouer, RPCS3 l\'installe (1 à 2 minutes), puis relance.' : 'Il manque le firmware PS3 : télécharge PS3UPDAT.PUP sur le site de PlayStation (gratuit) et mets-le dans le dossier BIOS.'}</p>`}
        ${needBios && html`<p class="warn">Il manque le BIOS de ta PS2. Copie son fichier (.bin d'environ 4 Mo) dans le dossier BIOS, puis relance.</p>`}
        <div class="sheet-actions">
          <button class="btn primary big" data-nav onClick=${() => onPlay(game)}><span class="glyph">✕</span> ${game.playtime ? 'Reprendre' : 'Jouer'}</button>
          <button class=${'btn glass big' + (game.fav ? ' on' : '')} data-nav onClick=${() => onFav(game)}><span class="glyph">△</span> ${game.fav ? 'Favori' : 'Ajouter aux favoris'}</button>
          <button class="btn glass" data-nav onClick=${() => api('reveal', { method: 'POST', body: { id: game.id } })}>Afficher dans le Finder</button>
        </div>
        ${c.emu === 'retroarch' && html`<p class="hint">Pendant la partie : <b>L3 + R3</b> ouvre le menu (sauvegardes, options). Ta progression est gardée automatiquement.</p>`}
        ${c.emu !== 'retroarch' && html`<p class="hint">Les sauvegardes se font comme sur la vraie console (carte mémoire). <b>Bouton PS</b> pour revenir à Ludo.</p>`}
      </div>
      <button class="close" data-nav onClick=${() => { sfx('back'); onClose(); }} aria-label="Fermer">✕</button>
    </div>
  </div>`;
}

/* ------------------------------------------------------------ profil et trophées */
function Profile({ profile, games, consoles, onClose, onOpen }) {
  usePad((b) => { if (b === 'circle') { sfx('back'); onClose(); return true; } }, []);
  const ref = useRef();
  const [tab, setTab] = useState('all');
  useEffect(() => { ref.current?.querySelector('[data-nav]')?.focus(); sfx('open'); }, []);
  if (!profile) return null;
  const P = profile;
  const glob = P.trophies.filter((t) => !t.game);
  const byGame = P.trophies.filter((t) => t.game && t.unlocked).sort((a, b) => b.unlocked - a.unlocked);
  const count = (g) => P.trophies.filter((t) => t.grade === g && t.unlocked).length;
  const maxDay = Math.max(1, ...P.days.map((d) => d.secs));
  const totC = Object.values(P.byConsole).reduce((a, b) => a + b, 0) || 1;
  const shown = tab === 'all' ? glob : tab === 'done' ? glob.filter((t) => t.unlocked) : glob.filter((t) => !t.unlocked);
  return html`<div class="modal-wrap" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="modal profile" data-scope ref=${ref}>
      <header class="prof-head">
        <div class="lvl"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="ring-bg" /><circle cx="18" cy="18" r="16" class="ring" style=${{ strokeDasharray: `${P.levelProgress * 100.5} 100.5` }} /></svg><b>${P.level}</b></div>
        <div><span class="eyebrow">Niveau ${P.level} · ${P.points} points</span><h1>Ton profil de joueur</h1>
          <p class="tro-count"><span><${TrophyIcon} grade="platinum" size=${18} /> ${count('platinum')}</span><span><${TrophyIcon} grade="gold" size=${18} /> ${count('gold')}</span><span><${TrophyIcon} grade="silver" size=${18} /> ${count('silver')}</span><span><${TrophyIcon} grade="bronze" size=${18} /> ${count('bronze')}</span></p></div>
      </header>
      <div class="stat-tiles">
        <div><small>Temps de jeu</small><b>${fmtTime(P.total)}</b></div>
        <div><small>Sessions</small><b>${P.sessions}</b></div>
        <div><small>Plus longue partie</small><b>${P.longest ? fmtTime(P.longest) : '—'}</b></div>
        <div><small>Meilleure série</small><b>${P.streak} jour${P.streak > 1 ? 's' : ''}</b></div>
      </div>
      <div class="prof-grid">
        <section><h3>Les 14 derniers jours</h3>
          <div class="days">${P.days.map((d) => html`<div class="day" title=${d.day + ' · ' + fmtTime(d.secs)}><i style=${{ height: Math.max(d.secs ? 6 : 2, (d.secs / maxDay) * 100) + '%' }} class=${d.secs ? 'on' : ''}></i><small>${new Date(d.day + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'narrow' })}</small></div>`)}</div>
        </section>
        <section><h3>Par console</h3>
          ${Object.entries(P.byConsole).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => html`<div class="cbar"><span>${consoles[k]?.name || k}</span><div class="bar"><i style=${{ width: (v / totC) * 100 + '%', background: consoles[k]?.color }}></i></div><small>${fmtTime(v)}</small></div>`)}
          ${!Object.values(P.byConsole).some((v) => v > 0) && html`<p class="muted">Lance un jeu pour remplir tes stats.</p>`}
        </section>
      </div>
      ${P.top.length > 0 && html`<section><h3>Tes jeux les plus joués</h3>
        <div class="top-games">${P.top.map((t, i) => { const g = games.find((x) => x.id === t.id); return g && html`<button class="top-game" data-nav onClick=${() => onOpen(g)}><span class="rank">${i + 1}</span><${Cover} game=${g} consoles=${consoles} /><b>${t.title}</b><small>${fmtTime(t.playtime)}</small></button>`; })}</div></section>`}
      <section>
        <div class="tro-head"><h3>Trophées</h3><div class="seg mini">${[['all', 'Tous'], ['done', 'Obtenus'], ['todo', 'À gagner']].map(([k, l]) => html`<button data-nav class=${'seg-opt' + (tab === k ? ' on' : '')} onClick=${() => setTab(k)}>${l}</button>`)}</div></div>
        <div class="tro-grid">${shown.map((t) => html`<div class=${'tro-card' + (t.unlocked ? ' got' : '')}>
          <${TrophyIcon} grade=${t.grade} locked=${!t.unlocked} size=${40} />
          <div><b>${t.secret && !t.unlocked ? 'Trophée secret' : t.name}</b><small>${t.secret && !t.unlocked ? 'Continue de jouer pour le découvrir…' : t.desc}</small>
            ${t.unlocked ? html`<em>${GRADE[t.grade]} · ${new Date(t.unlocked).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</em>` : html`<div class="bar"><i style=${{ width: Math.round(t.progress * 100) + '%' }}></i></div>`}</div>
        </div>`)}</div>
        ${byGame.length > 0 && html`<h3 class="sub">Par jeu</h3><div class="tro-grid">${byGame.map((t) => html`<div class="tro-card got"><${TrophyIcon} grade=${t.grade} size=${40} /><div><b>${t.name}</b><small>${t.gameTitle}</small><em>${GRADE[t.grade]} · ${new Date(t.unlocked).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</em></div></div>`)}</div>`}
      </section>
      <button class="close" data-nav onClick=${() => { sfx('back'); onClose(); }} aria-label="Fermer">✕</button>
    </div>
  </div>`;
}

function TrophyPop({ items }) {
  return html`<div class="tro-pops">${items.map((t) => html`<div class=${'tro-pop ' + t.grade} key=${t.key}>
    <${TrophyIcon} grade=${t.grade} size=${44} /><div><small>Trophée débloqué · ${GRADE[t.grade]}</small><b>${t.name}</b><span>${t.gameTitle ? t.gameTitle + ' · ' : ''}${t.desc}</span></div></div>`)}</div>`;
}

/** Roulette « Je ne sais pas à quoi jouer » */
function Roulette({ games, consoles, onDone, onClose }) {
  const [i, setI] = useState(0);
  const pickRef = useRef(Math.floor(Math.random() * games.length));
  useEffect(() => {
    let n = 0, delay = 40, stop = false;
    const total = 14 + games.length + pickRef.current; // ≈ 3 secondes, de plus en plus lent
    const step = () => { if (stop) return; n++; setI(n % games.length); sfx('move');
      if (n >= total) { setTimeout(() => !stop && onDone(games[n % games.length]), 650); return; }
      delay = 40 + 380 * (n / total) ** 3; setTimeout(step, delay); };
    step(); return () => { stop = true; };
  }, []);
  usePad((b) => { if (b === 'circle') { onClose(); return true; } return true; }, []);
  const g = games[i];
  return html`<div class="modal-wrap roulette" onClick=${onClose}><div class="roul-card" data-scope>
    <span class="eyebrow">Ludo choisit pour toi…</span>
    <div class="roul-cover"><${Cover} game=${g} consoles=${consoles} big /></div><h2>${g.title}</h2></div></div>`;
}

function Playing({ run, game, consoles, onStop }) {
  const c = consoles[run.console] || {};
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  usePad((b) => { if (b === 'circle' || b === 'cross') return true; }, []); // pas d'action accidentelle derrière le jeu
  const secs = Math.floor((now - run.start) / 1000);
  return html`<div class="playing" data-scope style=${{ '--c': c.color }}>
    ${game && html`<img class="hero-bg" src=${'/api/cover/' + game.id} alt="" aria-hidden="true" onError=${(e) => (e.target.style.display = 'none')} />`}
    <div class="playing-card">
      ${game && html`<div class="playing-cover"><${Cover} game=${game} consoles=${consoles} big /></div>`}
      <span class="eyebrow"><i class="live"></i> En jeu · ${c.name}</span>
      <h1>${run.title}</h1>
      <p class="clock">${Math.floor(secs / 60)} min ${String(secs % 60).padStart(2, '0')}</p>
      <p class="muted">Appuie sur le <b>bouton PS</b> de ta manette pour quitter le jeu et revenir ici.</p>
      <div class="hero-actions center">
        <button class="btn glass" data-nav onClick=${() => native({ type: 'focusPid', pid: run.pid })}>Revenir au jeu</button>
        <button class="btn danger" data-nav onClick=${onStop}>Quitter le jeu</button>
      </div>
    </div>
  </div>`;
}

function Settings({ data, onClose, reload }) {
  const s = data.settings; const st = data.setup;
  usePad((b) => { if (b === 'circle') { onClose(); return true; } }, []);
  const ref = useRef();
  useEffect(() => { ref.current?.querySelector('[data-nav]')?.focus(); }, []);
  const set = async (b) => { await api('settings', { method: 'PUT', body: b }); reload(); };
  const Q = [['performance', 'Fluide', 'Résolution ×2, priorité à la vitesse'], ['equilibre', 'Équilibré', 'Résolution ×3, environ 1080p'], ['beaute', 'Très beau', 'Résolution ×4, pour les jeux légers']];
  return html`<div class="modal-wrap" onClick=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="modal settings" data-scope ref=${ref}>
      <h1>Réglages</h1>
      <section>
        <h3>Qualité de l'image</h3>
        <div class="seg">${Q.map(([k, t, d]) => html`<button data-nav class=${'seg-opt' + (s.quality === k ? ' on' : '')} onClick=${() => set({ quality: k })}><b>${t}</b><small>${d}</small></button>`)}</div>
        <p class="hint">Avec ta puce M4, « Équilibré » est le bon choix pour la GameCube, la Wii et la PS2.</p>
      </section>
      <section>
        <h3>Reprise automatique</h3>
        <button data-nav class=${'toggle' + (s.resume ? ' on' : '')} onClick=${() => set({ resume: !s.resume })}>
          <i></i><span><b>Reprendre là où je me suis arrêté</b><small>Pour la PSP, la DS et la Game Boy : sauvegarde automatique en quittant.</small></span></button>
      </section>
      <section>
        <h3>Son</h3>
        <button data-nav class=${'toggle' + (s.music ? ' on' : '')} onClick=${() => set({ music: !s.music })}>
          <i></i><span><b>Musique d'ambiance</b><small>Un petit thème joue quand tu ouvres la fiche d'un jeu.</small></span></button>
        <div class="seg">${[[0.25, 'Doux'], [0.5, 'Moyen'], [0.8, 'Fort']].map(([v, t]) => html`<button data-nav class=${'seg-opt' + (Math.abs(s.volume - v) < 0.01 ? ' on' : '')} onClick=${() => { setVolume(v); set({ volume: v }); }}><b>${t}</b></button>`)}</div>
        <button data-nav class=${'toggle' + (s.uiSounds ? ' on' : '')} onClick=${() => set({ uiSounds: !s.uiSounds })}>
          <i></i><span><b>Sons de l'interface</b><small>Petits clics en naviguant, fanfare quand tu gagnes un trophée.</small></span></button>
        <div class="path-row"><span class="muted">Ta propre musique pour un jeu : mets un fichier MP3 ou M4A nommé comme le jeu dans le dossier Musiques (ou « PS2.mp3 » pour toute une console).</span>
          <button class="btn glass" data-nav onClick=${() => api('reveal', { method: 'POST', body: { folder: 'music' } })}>Ouvrir Musiques</button></div>
      </section>
      <section>
        <h3>Dossier des jeux</h3>
        <div class="path-row"><code>${s.gamesDir}</code>
          <button class="btn glass" data-nav onClick=${() => api('reveal', { method: 'POST', body: {} })}>Ouvrir</button>
          <button class="btn glass" data-nav onClick=${() => api('rescan', { method: 'POST' }).then(reload)}>Actualiser</button></div>
      </section>
      <section>
        <h3>BIOS</h3>
        <ul class="checks">
          <li class=${st.bios.ps2 ? 'ok' : 'ko'}><b>PS2</b> ${st.bios.ps2 ? html`prêt (${st.bios.ps2})` : 'obligatoire, manquant : copie le BIOS de ta PS2 dans le dossier BIOS'}</li>
        </ul>
        <button class="btn glass" data-nav onClick=${() => api('reveal', { method: 'POST', body: { folder: 'bios' } })}>Ouvrir le dossier BIOS</button>
      </section>
      <section>
        <h3>Émulateurs</h3>
        <ul class="checks">${Object.entries(st.emulators).map(([k, e]) => html`<li class=${e.installed ? 'ok' : 'ko'}>
          <b>${e.name}</b> <span class="muted">${e.consoles}</span>
          ${e.installed && html`<button class="link" data-nav onClick=${() => api('open-emulator/' + k, { method: 'POST' })}>Réglages avancés</button>`}</li>`)}</ul>
      </section>
      <section>
        <h3>Manette</h3>
        <p class="pad-state">${window.__ludoPadName ? html`<span class="ok-dot"></span> ${window.__ludoPadName} connectée` : html`<span class="ko-dot"></span> Aucune manette détectée. Allume ta DualSense (bouton PS) ou branche-la en USB.`}</p>
        <div class="legend"><span><span class="glyph">✕</span> Valider / Jouer</span><span><span class="glyph">○</span> Retour</span><span><span class="glyph">△</span> Favori</span><span><b>L1 R1</b> Changer de console</span><span><b>PS</b> Quitter le jeu</span></div>
      </section>
      <button class="close" data-nav onClick=${onClose} aria-label="Fermer">✕</button>
    </div>
  </div>`;
}

function Empty({ data }) {
  const shown = data.consoles;
  return html`<section class="empty">
    <div class="empty-card">
      <span class="eyebrow">Bienvenue dans Ludo</span>
      <h1>Ajoute tes premiers jeux</h1>
      <p>Glisse tes jeux dans le dossier <b>Jeux</b>, chacun dans le dossier de sa console. Ils apparaissent ici tout seuls, avec leur jaquette.</p>
      <div class="hero-actions"><button class="btn primary big" data-nav autofocus onClick=${() => api('reveal', { method: 'POST', body: {} })}>Ouvrir le dossier Jeux</button></div>
      <p class="hint">Les jeux viennent de tes propres disques ou cartouches. Ludo ne télécharge aucun jeu.</p>
    </div>
    <div class="console-grid">${shown.map((c) => html`<button class="console-tile" data-nav style=${{ '--c': c.color }} onClick=${() => api('reveal', { method: 'POST', body: { folder: c.id } })}>
      <b>${c.name}</b><small>Dossier « ${c.folder} »</small></button>`)}</div>
  </section>`;
}

/* ------------------------------------------------------------ application */

function App() {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState(null);
  const [, force] = useState(0);
  const [profile, setProfile] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [pops, setPops] = useState([]);
  const [roulette, setRoulette] = useState(false);
  const loadProfile = useCallback(() => api('profile').then(setProfile).catch(() => {}), []);

  const load = useCallback(() => api('state').then(setData).catch(() => setTimeout(load, 1000)), []);
  useEffect(() => {
    load(); loadProfile();
    const es = new EventSource('/api/events');
    es.addEventListener('trophies', (e) => {
      const list = JSON.parse(e.data);
      list.forEach((t, i) => setTimeout(() => { setPops((p) => [...p, t]); sfx('trophy'); setTimeout(() => setPops((p) => p.filter((x) => x.key !== t.key)), 6500); }, 900 + i * 1400));
      loadProfile();
    });
    es.addEventListener('library', load);
    es.addEventListener('settings', load);
    es.addEventListener('running', (e) => {
      const cur = JSON.parse(e.data);
      setData((d) => d && { ...d, running: cur });
      if (!cur) { load(); loadProfile(); native({ type: 'focusSelf' }); }
    });
    window.ludoPadName = (name) => { window.__ludoPadName = name; force((n) => n + 1); if (name) api('settings', { method: 'PUT', body: { padName: name } }).catch(() => {}); };
    window.ludoPadName(window.__ludoPadName || '');
    return () => es.close();
  }, []);

  const notify = (text, kind) => { setToast({ text, kind }); clearTimeout(notify.t); notify.t = setTimeout(() => setToast(null), 4500); };

  if (data) { prefs.music = data.settings.music !== false; prefs.ui = data.settings.uiSounds !== false; }
  useEffect(() => { if (data) setVolume(data.settings.volume ?? 0.5); }, [data?.settings?.volume]);
  useEffect(() => { if (data && data.settings.music === false) stopTheme(); }, [data?.settings?.music]); // coupée : s'arrête tout de suite
  const consoles = useMemo(() => Object.fromEntries((data?.consoles || []).map((c) => [c.id, c])), [data]);
  const games = data?.games || [];
  const present = useMemo(() => (data?.consoles || []).filter((c) => games.some((g) => g.console === c.id)), [data]);
  const tabs = ['all', ...present.map((c) => c.id)];

  const play = async (g) => {
    try {
      stopTheme(); sfx('play');
      const r = await api('play/' + g.id, { method: 'POST' });
      setOpen(null);
      native({ type: 'focusPid', pid: r.pid });
    } catch (e) { notify(e.message, 'err'); }
  };
  const fav = async (g) => {
    const r = await api('fav/' + g.id, { method: 'POST' });
    setData((d) => ({ ...d, games: d.games.map((x) => (x.id === g.id ? { ...x, fav: r.fav } : x)) }));
    setOpen((o) => (o && o.id === g.id ? { ...o, fav: r.fav } : o));
  };
  const stop = () => api('stop', { method: 'POST' });

  usePad((b) => {
    if (data?.running) return false;
    if (b === 'l1' || b === 'r1') {
      const i = tabs.indexOf(filter);
      setFilter(tabs[(i + (b === 'r1' ? 1 : tabs.length - 1)) % tabs.length]);
      return true;
    }
    if (b === 'options') { setSettings(true); return true; }
    if (b === 'square') { setShowProfile(true); return true; }
    if (b === 'circle' && filter !== 'all') { setFilter('all'); return true; }
  }, [filter, tabs.join(), data?.running]);

  // focus sur le premier élément au changement d'onglet
  useEffect(() => { requestAnimationFrame(() => (document.querySelector('main .card, main .hero [data-nav]') || document.querySelector('main [data-nav]'))?.focus({ preventScroll: true })); window.scrollTo({ top: 0 }); }, [filter]);

  if (!data) return html`<div class="boot"><div class="logo-mark"></div></div>`;

  const needle = q.trim().toLowerCase();
  const list = games.filter((g) => (filter === 'all' || g.console === filter) && (!needle || g.title.toLowerCase().includes(needle)));
  const recent = games.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed);
  const hero = recent[0] || games.slice().sort((a, b) => b.added - a.added)[0];
  const runningGame = data.running && games.find((g) => g.id === data.running.id);

  let content;
  if (!games.length) content = html`<${Empty} data=${data} />`;
  else if (needle || filter !== 'all') {
    const c = consoles[filter];
    content = html`<section class="grid-page">
      <header class="grid-head" style=${{ '--c': c?.color }}>
        <div><span class="eyebrow">${needle ? 'Recherche' : c.year}</span><h1>${needle ? `« ${q} »` : c.name}</h1>
        <p class="muted">${list.length} jeu${list.length > 1 ? 'x' : ''}</p></div>
        ${c && html`<button class="btn glass" data-nav onClick=${() => api('reveal', { method: 'POST', body: { folder: c.id } })}>Ouvrir le dossier</button>`}
      </header>
      <div class="grid">${list.map((g) => html`<${Card} key=${g.id} game=${g} consoles=${consoles} onOpen=${setOpen} />`)}</div>
      ${!list.length && html`<p class="muted center">Aucun jeu ne correspond.</p>`}
    </section>`;
  } else {
    const favs = games.filter((g) => g.fav);
    const added = games.slice().sort((a, b) => b.added - a.added).slice(0, 14);
    content = html`
      <div class="greet"><div><h1>${greeting()}</h1><p class="muted">${games.length} jeu${games.length > 1 ? 'x' : ''} sur ${present.length} console${present.length > 1 ? 's' : ''}${recent.length ? ' · ' + fmtTime(games.reduce((s, g) => s + g.playtime, 0)) + ' de jeu en tout' : ''}</p></div>
        ${games.length > 1 && html`<button class="btn glass" data-nav onClick=${() => setRoulette(true)}>🎲 Je ne sais pas à quoi jouer</button>`}</div>
      ${hero && html`<${Hero} game=${hero} consoles=${consoles} onPlay=${play} onOpen=${setOpen} />`}
      <${Row} title="Joués récemment" games=${recent.slice(1, 15)} consoles=${consoles} onOpen=${setOpen} />
      <${Row} title="Favoris" games=${favs} consoles=${consoles} onOpen=${setOpen} />
      <${Row} title="Ajoutés récemment" games=${added} consoles=${consoles} onOpen=${setOpen} />
      ${present.map((c) => html`<${Row} key=${c.id} title=${c.name} games=${games.filter((g) => g.console === c.id)} consoles=${consoles} onOpen=${setOpen}
          action=${html`<button class="link" data-nav onClick=${() => setFilter(c.id)}>Tout voir</button>`} />`)}`;
  }

  return html`<div class=${'app' + (data.running ? ' is-playing' : '')}>
    <header class="top">
      <div class="brand"><span class="logo-mark"></span><b>Ludo</b></div>
      ${present.length > 0 && html`<nav class="tabs">
        <span class="tab-hint">L1</span>
        ${tabs.map((t) => html`<button data-nav class=${'tab' + (filter === t ? ' on' : '')} style=${{ '--c': consoles[t]?.color }} onClick=${() => setFilter(t)}>${t === 'all' ? 'Accueil' : consoles[t].short}</button>`)}
        <span class="tab-hint">R1</span>
      </nav>`}
      <div class="top-right">
        ${games.length > 0 && html`<label class="search"><span>⌕</span><input data-nav placeholder="Rechercher" value=${q} onInput=${(e) => setQ(e.target.value)} /></label>`}
        ${profile && html`<button class="lvl-btn" data-nav onClick=${() => setShowProfile(true)} title="Profil et trophées">
          <span class="lvl small"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" class="ring-bg" /><circle cx="18" cy="18" r="16" class="ring" style=${{ strokeDasharray: `${profile.levelProgress * 100.5} 100.5` }} /></svg><b>${profile.level}</b></span>
          <span><${TrophyIcon} grade="gold" size=${16} /> ${profile.trophies.filter((t) => t.unlocked).length}</span></button>`}
        <button class="icon-btn" data-nav onClick=${() => setSettings(true)} aria-label="Réglages" title="Réglages">⚙︎</button>
      </div>
    </header>
    <main>${content}</main>
    <footer class="legend-bar"><span><span class="glyph">✕</span> Ouvrir</span><span><span class="glyph">○</span> Retour</span><span><span class="glyph">△</span> Favori</span><span><b>L1/R1</b> Consoles</span><span><span class="glyph">□</span> Trophées</span><span><b>Options</b> Réglages</span></footer>
    ${open && html`<${GameSheet} game=${games.find((g) => g.id === open.id) || open} consoles=${consoles} setup=${data.setup} profile=${profile} onClose=${() => setOpen(null)} onPlay=${play} onFav=${fav} />`}
    ${showProfile && html`<${Profile} profile=${profile} games=${games} consoles=${consoles} onClose=${() => setShowProfile(false)} onOpen=${(g) => { setShowProfile(false); setOpen(g); }} />`}
    ${roulette && html`<${Roulette} games=${games} consoles=${consoles} onClose=${() => setRoulette(false)} onDone=${(g) => { setRoulette(false); setOpen(g); }} />`}
    ${pops.length > 0 && html`<${TrophyPop} items=${pops} />`}
    ${settings && html`<${Settings} data=${data} onClose=${() => setSettings(false)} reload=${load} />`}
    ${data.running && html`<${Playing} run=${data.running} game=${runningGame} consoles=${consoles} onStop=${stop} />`}
    ${toast && html`<div class=${'toast ' + (toast.kind || '')}>${toast.text}</div>`}
  </div>`;
}

render(html`<${App} />`, document.getElementById('app'));
