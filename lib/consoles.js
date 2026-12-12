// Consoles prises en charge : dossier, extensions, émulateur, cœur RetroArch et jaquettes libretro.
export const CONSOLES = [
  { id: 'gc', name: 'GameCube', short: 'GC', folder: 'GameCube', year: 2001, color: '#7b6cf6', emu: 'dolphin',
    ext: ['iso', 'gcm', 'rvz', 'ciso', 'gcz', 'wia'], thumbs: 'Nintendo_-_GameCube' },
  { id: 'wii', name: 'Wii', short: 'Wii', folder: 'Wii', year: 2006, color: '#4cc3ff', emu: 'dolphin',
    ext: ['iso', 'wbfs', 'rvz', 'gcz', 'ciso', 'wia', 'wad'], thumbs: 'Nintendo_-_Wii' },
  { id: 'ps2', name: 'PlayStation 2', short: 'PS2', folder: 'PS2', year: 2000, color: '#4f7dff', emu: 'pcsx2',
    ext: ['iso', 'chd', 'cso', 'zso', 'gz', 'cue'], thumbs: 'Sony_-_PlayStation_2', bios: 'ps2' },
  { id: 'psp', name: 'PSP', short: 'PSP', folder: 'PSP', year: 2004, color: '#9aa3b5', emu: 'retroarch', core: 'ppsspp',
    ext: ['iso', 'cso', 'pbp', 'chd'], thumbs: 'Sony_-_PlayStation_Portable' },
  { id: 'ds', name: 'Nintendo DS', short: 'DS', folder: 'DS', year: 2004, color: '#d6d9e0', emu: 'retroarch', core: 'melondsds',
    ext: ['nds', 'zip'], thumbs: 'Nintendo_-_Nintendo_DS' },
  { id: 'gb', name: 'Game Boy', short: 'GB', folder: 'Game Boy', year: 1989, color: '#9bbc0f', emu: 'retroarch', core: 'mgba',
    ext: ['gb', 'gbc', 'zip'], thumbs: 'Nintendo_-_Game_Boy', thumbsAlt: { gbc: 'Nintendo_-_Game_Boy_Color' } },
];

export const byId = Object.fromEntries(CONSOLES.map((c) => [c.id, c]));

/** Extensions propres à une seule console : un fichier posé n'importe où est reconnu. */
export const UNIQUE_EXT = { nds: 'ds', gb: 'gb', gbc: 'gb', wbfs: 'wii', wad: 'wii', gcm: 'gc', pbp: 'psp', cso: 'psp' };
