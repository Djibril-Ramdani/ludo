// Lancement des jeux : réglages préparés pour chaque émulateur (plein écran, qualité, manette PS5), suivi du temps de jeu.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import dgram from 'node:dgram';
import { spawn } from 'node:child_process';
import { byId } from './consoles.js';
import { state, save, gameState, DATA_DIR } from './store.js';
import { biosDir } from './scan.js';

const HOME = os.homedir();
const SUPPORT = path.join(HOME, 'Library/Application Support');

export const EMULATORS = {
  dolphin: { name: 'Dolphin', app: '/Applications/Dolphin.app', bin: 'Contents/MacOS/Dolphin', consoles: 'GameCube, Wii' },
  pcsx2: { name: 'PCSX2', app: '/Applications/PCSX2.app', bin: 'Contents/MacOS/PCSX2', consoles: 'PS2' },
  retroarch: { name: 'RetroArch', app: '/Applications/RetroArch.app', bin: 'Contents/MacOS/RetroArch', consoles: 'PSP, DS, Game Boy' },
};
const RA_DIR = path.join(SUPPORT, 'RetroArch');
const coreFile = (core) => path.join(RA_DIR, 'cores', core + '_libretro.dylib');

/* ------------------------------------------------------------------ INI */

/** Modifie des clés d'un fichier INI sans toucher au reste (réglages faits à la main conservés). */
function setIni(file, sections) {
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/); } catch {}
  for (const [sec, kv] of Object.entries(sections)) {
    let start = lines.findIndex((l) => l.trim() === `[${sec}]`);
    if (start < 0) { if (lines.length && lines[lines.length - 1] !== '') lines.push(''); lines.push(`[${sec}]`); start = lines.length - 1; }
    let end = lines.findIndex((l, i) => i > start && /^\s*\[.*\]\s*$/.test(l));
    if (end < 0) end = lines.length;
    for (const [k, v] of Object.entries(kv)) {
      const i = lines.findIndex((l, j) => j > start && j < end && l.split('=')[0].trim() === k);
      const line = `${k} = ${v}`;
      if (i >= 0) lines[i] = line; else { lines.splice(end, 0, line); end++; }
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n').replace(/\n*$/, '\n'));
}

const SCALE = { performance: 2, equilibre: 3, beaute: 4 };
const scale = () => SCALE[state.settings.quality] || 3;

/* -------------------------------------------------------------- Dolphin */

// manette détectée par Ludo (DualSense, Xbox…) : même nom côté SDL, donc côté Dolphin
const padDevice = () => `SDL/0/${state.settings.padName || 'DualSense Wireless Controller'}`;
function prepareDolphin() {
  const cfg = path.join(SUPPORT, 'Dolphin/Config');
  const root = state.settings.gamesDir;
  setIni(path.join(cfg, 'Dolphin.ini'), {
    General: { ISOPaths: 2, ISOPath0: path.join(root, 'GameCube'), ISOPath1: path.join(root, 'Wii') },
    Interface: { ConfirmStop: 'False', ShowActiveTitle: 'True' },
    Display: { Fullscreen: 'True', RenderToMain: 'False' },
    Core: { GFXBackend: 'Metal', SIDevice0: 6, SelectedLanguage: 2, CPUThread: 'True', EnableCheats: 'False' },
    Analytics: { PermissionAsked: 'True', Enabled: 'False' },
    AutoUpdate: { UpdateTrack: '' },
  });
  setIni(path.join(cfg, 'GFX.ini'), {
    Settings: { InternalResolution: scale(), ShaderCompilationMode: 1, WaitForShadersBeforeStarting: 'False', ShowFPS: 'False' },
    Enhancements: { MaxAnisotropy: 3 },
  });
  wiiFrench();
  // manette GameCube : disposition proche de l'originale (A en bas, B à gauche)
  setIni(path.join(cfg, 'GCPadNew.ini'), {
    GCPad1: {
      Device: padDevice(),
      'Buttons/A': '`Button S`', 'Buttons/B': '`Button W`', 'Buttons/X': '`Button E`', 'Buttons/Y': '`Button N`',
      'Buttons/Z': '`Shoulder R`', 'Buttons/Start': '`Start`',
      'Main Stick/Up': '`Left Y+`', 'Main Stick/Down': '`Left Y-`', 'Main Stick/Left': '`Left X-`', 'Main Stick/Right': '`Left X+`',
      'Main Stick/Calibration': '100.00',
      'C-Stick/Up': '`Right Y+`', 'C-Stick/Down': '`Right Y-`', 'C-Stick/Left': '`Right X-`', 'C-Stick/Right': '`Right X+`',
      'C-Stick/Calibration': '100.00',
      'Triggers/L': '`Trigger L`', 'Triggers/R': '`Trigger R`', 'Triggers/L-Analog': '`Trigger L`', 'Triggers/R-Analog': '`Trigger R`',
      'D-Pad/Up': '`Pad N`', 'D-Pad/Down': '`Pad S`', 'D-Pad/Left': '`Pad W`', 'D-Pad/Right': '`Pad E`',
      'Rumble/Motor': '`Motor L` | `Motor R`',
    },
  });
  // Wiimote émulée + Nunchuk ; le pointeur suit le stick droit
  setIni(path.join(cfg, 'WiimoteNew.ini'), {
    Wiimote1: {
      Device: padDevice(), Source: 1, Extension: 'Nunchuk',
      'Buttons/A': '`Button S`', 'Buttons/B': '`Trigger R`', 'Buttons/1': '`Button W`', 'Buttons/2': '`Button N`',
      'Buttons/-': '`Back`', 'Buttons/+': '`Start`', 'Buttons/Home': '`Thumb R`',
      'D-Pad/Up': '`Pad N`', 'D-Pad/Down': '`Pad S`', 'D-Pad/Left': '`Pad W`', 'D-Pad/Right': '`Pad E`',
      'IR/Up': '`Right Y+`', 'IR/Down': '`Right Y-`', 'IR/Left': '`Right X-`', 'IR/Right': '`Right X+`',
      'Shake/X': '`Shoulder R`', 'Shake/Y': '`Shoulder R`', 'Shake/Z': '`Shoulder R`',
      'Nunchuk/Buttons/C': '`Shoulder L`', 'Nunchuk/Buttons/Z': '`Trigger L`',
      'Nunchuk/Stick/Up': '`Left Y+`', 'Nunchuk/Stick/Down': '`Left Y-`', 'Nunchuk/Stick/Left': '`Left X-`', 'Nunchuk/Stick/Right': '`Left X+`',
      'Nunchuk/Stick/Calibration': '100.00',
      'Rumble/Motor': '`Motor L` | `Motor R`',
    },
  });
}

/** Langue de la Wii en français : elle se règle dans la mémoire système (SYSCONF), pas dans Dolphin.ini. */
function wiiFrench() {
  const file = path.join(SUPPORT, 'Dolphin/Wii/shared2/sys/SYSCONF');
  let b;
  try { b = fs.readFileSync(file); } catch { return; } // créée par Dolphin au premier jeu Wii
  if (b.subarray(0, 4).toString('latin1') !== 'SCv0') return;
  const n = b.readUInt16BE(4);
  for (let i = 0; i < n; i++) {
    const o = b.readUInt16BE(6 + i * 2), len = (b[o] & 31) + 1;
    if (b[o] >> 5 === 3 && b.subarray(o + 1, o + 1 + len).toString('latin1') === 'IPL.LNG') {
      if (b[o + 1 + len] !== 3) { b[o + 1 + len] = 3; fs.writeFileSync(file, b); } // 3 = français
      return;
    }
  }
}

/* ---------------------------------------------------------------- PCSX2 */

/** BIOS PS2 : un fichier de 4 Mo dans le dossier BIOS. */
export function findPs2Bios() {
  const dir = biosDir(state.settings.gamesDir);
  try {
    return fs.readdirSync(dir).find((f) => {
      if (!/\.(bin|rom0|rom)$/i.test(f)) return false;
      const s = fs.statSync(path.join(dir, f)).size;
      return s >= 4 * 1024 * 1024 && s <= 4.5 * 1024 * 1024;
    }) || null;
  } catch { return null; }
}

function preparePcsx2() {
  const bios = findPs2Bios();
  const pad = (k) => `SDL-0/${k}`;
  setIni(path.join(SUPPORT, 'PCSX2/inis/PCSX2.ini'), {
    UI: { SettingsVersion: 1, SetupWizardIncomplete: 'false', ConfirmShutdown: 'false', StartFullscreen: 'true', HideMouseCursor: 'true', InhibitScreensaver: 'true' },
    Folders: { Bios: biosDir(state.settings.gamesDir) },
    Filenames: bios ? { BIOS: bios } : {},
    EmuCore: { EnableFastBoot: 'true' },
    'EmuCore/GS': { Renderer: -1, upscale_multiplier: scale(), VsyncEnable: 'true' },
    InputSources: { SDL: 'true', SDLControllerEnhancedMode: 'true' },
    Pad1: {
      Type: 'DualShock2',
      Up: pad('DPadUp'), Down: pad('DPadDown'), Left: pad('DPadLeft'), Right: pad('DPadRight'),
      Cross: pad('FaceSouth'), Circle: pad('FaceEast'), Square: pad('FaceWest'), Triangle: pad('FaceNorth'),
      L1: pad('LeftShoulder'), R1: pad('RightShoulder'), L2: pad('+LeftTrigger'), R2: pad('+RightTrigger'),
      L3: pad('LeftStick'), R3: pad('RightStick'), Select: pad('Back'), Start: pad('Start'),
      LUp: pad('-LeftY'), LDown: pad('+LeftY'), LLeft: pad('-LeftX'), LRight: pad('+LeftX'),
      RUp: pad('-RightY'), RDown: pad('+RightY'), RLeft: pad('-RightX'), RRight: pad('+RightX'),
      SmallMotor: pad('SmallMotor'), LargeMotor: pad('LargeMotor'),
    },
  });
}

/* ---------------------------------------------------------------- RPCS3 */

const RPCS3_DIR = path.join(SUPPORT, 'rpcs3');

/** Version du firmware PS3 installé dans RPCS3 (« 4.92 »), ou null. */
export function ps3Firmware() {
  try {
    const t = fs.readFileSync(path.join(RPCS3_DIR, 'dev_flash/vsh/etc/version.txt'), 'utf8');
    const v = parseFloat((t.match(/release:([\d.]+)/) || [])[1]);
    return v ? v.toFixed(2) : 'installé';
  } catch { return null; }
}
/** Fichier du firmware PS3 (PS3UPDAT.PUP) déposé dans le dossier BIOS. */
export function findPs3Pup() {
  try { return fs.readdirSync(biosDir(state.settings.gamesDir)).find((f) => /\.pup$/i.test(f)) || null; } catch { return null; }
}

/** Modifie des clés d'un fichier YAML de RPCS3 (deux niveaux : « Section: » puis « clé: valeur »). */
function setYaml(file, sections) {
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/); } catch {}
  for (const [sec, kv] of Object.entries(sections)) {
    let start = lines.findIndex((l) => l === `${sec}:`);
    if (start < 0) { lines = lines.filter((l, i) => l || i < lines.length - 1); lines.push(`${sec}:`); start = lines.length - 1; }
    let end = lines.findIndex((l, i) => i > start && /^\S/.test(l));
    if (end < 0) end = lines.length;
    for (const [k, v] of Object.entries(kv)) {
      const i = lines.findIndex((l, j) => j > start && j < end && l.startsWith(`  ${k}:`));
      const line = `  ${k}: ${v}`;
      if (i >= 0) lines[i] = line; else { lines.splice(start + 1, 0, line); end++; }
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n').replace(/\n*$/, '\n'));
}

export function prepareRpcs3() {
  setYaml(path.join(RPCS3_DIR, 'config.yml'), {
    Video: { Renderer: 'Vulkan', 'Resolution Scale': state.settings.quality === 'beaute' ? 150 : 100 },
    System: { Language: 'French', 'Enter button assignment': 'Enter with cross' },
    Miscellaneous: {
      'Automatically start games after boot': 'true', 'Exit RPCS3 when process finishes': 'true',
      'Start games in fullscreen mode': 'true', 'Prevent display sleep while running games': 'true',
    },
  });
  setIni(path.join(RPCS3_DIR, 'GuiConfigs/CurrentSettings.ini'), {
    Meta: { confirmationBoxExitGame: 'false' },
    main_window: { infoBoxEnabledWelcome: 'false' },
  });
  // manette PS5 via SDL (le pilote « DualSense » de RPCS3 voit la manette sur Mac mais ne lit pas ses touches).
  // On n'écrase pas un réglage fait à la main dans RPCS3.
  const pad = path.join(RPCS3_DIR, 'input_configs/global/Default.yml');
  let cur = ''; try { cur = fs.readFileSync(pad, 'utf8'); } catch {}
  if (!/Player 1 Input:\s*\n\s*Handler: SDL/.test(cur) || /Device: ""/.test(cur)) {
    const map = {
      'Left Stick Left': 'LS X-', 'Left Stick Down': 'LS Y-', 'Left Stick Right': 'LS X+', 'Left Stick Up': 'LS Y+',
      'Right Stick Left': 'RS X-', 'Right Stick Down': 'RS Y-', 'Right Stick Right': 'RS X+', 'Right Stick Up': 'RS Y+',
      Start: 'Start', Select: 'Back', 'PS Button': '""', // le bouton PS sert à revenir à Ludo
      Square: 'West', Cross: 'South', Circle: 'East', Triangle: 'North',
      Left: 'Left', Down: 'Down', Right: 'Right', Up: 'Up',
      R1: 'RB', R2: 'RT', R3: 'RS', L1: 'LB', L2: 'LT', L3: 'LS',
    };
    fs.mkdirSync(path.dirname(pad), { recursive: true });
    fs.writeFileSync(pad, ['Player 1 Input:', '  Handler: SDL', '  Device: DualSense Wireless Controller 1', '  Config:',
      ...Object.entries(map).map(([k, v]) => `    ${k}: ${v}`), ''].join('\n'));
  }
}

let fwInstall = null;
/** Installe le firmware PS3 déposé dans le dossier BIOS (RPCS3 affiche sa barre de progression). */
function installPs3Firmware(pup) {
  if (fwInstall && fwInstall.exitCode === null) return;
  const e = EMULATORS.rpcs3;
  fwInstall = spawn(path.join(e.app, e.bin), ['--installfw', pup], { stdio: 'ignore' });
}

/* ------------------------------------------------------------ RetroArch */

const RA_CFG = path.join(DATA_DIR, 'retroarch-ludo.cfg');
const RA_PORT = 55355;
function prepareRetroArch(c) {
  const resume = state.settings.resume ? 'true' : 'false';
  fs.writeFileSync(RA_CFG, [
    'video_fullscreen = "true"',
    'video_windowed_fullscreen = "true"',
    'video_vsync = "true"',
    'video_smooth = "false"',
    'pause_nonactive = "false"',
    'quit_press_twice = "false"',
    'confirm_quit = "false"',
    'input_autodetect_enable = "true"',
    'user_language = "2"', // français : menus de RetroArch, et langue de la DS et de la PSP quand le jeu la propose
    'input_menu_toggle_gamepad_combo = "2"', // L3 + R3 : menu RetroArch
    `savestate_auto_save = "${resume}"`, // reprend là où tu t'étais arrêté
    `savestate_auto_load = "${resume}"`,
    'network_cmd_enable = "true"',
    `network_cmd_port = "${RA_PORT}"`,
    'menu_show_load_content_animation = "false"',
    'notification_show_autoconfig = "false"',
    '',
  ].join('\n'));
  // qualité de la PSP et de la DS
  const q = scale();
  setIniRa(path.join(RA_DIR, 'config/retroarch-core-options.cfg'), {
    'ppsspp_language': 'French', // la DS suit la langue de RetroArch (réglage par défaut du module)
    'ppsspp_internal_resolution': ['480x272', '960x544', '1440x816', '1920x1088'][q - 1] || '1440x816',
    'melonds_render_mode': 'opengl', 'melonds_opengl_resolution': `${q}x native (${256 * q}x${192 * q})`,
  });
}
/** Options de cœur RetroArch : `clé = "valeur"`. */
function setIniRa(file, kv) {
  let lines = [];
  try { lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); } catch {}
  for (const [k, v] of Object.entries(kv)) {
    const i = lines.findIndex((l) => l.split('=')[0].trim() === k);
    const line = `${k} = "${v}"`;
    if (i >= 0) lines[i] = line; else lines.push(line);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.join('\n') + '\n');
}

