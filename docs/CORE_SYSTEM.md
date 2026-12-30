# Partie 1 — Le Cœur du Système : Arme-Pixels, ADN & Auto-Battler

> [!IMPORTANT]
> **Pitch central :** Un fantasy RPG auto-battler asynchrone en pixel-art, joué par **saisons de 30 jours**. Chaque joueur reçoit une **Arme-Pixel grisée unique** pour toute la saison : il révèle ses pixels jour après jour pour découvrir son ADN caché, adapte son équipement et sa tactique à sa vraie nature, et s'allie en escouades **3v3** pour conquérir une **carte du monde composée de pixels**.

---

## 1. Structure Saisonnière & Boucle Quotidienne

| Paramètre | Règle verrouillée |
| :--- | :--- |
| **Durée d'une saison** | ~30 jours, reset complet à la saison suivante (rejouabilité maximale + zéro prison de reroll). |
| **Unicité** | **1 personnage = 1 Arme-Pixel unique** pour toute la saison. Aucun changement d'arme, aucune classe pré-établie. |
| **Rythme de découverte** | ~1 à 2 pixels révélés par jour (niveaux + hauts faits) → arme totalement ou quasi-totalement éveillée sur le mois. |
| **Mémoire inter-saisons** | Les armes des saisons passées peuvent être conservées comme trophées visuels dans un **Panthéon / Musée**. |
| **Guerre de Guildes (Macro)** | Carte du monde en pixels ; **1 bataille quotidienne** d'attaque ou de défense par joueur sur un pixel cible, en escouades jusqu'à **3v3**. |

---

## 2. Anatomie de l'Arme-Pixel

Chaque arme est une silhouette géométrique procédurale (épée, dague, bâton, orbe, faux, marteau, grimoire, anneau...) composée de **20 à 50 pixels** initialement **grisés**.

### Invariant d'équité au départ (Égalité des chances + asymétrie organique assumée)
Quelle que soit la forme ou la taille de l'arme, le générateur attribue **exactement le même budget d'ADN** à chaque joueur au jour 1. En revanche, une **disparité naturelle** issue des combinaisons est pleinement assumée : certains builds seront un peu plus forts sur une saison donnée (sans être écrasants), créant des « légendes de saison » renouvelées chaque mois.

| Type de pixel | Aspect visuel (via `pixelfx`) | Quantité par arme | Rôle mécanique |
| :--- | :--- | :---: | :--- |
| **Pixel Dormant** | Gris mat | Tous au départ | Inactif tant qu'il n'est pas révélé. |
| **Pixel Mat (1×1)** | Couleur unie nette | Reste de l'arme (~15 à 35) | Donne des stats de base **+ nourrit** les pixels spéciaux adjacents. *(Plus l'arme a peu de pixels, plus chaque Pixel Mat est « dense » pour compenser la taille.)* |
| **Pixel Brillant (1×1)** | Scintille / pulse (buffer `light`) | **5** | Déclencheur automatique secondaire ou modificateur tactique. |
| **Nœud Maître (2×2)** | Gros noyau lumineux animé | **2** | Les 2 piliers signatures du gameplay (incluant des effets **Ultimes** spectaculaires). |
| **Faille (1×1)** | Noir fissuré / glitché | **2** | **Contrainte assumée** (défaut fort) qui crée des synergies uniques et peut **muter** ce qu'elle touche. |

### Règles de topologie & révélation
- **Zéro zone imposée :** Pas de règle fixe « pointe vs manche », ce qui rend le système 100 % compatible avec toutes les silhouettes (épée comme orbe). Seules la **composition** et les **adjacences** comptent.
- **Dominance chromatique mesurée :** Chaque arme est générée avec une cohérence visuelle et ludique :
  - **1 couleur dominante** (~45–55 %),
  - **1 à 2 couleurs secondaires** (~30–40 %),
  - **Quelques pixels d'accent** (~10–15 %) + **2 Failles**.
  - *Effet recherché :* L'arme est immédiatement **lisible en combat 3v3**, sans tomber dans l'effet « confettis arc-en-ciel qui fait tout mal ».
