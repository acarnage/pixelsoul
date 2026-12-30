# Partie 2 — La Carte du Monde en Pixels & Guerre de Guildes

> [!IMPORTANT]
> **Unité Micro / Macro :** Exactement comme l'arme d'un joueur est une grille de pixels qu'il révèle, **le monde entier est une grande carte de pixels** pour laquelle les guildes s'affrontent chaque soir en escouades **3v3**.

---

## 1. Anatomie de la Carte en Pixels

| Pilier | Règle verrouillée |
| :--- | :--- |
| **Moteur adaptatif** | Grille carrée au lancement, dont la taille s'adapte dynamiquement au nombre de guildes inscrites (ex. `12×12` pour un petit serveur/prototype, jusqu'à `32×32`+). Conçu pour accueillir de nouvelles formes, obstacles et zones spéciales au fil des futures saisons. |
| **Nature des pixels** | **Combats neutres au lancement** (zéro modificateur complexe de terrain en combat, afin de garder toute la lisibilité sur l'ADN des armes). |
| **Pixels Stratégiques** | Certains pixels clés (Sanctuaires, Bastions, Cœur de carte) confèrent des **bonus de possession** à la guilde qui les détient (points bonus quotidiens, éclats de forge, etc.) et servent de pôles d'attraction naturels. |
| **Conquête par adjacence** | Une guilde ne peut attaquer qu'un pixel **orthogonalement adjacent** à son territoire actuel → vraies lignes de front, goulots et manœuvres d'encerclement. |

---

## 2. Le Cycle Quotidien : Le « Tick » de 21h & Brouillard par Signaux

```mermaid
flowchart LR
    A["00h–20h59 : Préparation\n• 5 combats PvE solo (5–10 min)\n• Révélation / Mutation de pixel\n• 1 ordre de guerre (Attaque ou Défense)"] --> B["21h00 : Le Tick Serveur\n• Révélation des escouades (1 à 3 joueurs)\n• Résolution de tous les 3v3\n• Mini-tournois sur pixels multi-attaqués"]
    B --> C["21h01+ : Conséquences\n• La carte en pixels se redessine\n• Replays 3v3 consultables\n• Attribution des points quotidiens"]
```

### Règles de placement & Brouillard de guerre
- **1 bataille territoriale / jour / joueur :** Chaque membre choisit d'affecter son personnage soit en **Attaque** sur un pixel ennemi/neutre adjacent, soit en **Défense** sur un pixel allié (max **3 joueurs** côté Attaque et **3 joueurs** côté Défense par pixel).
- **Coordination libre + Marqueurs d'officiers :** Les joueurs se placent librement ; les officiers de guilde peuvent poser des **marqueurs visuels** sur la carte (Cible prioritaire, Défense urgente, Feinte...) pour guider l'effort collectif.
- **Brouillard par « Signaux de guerre » (jusqu'à 20h59) :**
  - **Visible en direct :** Quels pixels reçoivent une activité d'**Attaque** (icône d'assaut) ou de **Défense** (icône de bouclier) → permet les contre-placements de dernière minute, le bluff et les feintes.
  - **Masqué jusqu'à 21h00 :** Le **nombre exact de joueurs** (1, 2 ou 3 ?) ainsi que **l'identité et l'Arme-Pixel** des combattants engagés. La révélation au Tick crée un vrai moment de suspense !

### Résolution des conflits multiples (Mini-Tournoi à 21h)
Si **2 guildes ennemies ou plus** attaquent le **même pixel** le même soir :
1. Les escouades attaquantes s'affrontent d'abord entre elles dans un **mini-tournoi 3v3** (tirage au sort de l'arbre si 3+ attaquants).
2. L'escouade gagnante affronte ensuite la **Défense** du pixel (ou capture le pixel s'il n'est pas défendu).
3. L'équipe qui ressort vainqueure à la fin remporte le contrôle du pixel — offrant des replays mémorables à partager dans la guilde !

---

## 3. Rythme d'une Saison de 30 Jours : Structure en 2 Actes

Pour garder un jeu rapide (~5 combats PvE/jour, soit **5 à 10 minutes quotidiennes** en plus de la guerre de guilde) et excitant jusqu'au dernier jour, la saison est découpée en **2 Actes de 15 jours** :

```mermaid
flowchart LR
    Act1["ACTE 1 : Jours 1 à 15 — L'ÉVEIL\n• ~5 combats PvE / jour\n• Révélation de tous les pixels gris (2–3 px/j)\n• Premières escarmouches & frontières\n• Loot + recyclage des catalyseurs"] --> Act2["ACTE 2 : Jours 16 à 30 — LA MUTATION\n• Arme 100 % révélée\n• Déblocage des Mutations aléatoires ciblées\n• Peaufinage de l'ADN & combos 3v3\n• Grande guerre pour le bonus final du Jour 30"]
```

### Zoom sur la mécanique de Mutation (Acte 2 — Jours 16 à 30)
Une fois l'arme révélée, les récompenses PvE quotidiennes débloquent une ressource permettant de **sélectionner un pixel précis de son arme** (par ex. un pixel qui gêne ou ne synergise pas) pour **reroll sa nature de manière totalement aléatoire** (1 à plusieurs fois par jour selon la rareté/coût).
- **Respect absolu de l'esprit du jeu :** Le joueur garde l'initiative stratégique (*quel pixel risquer ?*), mais la mutation est un **pari pur 100 % aléatoire sans retour en arrière** (sur n'importe quel pixel, ajustable ultérieurement si l'équilibrage le demande).

---

## 4. Guildes, Alliances & Fin de Saison (Jour 30)

### Guildes & Pactes de Non-Agression
- **Taille de guilde :** **15 à 30 joueurs** (ajustable au fil des saisons) → 5 à 10 escouades 3v3 par soir, taille humaine idéale pour connaître les armes de ses coéquipiers.
- **Alliances (Pacte léger) :** Deux guildes peuvent déclarer une **alliance de non-agression**. Elles conservent chacune leur couleur, leur territoire et leurs propres escouades 3v3, mais ne peuvent plus s'attaquer mutuellement — leur permettant de sécuriser un flanc et de concentrer leurs forces sur les fronts ennemis.

### Condition de Victoire Mixte (Jour 30)
Pour récompenser à la fois la constance et le final épique :
1. **Score quotidien cumulé :** Chaque soir après le Tick de 21h, chaque pixel contrôlé rapporte des points à sa guilde (ex. `+1 pt` par pixel standard, `+5 pts` par pixel stratégique).
2. **Bonus de clôture (Jour 30) :** À l'issue du dernier Tick de la saison, un **gros bonus de points** est attribué en fonction de la carte finale et des pixels stratégiques tenus à la clôture.

### Mémoire Inter-Saisons (Feuille Blanche + Panthéon)
- **Reset mécanique complet :** À la Saison suivante, tout le monde repart sur une **feuille blanche** (zéro avantage de puissance, nouvelle Arme-Pixel grisée à découvrir, nouvelle carte).
- **Panthéon / Musée des Armes :** Chaque joueur conserve dans son historique l'image/sprite unique de toutes ses anciennes Armes-Pixels (avec leur nom, leur fiche d'ADN final et le palmarès de sa guilde cette saison-là).
