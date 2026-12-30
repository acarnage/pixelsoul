# PIXELSOUL (Prototype v0)

Un fantasy RPG **auto-battler asynchrone en pixel-art** joué par **saisons de 30 jours**, centré sur l'unicité procédurale et l'adaptation :

- **Arme-Pixel & ADN procédural (`src/engine/weaponGen.ts`)** : Silhouette générée (Dague, Orbe, Épée, Faux, Bâton, Grand Marteau) initialement grisée avec budget équitable garanti (`2 Nœuds Maîtres 2×2` + `5 Pixels Brillants` + `2 Failles` + `Pixels Mats` à densité compensée). Révélation progressive en **brouillard de guerre** + **Hauts Faits** (Acte 1) puis **Mutations 100 % aléatoires** (Acte 2).
- **Moteur Auto-Battler ATB 1v1 & 3v3 (`src/engine/combat.ts`)** : Jauge de vitesse ATB, déclencheurs 100 % automatiques, placement `Avant / Milieu / Arrière`, choix du `Focus`, **Couverture de Ligne** modulable par Interception/Percée, Ultimes et Mort Subite.
- **Carte du Monde en Pixels & Tick 21h (`src/engine/worldMap.ts`)** : Grille adaptative (`10×10`, `12×12`, `16×16`), conquête par adjacence, **Signaux de Guerre** en brouillard de guerre, marqueurs d'officiers, pactes de non-agression, **Mini-Tournois multi-guildes** au Tick de 21h, score mixte (points quotidiens + bonus de clôture Jour 30) et **Panthéon des Armes**.
- **Rendu VFX Pixel Art (`src/render/fxBridge.ts`)** : Intègre [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx) (licence MIT) avec double buffer `color` + `light` et recoloration dynamique selon l'ADN de chaque arme.

## Démarrage local

```bash
bun install
bun run build
npm start
```

## Documentation de conception
- [Partie 1 — Cœur du Système (Arme-Pixels, ADN & Auto-Battler)](docs/CORE_SYSTEM.md)
- [Partie 2 — Carte du Monde en Pixels & Guerre de Guildes](docs/WORLD_MAP.md)
