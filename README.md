# ◆ Ludo

**Ta console de salon sur Mac.** Une seule appli pour lancer tes jeux GameCube, Wii, PS2, PSP, DS et Game Boy, avec leurs jaquettes et ta manette. Tu suis aussi ton temps de jeu et tu gagnes des trophées.

> Ludo ne contient et ne télécharge **aucun jeu ni BIOS**. Tu utilises les copies de tes propres disques et cartouches.

---

## Installation (une seule commande)

Ouvre le **Terminal** (⌘ + Espace, tape « Terminal »), colle cette ligne, puis appuie sur Entrée :

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Djibril-Ramdani/ludo/main/install.sh)"
```

La commande installe :
- **Homebrew**, si tu ne l'as pas. Ton mot de passe de Mac sera demandé une fois, et rien ne s'affiche quand tu le tapes : c'est normal.
- **Node.js**, le moteur de Ludo.
- les émulateurs **Dolphin** (GameCube, Wii), **PCSX2** (PS2) et **RetroArch** (PSP, DS, Game Boy), avec ses modules ;
- **Ludo**, dans tes Applications. L'appli s'ouvre à la fin.

Compte 5 à 10 minutes selon ta connexion. Pour **mettre Ludo à jour**, relance la même commande.

**Il faut :** un Mac avec puce Apple (M1 ou plus récent), macOS 13 ou plus récent, et environ 2 Go libres pour les émulateurs.

---

## Où mettre tes jeux

Au premier lancement, Ludo crée le dossier **`Jeux`** dans ton dossier perso, avec un sous-dossier par console :

```
Jeux/
├── GameCube/
├── Wii/
├── PS2/
├── PSP/
├── DS/
├── Game Boy/
├── BIOS/        ← le BIOS PS2 va ici
└── Musiques/    ← facultatif : ta musique de fond par jeu
```

Dépose un jeu dans le bon dossier : il apparaît tout seul dans Ludo, avec sa jaquette, en quelques secondes. Le bouton **Actualiser** des Réglages force une nouvelle recherche.

---

## Configuration console par console

### 🟣 GameCube — Dolphin
- **Formats :** `.iso`, `.rvz` (le plus léger), `.gcm`, `.ciso`, `.gcz`, `.wia`
- **BIOS :** aucun.
- **Sauvegardes :** comme sur la vraie console, avec une carte mémoire virtuelle créée automatiquement.
- **Astuce :** convertis tes `.iso` en `.rvz` (Dolphin → clic droit sur le jeu → Convertir) pour diviser leur taille par 2 ou 3.

### 🔵 Wii — Dolphin
- **Formats :** `.iso`, `.wbfs`, `.rvz`, `.wad` (jeux téléchargeables)
- **BIOS :** aucun.
- **Langue :** Ludo règle la Wii en français automatiquement.
- **Wiimote :** la manette est réglée pour se comporter comme une Wiimote avec Nunchuk. Pour un autre réglage, ouvre Dolphin → Manettes.

### 🔷 PS2 — PCSX2
- **Formats :** `.iso`, `.chd`, `.cso`
- **BIOS obligatoire :** copie le BIOS de **ta** PS2 (un fichier `.bin` d'environ 4 Mo) dans `Jeux/BIOS`. Ludo le détecte tout seul, et les Réglages de Ludo indiquent s'il est trouvé.
- **Sauvegardes :** sur la carte mémoire virtuelle, comme sur la vraie console.
- **Fluidité :** si un jeu rame, choisis **Fluide** dans Réglages → Qualité de l'image.

### ⚪ PSP — RetroArch (PPSSPP)
- **Formats :** `.iso`, `.cso`, `.pbp`, `.chd`
- **BIOS :** aucun.
- **Menu pendant la partie :** **L3 + R3** (appuie sur les deux joysticks) pour les sauvegardes rapides et les options.

### ⚪ Nintendo DS — RetroArch (melonDS)
- **Formats :** `.nds` (ou `.zip`)
- **BIOS :** aucun.
- **Écran tactile :** utilise la souris ou le trackpad sur l'écran du bas.
- **Menu :** **L3 + R3**.

### 🟢 Game Boy / Game Boy Color — RetroArch (mGBA)
- **Formats :** `.gb`, `.gbc` (ou `.zip`)
- **BIOS :** aucun.
- **Menu :** **L3 + R3**.

> Pour la PSP, la DS et la Game Boy, **Reprendre là où je me suis arrêté** est activé par défaut : la partie est sauvegardée quand tu quittes. Tu peux le désactiver dans les Réglages.

---

## Manette

Une **DualSense (PS5)** ou une **manette Xbox** fonctionne en Bluetooth ou en USB, sans réglage.

| Bouton | Action |
| --- | --- |
| ✕ / A | Ouvrir, jouer |
| ○ / B | Retour |
| △ / Y | Ajouter aux favoris |
| □ / X | Profil et trophées |
| L1 / R1 | Changer de console |
| Options / Menu | Réglages |
| **Bouton PS / Xbox** | Quitter le jeu et revenir à Ludo |

Tout marche aussi au clavier (flèches, Entrée, Échap) et à la souris.

---

## Les petits plus

- 🏆 **Trophées** : bronze, argent, or et platine, gagnés en jouant (temps de jeu, séries de jours, parties de nuit…). Il y a aussi des trophées secrets.
- 📊 **Profil** : temps de jeu, activité sur 14 jours, temps par console, jeux les plus joués.
- 🎲 **« Je ne sais pas à quoi jouer »** : Ludo tire un de tes jeux au sort.
- 🎵 **Musique de fond** (désactivable) : un petit thème par jeu, ou ta propre musique. Mets un MP3 nommé comme le jeu dans `Jeux/Musiques`, par exemple `Zelda Wind Waker.mp3`.

---

## En cas de souci

| Problème | Solution |
| --- | --- |
| « Ludo ne peut pas être ouvert » | Clic droit sur Ludo → **Ouvrir**, ou Réglages Système → Confidentialité et sécurité → **Ouvrir quand même**. |
| « Node.js est introuvable » | Dans le Terminal : `brew install node` |
| Un jeu n'apparaît pas | Vérifie qu'il est dans le bon dossier et que son format est dans la liste ci-dessus, puis Réglages → **Actualiser**. |
| Pas de jaquette | Ludo la cherche sur internet d'après le nom du fichier : renomme-le avec le titre exact du jeu. |
| La PS2 refuse de lancer un jeu | Il manque le BIOS dans `Jeux/BIOS`. |
| La manette ne répond pas dans un jeu | Rallume-la avant de lancer le jeu. Les réglages avancés sont dans Ludo → Réglages → Émulateurs. |

### Désinstaller

Mets **Ludo** à la corbeille depuis tes Applications. Tes jeux restent dans `Jeux`. Les émulateurs se retirent avec `brew uninstall --cask dolphin pcsx2 retroarch-metal`.
