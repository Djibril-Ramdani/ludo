# ◆ Ludo

**Ta console de salon sur Mac.** Une seule appli pour lancer tes jeux GameCube, Wii, PS2, PSP, DS et Game Boy, avec leurs jaquettes et ta manette. Tu suis aussi ton temps de jeu et tu gagnes des trophées.

> Ludo ne contient et ne télécharge **aucun jeu ni BIOS**. Tu utilises les copies de tes propres disques et cartouches.

**Sommaire :** [Installation](#1-installation) · [Manette](#2-la-manette) · [Jeux](#3-mettre-tes-jeux) · [BIOS PS2](#4-le-bios-ps2) · [Français](#5-tout-en-français) · [Qualité](#6-qualité-de-limage) · [Console par console](#7-console-par-console) · [Problèmes](#8-en-cas-de-souci)

---

## 1. Installation

Ouvre le **Terminal** (⌘ + Espace, tape « Terminal », Entrée), colle cette ligne, puis appuie sur Entrée :

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Djibril-Ramdani/ludo/main/install.sh)"
```

La commande installe :
- **Homebrew**, si tu ne l'as pas. Ton mot de passe de Mac est demandé une fois, et **rien ne s'affiche quand tu le tapes** : c'est normal, tape-le puis Entrée.
- **Node.js**, le moteur de Ludo.
- **Dolphin** (GameCube, Wii), **PCSX2** (PS2) et **RetroArch** (PSP, DS, Game Boy), avec ses modules ;
- **Ludo**, dans tes Applications. L'appli s'ouvre à la fin.

⏱ Compte 5 à 10 minutes. Pour **mettre Ludo à jour**, relance la même commande.

**Il faut :** un Mac avec puce Apple (M1 ou plus récent), macOS 13 ou plus récent, et environ 2 Go libres (plus la place de tes jeux).

### ✅ Check-list du premier lancement

- [ ] La manette est connectée en Bluetooth ([section 2](#2-la-manette)).
- [ ] Les jeux sont dans `Jeux/<console>` ([section 3](#3-mettre-tes-jeux)).
- [ ] Le BIOS PS2 est dans `Jeux/BIOS` si tu joues à la PS2 ([section 4](#4-le-bios-ps2)).
- [ ] La PS2 est réglée en français, une seule fois ([section 5](#5-tout-en-français)).

Tout le reste (plein écran, boutons, langue des autres consoles, sauvegardes) est réglé automatiquement par Ludo.

---

## 2. La manette

### Connecter la manette (une seule fois)

**DualSense (PS5) :**
1. Manette éteinte, maintiens **PS + Create** (le petit bouton à gauche du pavé tactile) jusqu'à ce que la lumière clignote vite.
2. Sur le Mac : **Réglages Système → Bluetooth**, puis **Se connecter** à côté de « DualSense Wireless Controller ».

**Manette Xbox (Series ou One récente) :**
1. Allume-la avec le bouton **Xbox**, puis maintiens le petit **bouton d'appairage** (sur la tranche, près du câble) jusqu'à ce que le logo clignote vite.
2. Sur le Mac : **Réglages Système → Bluetooth**, puis **Se connecter** à côté de « Xbox Wireless Controller ».

Ensuite, il suffit d'appuyer sur **PS** ou **Xbox** pour la rallumer. En USB, elle marche directement.

> 💡 Ne garde **qu'une seule manette** connectée : les émulateurs prennent la première qu'ils trouvent.
> Allume-la **avant de lancer un jeu** : Ludo règle les émulateurs pour la manette détectée à ce moment-là.

Les Réglages de Ludo indiquent si ta manette est bien détectée.

### Dans Ludo

| Bouton | Action |
| --- | --- |
| ✕ / A | Ouvrir, jouer |
| ○ / B | Retour |
| △ / Y | Ajouter aux favoris |
| □ / X | Profil et trophées |
| L1 / R1 | Changer de console |
| Options / Menu | Réglages |
| **PS / Xbox** | **Quitter le jeu et revenir à Ludo** (la partie se ferme) |

Tout marche aussi au clavier (flèches, Entrée, Échap) et à la souris.

> ⚠️ Sauvegarde **dans le jeu** avant d'appuyer sur PS/Xbox pour la GameCube, la Wii et la PS2 : ça ferme le jeu comme si tu éteignais la console.

Les boutons de chaque console sont détaillés dans la [section 7](#7-console-par-console).

---

## 3. Mettre tes jeux

Au premier lancement, Ludo crée le dossier **`Jeux`** dans ton dossier perso (Finder → Aller → Départ) :

```
Jeux/
├── GameCube/
├── Wii/
├── PS2/
├── PSP/
├── DS/
├── Game Boy/
├── BIOS/        ← le BIOS PS2
└── Musiques/    ← facultatif : ta musique de fond par jeu
```

Glisse un jeu dans le dossier de sa console : il apparaît dans Ludo en quelques secondes, avec sa jaquette. Les sous-dossiers sont acceptés (par exemple `PS2/RPG/Final Fantasy X.iso`).

### 📦 Quel fichier pour quelle console ?

| Console | ✅ Fichiers acceptés | 🗜️ Dézipper ? | ⚠️ À savoir |
| --- | --- | --- | --- |
| **GameCube** | `.rvz` ⭐ `.iso` `.gcm` `.ciso` `.gcz` `.wia` | **Oui**, toujours | Un jeu sur 2 disques = 2 fichiers, chacun apparaît dans Ludo. |
| **Wii** | `.rvz` ⭐ `.wbfs` `.iso` `.wia` `.gcz` `.ciso` · `.wad` (WiiWare) | **Oui**, toujours | Un `.wbfs` coupé en plusieurs morceaux (`.wbf1`, `.wbf2`…) : garde tous les morceaux ensemble dans le même dossier. |
| **PS2** | `.iso` ⭐ `.chd` `.cso` `.zso` `.gz` · `.bin` + `.cue` | **Oui**, toujours | Pour un `.bin` + `.cue`, garde **les deux** fichiers côte à côte : Ludo affiche le `.cue`. |
| **PSP** | `.iso` ⭐ `.cso` `.chd` · `.pbp` (jeux PSN) | **Oui**, toujours | Un `.pbp` est souvent dans un dossier `EBOOT` : mets tout le dossier dans `PSP/`. |
| **DS** | `.nds` ⭐ · `.zip` | **Pas besoin** | Le `.zip` doit contenir **un seul** `.nds`. Un `.7z` ou `.rar` doit être extrait. |
| **Game Boy / Color** | `.gb` `.gbc` ⭐ · `.zip` | **Pas besoin** | Pareil : un seul jeu par `.zip`. Les jeux **Game Boy Advance** (`.gba`) ne sont pas pris en charge. |

⭐ = le format conseillé.

### 🗜️ Les archives (.zip, .7z, .rar)

Les jeux téléchargés arrivent souvent compressés. Seules la **DS** et la **Game Boy** lisent un `.zip` directement. Pour tout le reste, il faut **extraire** l'archive et ne garder que le fichier du jeu :

- **`.zip`** : double-clic, macOS l'extrait tout seul.
- **`.7z` et `.rar`** : macOS ne sait pas les ouvrir. Installe **The Unarchiver** (gratuit, sur l'App Store, ou dans le Terminal : `brew install --cask the-unarchiver`), puis double-clic sur l'archive.
- **Archive en plusieurs parties** (`.part1.rar`, `.part2.rar`… ou `.7z.001`, `.7z.002`…) : mets toutes les parties dans le même dossier et ouvre **uniquement la première**.

Une fois extrait, supprime l'archive pour gagner de la place.

### ❌ Les fichiers à ignorer

Ces fichiers accompagnent parfois un jeu mais ne servent à rien dans Ludo : `.txt`, `.nfo`, `.sfv`, `.md5`, `.url`, `.jpg`. Tu peux les supprimer. Ludo les ignore de toute façon.

### Bon à savoir

- **Noms de fichiers :** Ludo cherche la jaquette d'après le nom du fichier. `Mario Kart Double Dash (Europe).rvz` marche mieux que `mkdd_final2.rvz`. Pour la GameCube et la Wii, la jaquette est trouvée d'après le disque lui-même, quel que soit le nom.
- **Gagner de la place :**
  - GameCube et Wii : convertis tes `.iso` en `.rvz` dans Dolphin (clic droit sur le jeu → Convertir le fichier → RVZ). Ça divise leur taille par 2 ou 3, sans perte.
  - PS2 et PSP : les `.chd` et `.cso` sont des `.iso` compressés, déjà prêts à l'emploi.
- **Un jeu n'apparaît pas :** vérifie son extension dans le tableau, puis Réglages de Ludo → **Actualiser**.

---

## 4. Le BIOS PS2

La PS2 est la seule console qui a besoin d'un BIOS : c'est le logiciel interne de la console. Ni Ludo ni ce dépôt ne le fournissent. Il doit venir de **ta propre PS2**.

1. **Récupère-le sur ta PS2** avec l'outil gratuit et officiel de PCSX2, *BIOS Dumper* (voir [pcsx2.net](https://pcsx2.net)). Tu obtiens un fichier `.bin` d'environ **4 Mo**.
2. **Copie ce fichier** dans `Jeux/BIOS`. Le nom n'a pas d'importance.
3. **Vérifie** dans Ludo → Réglages → BIOS : la ligne PS2 doit être verte.

**Quelle version ?** Un BIOS **européen** (SCPH-xxxx**4** ou **x**, par exemple SCPH-70004) va avec tes jeux PAL et propose le français.

> Les autres consoles (GameCube, Wii, PSP, DS, Game Boy) n'ont besoin d'**aucun BIOS**.

---

## 5. Tout en français

| Console | Ce qu'il faut faire |
| --- | --- |
| **Wii** | ✅ Rien : Ludo règle la console en français. La toute première partie Wii peut encore être en anglais, ensuite c'est en français. |
| **GameCube** | ✅ Rien : la console est réglée en français. |
| **PSP** | ✅ Rien : le français est choisi pour les jeux. |
| **DS** | ✅ Rien : la console suit la langue de RetroArch, réglée en français par Ludo. |
| **PS2** | ⚙️ **Une seule fois**, dans le BIOS (étapes ci-dessous). |
| **Game Boy** | La langue est celle de ta cartouche. |

**Régler la PS2 en français (une fois) :**
1. Ouvre **PCSX2** depuis tes Applications, ou depuis Ludo → Réglages → Émulateurs → Réglages avancés.
2. Menu **Système → Démarrer le BIOS** (*System → Start BIOS*).
3. Dans le menu de la PS2, va sur **System Configuration** avec ✕, puis **Language → Français**.
4. Ferme PCSX2. Le réglage est gardé pour toujours.

> ⚠️ Un jeu ne s'affiche en français que **si ta version du jeu contient le français**. Les jeux européens (PAL) le proposent presque toujours, les versions US ou japonaises non.

Ludo met aussi les menus de RetroArch en français. L'interface de PCSX2 se change dans PCSX2 → Réglages → Interface → Langue.

---

## 6. Qualité de l'image

Dans Ludo → **Réglages → Qualité de l'image** :

| Réglage | Résolution | Pour qui |
| --- | --- | --- |
| **Fluide** | ×2 | MacBook Air M1 ou M2, jeux PS2 gourmands |
| **Équilibré** *(par défaut)* | ×3, environ 1080p | La plupart des Mac récents |
| **Très beau** | ×4 | Puces Pro ou Max, ou jeux légers |

Le réglage vaut pour toutes les consoles. S'il y a des saccades, descends d'un cran.

---

## 7. Console par console

### 🟣 GameCube — Dolphin

| Manette GameCube | DualSense | Xbox |
| --- | --- | --- |
| A | ✕ | A |
| B | □ | X |
| X | ○ | B |
| Y | △ | Y |
| Z | R1 | RB |
| L / R | L2 / R2 | LT / RT |
| Stick C | Stick droit | Stick droit |
| Start | Options | Menu |

- **Sauvegardes :** sur la carte mémoire virtuelle, créée automatiquement. Sauvegarde dans le jeu comme sur la vraie console.
- **Vibrations :** activées.

### 🔵 Wii — Dolphin

Ta manette imite une **Wiimote avec Nunchuk** :

| Wiimote / Nunchuk | DualSense | Xbox |
| --- | --- | --- |
| A | ✕ | A |
| B (gâchette) | R2 | RT |
| 1 / 2 | □ / △ | X / Y |
| − / + | Create / Options | Vue / Menu |
| Home | R3 (clic du stick droit) | R3 |
| **Pointeur** (viser l'écran) | **Stick droit** | Stick droit |
| Secouer la Wiimote | R1 | RB |
| Nunchuk C / Z | L1 / L2 | LB / LT |
| Stick du Nunchuk | Stick gauche | Stick gauche |

- **Jeux à détection de mouvement** (bowling de Wii Sports par exemple) : ils sont difficiles sans vraie Wiimote. Les jeux à pointeur et à Nunchuk marchent très bien.
- **Vraie Wiimote :** Dolphin → Manettes → Wiimote 1 → « Wiimote réelle ». Il faut alors l'appairer en Bluetooth (boutons 1 + 2).

### 🔷 PS2 — PCSX2

- La disposition est celle de la vraie manette PS2, et une manette Xbox suit les mêmes positions.
- **BIOS obligatoire :** [section 4](#4-le-bios-ps2).
- **Langue :** [section 5](#5-tout-en-français).
- **Sauvegardes :** sur la carte mémoire virtuelle (8 Mo), comme sur la vraie console.
- **Un jeu rame ?** Passe sur **Fluide** ([section 6](#6-qualité-de-limage)).

### ⚪ PSP — RetroArch (PPSSPP)

- Disposition de la vraie PSP.
- **Menu pendant la partie :** **L3 + R3** (appuie sur les deux sticks en même temps) : sauvegarde rapide, chargement, options.
- **Reprise automatique :** quand tu quittes avec PS/Xbox, la partie est mémorisée et reprend au même endroit au prochain lancement.

### ⚪ Nintendo DS — RetroArch (melonDS)

- **Écran tactile :** utilise la **souris ou le trackpad** sur l'écran du bas.
- Menu **L3 + R3**, et reprise automatique comme la PSP.
- Les sauvegardes faites dans le jeu sont aussi gardées, comme sur une vraie cartouche.

### 🟢 Game Boy / Game Boy Color — RetroArch (mGBA)

- A = ✕ (A sur Xbox), B = ○ (B sur Xbox), Start = Options, Select = Create.
- Menu **L3 + R3**, et reprise automatique.

> La reprise automatique (PSP, DS, Game Boy) se désactive dans Ludo → Réglages → **Reprendre là où je me suis arrêté**.

---

## 8. En cas de souci

| Problème | Solution |
| --- | --- |
| « Ludo ne peut pas être ouvert » | Clic droit sur Ludo → **Ouvrir**, ou Réglages Système → Confidentialité et sécurité → **Ouvrir quand même**. |
| « Node.js est introuvable » | Dans le Terminal : `brew install node` |
| La manette ne marche pas dans le jeu | Quitte le jeu, vérifie dans Ludo → Réglages que la manette est détectée (une seule connectée), puis relance le jeu. |
| Un jeu n'apparaît pas | Vérifie qu'il est dans le bon dossier, avec un format du [tableau des fichiers](#-quel-fichier-pour-quelle-console-), puis Réglages → **Actualiser**. |
| Le jeu est encore en `.zip`, `.7z` ou `.rar` | Extrais-le ([les archives](#️-les-archives-zip-7z-rar)). Seules la DS et la Game Boy lisent le `.zip`. |
| Pas de jaquette | Renomme le fichier avec le titre exact du jeu. |
| La PS2 refuse de lancer un jeu | Il manque le BIOS dans `Jeux/BIOS` ([section 4](#4-le-bios-ps2)). |
| Le jeu est en anglais | PS2 : règle le BIOS ([section 5](#5-tout-en-français)). Autres consoles : ta version du jeu ne contient sûrement pas le français. |
| Saccades | Réglages → Qualité → **Fluide**. |
| Écran noir ou jeu figé | Appuie sur PS/Xbox pour revenir à Ludo, puis relance le jeu. |

**Réglages avancés :** Ludo → Réglages → Émulateurs → **Réglages avancés** ouvre l'émulateur. Attention : Ludo remet ses propres réglages (plein écran, manette, qualité) à chaque lancement.

### Les petits plus

- 🏆 **Trophées** : bronze, argent, or et platine, gagnés en jouant. Il y a aussi des trophées secrets.
- 📊 **Profil** : temps de jeu, activité sur 14 jours, jeux les plus joués.
- 🎲 **« Je ne sais pas à quoi jouer »** : Ludo tire un de tes jeux au sort.
- 🎵 **Musique de fond** (désactivable) : un MP3 nommé comme le jeu dans `Jeux/Musiques`.

### Désinstaller

Mets **Ludo** à la corbeille. Tes jeux restent dans `Jeux`. Les émulateurs se retirent avec :

```bash
brew uninstall --cask dolphin pcsx2 retroarch-metal
```