- **Révélation hybride :**
  1. **Brouillard de guerre (Niveaux) :** À partir d'un premier pixel révélé (le Cœur), chaque montée de niveau permet de choisir **quel pixel gris adjacent** dévoiler. Tu ne sais pas ce qu'il y a dessous, mais tu choisis par où explorer.
  2. **Hauts Faits (Progression horizontale) :** Certains pixels clés marqués d'un léger contour s'éveillent automatiquement lors de jalons (*1er combat PvE, 1re bataille de pixel PvP, 1re victoire 3v3, survie sous 15 % PV...*).

---

## 3. La Grammaire des 6 Couleurs + Failles

Chaque couleur associe une **identité fantasy** claire, une **dynamique mécanique** distincte et une **signature visuelle `pixelfx`** :

| Couleur | Thème Fantasy | Dynamique Tactique | Mapping `patch-gg/pixelfx` |
| :--- | :--- | :--- | :--- |
| **Rouge** | *Braise* | Agressivité, prise de risque, escalade de dégâts, exécution. | `fire`, `explosions`, `melee` (`PAL.fire`, `PAL.ember`) |
| **Bleu** | *Givre* | Tempo, manipulation de la jauge ATB (vitesse, retard, doubles tours), contrôle. | `ice`, `water`, `arcane/time-stop` (`PAL.ice`) |
| **Vert** | *Sève* | Endurance, survie, régénération, montée en puissance sur la durée. | `nature`, `holy` recoloré (`PAL.leaf`, `PAL.heal`) |
| **Or** | *Éclat* | Synergies **3v3**, liens d'équipe, partages d'effets, protection d'alliés. | `holy`, `arcane/rune-circle` (`PAL.holy`, `PAL.gold`) |
| **Violet** | *Venin / Ombre* | Altérations, dégâts sur la durée (DoT), malus, parasitage/vol d'effets. | `shadow`, `status`, `nature` (`PAL.poison`, `PAL.shadow`) |
| **Blanc-Argent** | *Écho* | Réaction, contre-attaque, esquive, déclenchements sur les actions adverses. | `melee`, `impacts`, `lightning` (`PAL.metal`, `PAL.electric`) |
| **Noir Fissuré** | *Faille* | Contrainte assumée (*« Ne peut jamais critiquer »*, *« Agit en dernier »*, *« Ne peut pas être soigné »*, *« Subit 10 % de ses propres dégâts »*...) qui **mute** les pixels voisins. | `shadow`, `scifi` glitch, `spawn` (`PAL.shadow` + `PAL.neon`) |

---

## 4. Chimie Interne : Comment naissent des builds uniques

La profondeur émerge de **3 couches d'interactions simples** sur la grille de l'arme :