/* ------------------------------------------------------------ état */

export function status() {
  const emus = Object.fromEntries(Object.entries(EMULATORS).map(([k, e]) => [k, { ...e, installed: fs.existsSync(path.join(e.app, e.bin)) }]));
  const cores = {};
  for (const c of Object.values(byId)) if (c.core) cores[c.id] = fs.existsSync(coreFile(c.core));
  return { emulators: emus, cores, bios: { ps2: findPs2Bios() } };
}

/** Ce qui empêche un jeu de démarrer, en clair ; null si tout est prêt. */
export function blocker(game) {
  const c = byId[game.console];
  const e = EMULATORS[c.emu];
  if (!fs.existsSync(path.join(e.app, e.bin))) return `${e.name} n'est pas installé.`;
  if (c.core && !fs.existsSync(coreFile(c.core))) return `Le module ${c.name} de RetroArch est absent.`;
  if (c.bios === 'ps3' && !ps3Firmware()) {
    const pup = findPs3Pup();
    if (!pup) return 'Il faut le firmware PS3 : télécharge PS3UPDAT.PUP sur le site de PlayStation (gratuit) et mets-le dans le dossier BIOS de tes jeux.';
    installPs3Firmware(path.join(biosDir(state.settings.gamesDir), pup));
    return 'Installation du firmware PS3 en cours dans RPCS3 (1 à 2 minutes). Quand c\'est terminé, ferme RPCS3 et relance le jeu.';
  }
  if (c.bios === 'ps2' && !findPs2Bios()) return 'Il faut le BIOS de ta PS2 : copie son fichier (.bin d\'environ 4 Mo) dans le dossier BIOS de tes jeux.';
  return null;
}

