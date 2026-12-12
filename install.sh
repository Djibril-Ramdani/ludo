#!/bin/bash
# Installation de Ludo en une commande :
#   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Djibril-Ramdani/ludo/main/install.sh)"
# Installe ce qu'il faut (Homebrew, Node.js, Dolphin, PCSX2, RetroArch et ses modules), puis Ludo.
# Aucun jeu ni BIOS n'est téléchargé : tu mets les tiens dans le dossier « Jeux ».
set -euo pipefail

REPO="Djibril-Ramdani/ludo"
B=$'\033[1m'; G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; N=$'\033[0m'
step() { printf "\n${B}▸ %s${N}\n" "$1"; }
ok() { printf "  ${G}✓${N} %s\n" "$1"; }
warn() { printf "  ${Y}!${N} %s\n" "$1"; }
die() { printf "\n${R}✗ %s${N}\n" "$1"; exit 1; }

printf "\n${B}◆ Installation de Ludo${N} — ta console de salon sur Mac\n"

[[ "$(uname)" == "Darwin" ]] || die "Ludo ne fonctionne que sur Mac."
[[ "$(uname -m)" == "arm64" ]] || die "Ludo demande un Mac avec puce Apple (M1, M2, M3, M4…). Ce Mac a un processeur Intel."
MACOS=$(sw_vers -productVersion | cut -d. -f1)
(( MACOS >= 13 )) || die "Il faut macOS 13 (Ventura) ou plus récent."

# ------------------------------------------------------------ Homebrew
step "Homebrew (l'installateur d'applis)"
if ! command -v brew >/dev/null 2>&1 && [[ ! -x /opt/homebrew/bin/brew ]]; then
  warn "Homebrew n'est pas installé : je l'installe (ton mot de passe de Mac va être demandé)."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)" </dev/tty
fi
eval "$(/opt/homebrew/bin/brew shellenv)"
ok "Homebrew est prêt"

# ------------------------------------------------------------ Node.js et émulateurs
step "Node.js (le moteur de Ludo)"
command -v node >/dev/null 2>&1 && ok "déjà installé ($(node -v))" || { brew install node; ok "installé"; }

step "Émulateurs"
cask() { # $1 = nom Homebrew, $2 = appli
  if [[ -d "/Applications/$2.app" ]]; then ok "$2 déjà installé"
  else brew install --cask "$1" && ok "$2 installé" || warn "$2 n'a pas pu s'installer (réessaie : brew install --cask $1)"; fi
}
cask dolphin Dolphin          # GameCube, Wii
cask pcsx2 PCSX2              # PS2
cask retroarch-metal RetroArch # PSP, DS, Game Boy

step "Modules RetroArch (PSP, DS, Game Boy)"
CORES="$HOME/Library/Application Support/RetroArch/cores"
mkdir -p "$CORES"
for core in ppsspp melondsds mgba; do
  if [[ -f "$CORES/${core}_libretro.dylib" ]]; then ok "$core déjà présent"; continue; fi
  tmp=$(mktemp -d)
  if curl -fsSL "https://buildbot.libretro.com/nightly/apple/osx/arm64/latest/${core}_libretro.dylib.zip" -o "$tmp/c.zip" \
     && unzip -oq "$tmp/c.zip" -d "$tmp" && mv "$tmp/${core}_libretro.dylib" "$CORES/"; then ok "$core installé"
  else warn "$core n'a pas pu être téléchargé (RetroArch → Mise à jour en ligne → Télécharger un cœur)"; fi
  rm -rf "$tmp"
done

# ------------------------------------------------------------ Ludo
step "Ludo"
tmp=$(mktemp -d)
curl -fsSL "https://github.com/$REPO/releases/latest/download/Ludo.zip" -o "$tmp/Ludo.zip" || die "Téléchargement de Ludo impossible. Vérifie ta connexion."
osascript -e 'tell application "Ludo" to quit' >/dev/null 2>&1 || true
sleep 1
rm -rf /Applications/Ludo.app
ditto -x -k "$tmp/Ludo.zip" /Applications/
rm -rf "$tmp"
ok "Ludo est dans tes Applications"

mkdir -p "$HOME/Jeux"
printf "\n${G}${B}✓ C'est prêt !${N}\n"
cat <<EOF

  1. Mets tes jeux dans le dossier ${B}Jeux${N} (dans ton dossier perso), chacun dans le dossier de sa console :
     GameCube, Wii, PS2, PSP, DS, Game Boy. Ludo crée ces dossiers au premier lancement.
  2. Pour la PS2, copie le BIOS de ta console (.bin) dans ${B}Jeux/BIOS${N}.
  3. Allume ta manette (DualSense ou Xbox) et lance Ludo.

  Guide complet : https://github.com/$REPO#readme

EOF
open -a /Applications/Ludo.app