1. **Nourrissage (Pixels Mats → Pixels Spéciaux) :**  
   Chaque Pixel Mat adjacent à un **Nœud Maître (2×2)** ou à un **Pixel Brillant** le renforce :
   - *Même couleur* → amplifie sa puissance (+15 % / pixel).
   - *Couleur différente* → ajoute une petite touche secondaire (ex. un Pixel Mat Bleu collé à un Nœud Rouge lui ajoute un léger gain d'ATB à chaque déclenchement).
2. **Synergies cachées (Nœud ↔ Nœud / Brillant ↔ Brillant) :**  
   Certains duos de couleurs ou de déclencheurs créent des réactions émergentes à découvrir en testant son personnage en combat (ex. *Sève + Venin* = tu te soignes sur tes propres poisons ; *Givre + Écho* = chaque esquive vole de l'ATB à l'attaquant).
3. **Mutations par Failles (Faille adjacente à un Nœud/Brillant) :**  
   Si une **Faille** touche un **Nœud Maître**, elle **tord son effet** en version corrompue à haut risque / haute récompense — rendant ton arme quasiment unique sur tout le serveur.

---

## 5. Le Moteur Auto-Battler (1v1 Solo & 3v3 Guerre de Pixels)

### Socle minimaliste : 4 stats de base
- **`PV`** (Santé) · **`Puissance`** (Intensité des attaques & effets) · **`Vitesse`** (Remplissage de la jauge ATB) · **`Résistance`** (Mitigation des dégâts).

### Déroulement du combat (100 % Spectateur)
1. **Barre d'action (ATB) :** La jauge de chaque combattant se remplit proportionnellement à sa **Vitesse**. Dès qu'une jauge atteint `100 %`, le personnage agit (un build rapide peut jouer plusieurs fois avant un build lourd).
2. **Déclencheurs 100 % automatiques :** À son tour, le personnage effectue son attaque de base. Tous les **Pixels Brillants** et **Nœuds Maîtres** s'activent automatiquement dès que leur condition est remplie (*« Toutes les 4 actions »*, *« Quand un allié perd 25 % PV »*, *« À l'application d'un 3e malus »*...).
3. **Moments Ultimes :** Certains Nœuds Maîtres ont un compteur ou un seuil épique qui déclenche une **animation spectaculaire `pixelfx`** avec hit-stop (`act.freeze`) et tremblement d'écran (`act.shake`).
4. **Mort Subite (Escalade) :** Au-delà d'un certain temps écoulé (ex. 20 ticks globaux), la **Tension du Champ de Bataille** augmente progressivement tous les dégâts (+15 % par palier) et réduit les soins pour garantir des combats courts (15–30 s) et sans match nul infini.

### Placement 3v3 & Équilibrage du Focus vs Tanking
Chaque équipe de 3 place ses héros sur 3 postes : **`Avant` — `Milieu` — `Arrière`**.  
Avant le combat, chaque joueur choisit également son **Focus prioritaire** (`Avant`, `Milieu` ou `Arrière`).

> [!TIP]
> **Règle validée — Couverture de Ligne (Tanking vs Focus) :**  
> Tant que le héros en **`Avant`** est debout, il fait naturellement écran pour ses alliés derrière lui :
> - Focus **`Avant`** → **100 %** des dégâts passent normalement.
> - Focus **`Milieu`** → **25 %** des dégâts sont interceptés/absorbés par le héros en `Avant` (et **75 %** touchent le `Milieu`).
> - Focus **`Arrière`** → **45 %** des dégâts sont interceptés par le héros en `Avant` (et **55 %** touchent l'`Arrière`).
>
> *Modificateurs par ADN :* Des pixels dédiés permettent soit d'**augmenter le taux d'interception** (vrais protecteurs/tanks), soit d'ajouter un effet **Percée** qui réduit ou ignore la Couverture de Ligne !
>
> **Pourquoi ça marche :** Le choix de Focus reste **toujours libre et stratégique** (ex. focus l'Arrière pour y poser un poison ou achever un ennemi low-HP), mais un Tank/Frontliner garde une **vraie valeur mécanique** en absorbant la pression — et les ADN qui profitent de *recevoir* des coups (ex. Écho/Sève/Faille masochiste) adorent être placés en `Avant` !

---

## 6. Leviers d'Adaptation du Joueur (Compact & Lisible)

Puisque l'arme est fixe sur la saison, le joueur exprime son talent via **3 leviers épurés** :

1. **Équipement « Catalyseur » (3 à 4 emplacements max) :**
   - `Armure` (survie / interactions quand tu es touché)
   - `Accessoire / Bottes` (tempo ATB / interactions de vitesse ou de couverture)
   - `2 Reliques` (effets catalyseurs ciblés pour activer ton ADN ou compenser une Faille, ex. *« Tu commences le combat empoisonné »*, *« -20 % Vitesse, +35 % Résistance »*, *« Si tu ne peux pas critiquer, +20 % Puissance »*).
2. **Placement 3v3 & Focus :** Position (`Avant / Milieu / Arrière`) + Cible prioritaire (`Avant / Milieu / Arrière`).
3. **Économie simple (Solo Self-Found + Recyclage) :** Pas de vente ni d'échange pour le prototype — les objets qui ne collent pas à ton ADN sont **démantelés** en éclats pour forger de nouveaux catalyseurs.

---

## 7. Exemples Concrets : 3 Armes-Pixels Générées

Pour voir comment le système crée des identités totalement différentes sans aucune classe :

```mermaid
flowchart LR
    A["1. Dague 'Épine de Givre'\n(22 px — Bleu / Violet + 2 Failles)"] --> A1["Gameplay : Harceleur Tempo-Poison\nPlace idéale : Milieu (Focus Arrière)"]
    B["2. Orbe 'Cœur de Paratonnerre'\n(26 px — Or / Blanc-Argent + 2 Failles)"] --> B1["Gameplay : Paratonnerre de Guilde\nPlace idéale : Avant (Focus Avant)"]
    C["3. Grand Marteau 'Braise Lente'\n(44 px — Rouge / Vert + 2 Failles)"] --> C1["Gameplay : Colosse Retardé\nPlace idéale : Avant ou Milieu (Focus Avant)"]
```

### Exemple 1 — Dague *« Épine de Givre »* (22 pixels denses · Dominante **Bleu**, secondaire **Violet**)
- **Nœud Maître 1 (Bleu) :** *Distorsion* — Toutes les 3 actions, vole `25 %` d'ATB à la cible.
- **Nœud Maître 2 (Violet, muté par Faille adjacente) :** *Venin Fissuré* — Tes attaques appliquent un Poison cumulable ; quand un ennemi a 4+ cumuls, déclenche une **Décharge Ultime** (`pixelfx: shadow/curse` + `ice/shatter`).
- **Faille 1 :** *Lame Fragile* — Tes attaques directes infligent `-30 %` de dégâts bruts.
- **Faille 2 :** *Hors-la-loi* — Ne bénéficie d'aucun soin direct.
- **Comment le joueur s'adapte :** Il ignore totalement la stat `Puissance` brute (à cause de sa Faille) et équipe des bottes de **Vitesse** + une relique *« Ignore 50 % de la Couverture de ligne »* pour focus l'`Arrière` adverse, empiler ses poisons ultra vite et voler l'ATB du support ennemi !

### Exemple 2 — Orbe *« Cœur de Paratonnerre »* (26 pixels · Dominante **Or**, secondaire **Blanc-Argent**)
- **Nœud Maître 1 (Or) :** *Lien d'Égide* — Absorbe `20 %` supplémentaires des dégâts destinés à l'allié juste derrière toi.
- **Nœud Maître 2 (Blanc-Argent) :** *Contre-Écho* — Tous les 4 coups encaissés (incluant les dégâts interceptés !), libère une onde **Ultime** (`pixelfx: lightning/arc` en `PAL.gold`) qui frappe tous les ennemis.
- **Faille 1 :** *Inertie* — Vitesse divisée par 2 (joue très rarement).
- **Faille 2 :** *Pacifiste* — Attaque de base remplacée par un micro-bouclier sur soi.
- **Comment le joueur s'adapte :** Horrible en pur DPS solo... jusqu'à ce qu'il se mette en **`Avant`** en 3v3 ! Grâce à la Couverture de Ligne + *Lien d'Égide*, chaque attaque ennemie charge son *Contre-Écho* à toute allure. Il équipe des reliques de **Résistance** et de **PV** pour survivre pendant que son arme foudroie l'équipe adverse sans même avoir besoin de jouer son tour !

### Exemple 3 — Grand Marteau *« Braise Lente »* (44 pixels étalés · Dominante **Rouge**, secondaire **Vert**)
- **Nœud Maître 1 (Rouge) :** *Cœur en Fusion* — Chaque fois que tu perds `15 %` de tes PV max, gagnes `+25 %` de Puissance définitive pour le combat.
- **Nœud Maître 2 (Vert) :** *Écorce Tardive* — À partir de la seconde moitié du combat, régénère `8 %` PV à chaque action.
- **Faille 1 :** *Surchauffe* — Chaque attaque te retire `6 %` de tes propres PV.
- **Faille 2 :** *Tête Brûlée* — Impossible de changer ton Focus (force toujours `Avant`).
- **Comment le joueur s'adapte :** Sa propre Faille (*Surchauffe*) **nourrit** son Nœud Maître (*Cœur en Fusion*) ! Il équipe une relique qui convertit son excès de soin en bouclier, et ses alliés en 3v3 évitent de le soigner trop tôt pour le laisser monter en puissance avant d'écraser la ligne avant ennemie.

---

## 8. Synergie Technique avec `patch-gg/pixelfx`

Le dépôt [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx) (MIT, JS pur sans dépendance) est un levier idéal pour le prototype et la DA :
- **Double buffer `color` + `light` :** Permet de rendre l'arme avec des Pixels Dormants mats (zéro glow), des Pixels Brillants qui pulsent dans le buffer `light`, et des Nœuds Maîtres 2×2 avec un vrai halo additif.
- **Palettes dynamiques (`palette`) & `seed` :** Les mêmes effets d'attaque, de bouclier ou de statut peuvent être **recolorés à la volée** aux couleurs exactes de l'Arme-Pixel du joueur, et variés par graine procédurale.
- **Système `act` (wind-up, hit-stop `freeze`, `shake`) :** Donne immédiatement un rendu « animé à la main » aux combats auto-battler 1v1 et 3v3, notamment lors des déclencheurs **Ultimes** des Nœuds Maîtres.