/* ------------------------------------------------------------ lancement */

let running = null; // { game, proc, emu, start }
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => { for (const fn of listeners) try { fn(current()); } catch {} };
export const current = () => (running ? { id: running.game.id, title: running.game.title, console: running.game.console, start: running.start, pid: running.proc.pid } : null);

export function launch(game) {
  if (running) throw Object.assign(new Error(`« ${running.game.title} » est déjà en cours.`), { status: 409 });
  const why = blocker(game);
  if (why) throw Object.assign(new Error(why), { status: 412 });
  const c = byId[game.console];
  const e = EMULATORS[c.emu];
  let args;
  if (c.emu === 'dolphin') { prepareDolphin(); args = ['-b', '-e', game.file]; }
  else if (c.emu === 'pcsx2') { preparePcsx2(); args = ['-fullscreen', '-nogui', '-batch', '--', game.file]; }
  else if (c.emu === 'rpcs3') { prepareRpcs3(); args = ['--no-gui', '--fullscreen', game.boot || game.file]; }
  else { prepareRetroArch(c); args = ['-f', '-L', coreFile(c.core), '--appendconfig', RA_CFG, game.file]; }

  const proc = spawn(path.join(e.app, e.bin), args, { cwd: path.dirname(game.file), stdio: ['ignore', 'ignore', 'pipe'], detached: false });
  let errTail = '';
  proc.stderr.on('data', (d) => { errTail = (errTail + d).slice(-2000); });
  const start = Date.now();
  running = { game, proc, emu: c.emu, start };
  const gs = gameState(game.id); gs.lastPlayed = start; gs.plays++; save();
  proc.on('exit', (code) => {
    const secs = Math.round((Date.now() - start) / 1000);
    if (c.emu === 'dolphin') try { wiiFrench(); } catch {} // la mémoire Wii est créée au 1er jeu : on la passe en français tout de suite
    gs.playtime += secs;
    if (secs >= 20) { state.sessions.push({ id: game.id, c: game.console, start, secs }); if (state.sessions.length > 3000) state.sessions.splice(0, 500); }
    save();
    if (code && secs < 5) console.warn(`[ludo] ${e.name} s'est arrêté (code ${code}) :`, errTail.slice(-400));
    running = null; emit();
  });
  proc.on('error', (err) => { console.warn('[ludo] lancement impossible', err.message); running = null; emit(); });
  emit();
  return current();
}

/** Quitte le jeu en cours proprement (sauvegarde auto de RetroArch comprise), puis de force si besoin. */
export function stop() {
  if (!running) return false;
  const { proc, emu } = running;
  if (emu === 'retroarch') {
    const s = dgram.createSocket('udp4');
    s.send('QUIT', RA_PORT, '127.0.0.1', () => s.close());
    setTimeout(() => { if (proc.exitCode === null) proc.kill('SIGTERM'); }, 4000);
  } else proc.kill('SIGTERM');
  setTimeout(() => { if (proc.exitCode === null) proc.kill('SIGKILL'); }, 9000);
  return true;
}
