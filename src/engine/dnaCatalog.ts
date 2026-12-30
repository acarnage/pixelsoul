import type {
  BrightTraitDef,
  CatalystItem,
  CoreColorFamily,
  FlawDef,
  MasterNodeDef,
  SynergyDef,
} from "./types";

/**
 * 12 Nœuds Maîtres (2x2) — 2 per color family.
 * Each has a normal effect, an Ultimate trigger, and a Faille-corrupted mutation!
 */
export const MASTER_NODES: MasterNodeDef[] = [
  // BRAISE (Rouge)
  {
    id: "m_braise_fusion",
    name: "Cœur en Fusion",
    color: "braise",
    shortDesc: "Chaque 15% PV perdus : +20% Puissance définitive.",
    ultimateDesc: "ULTIME (3 attaques) : Pilier de Braise sur la cible (+65% dégâts).",
    fxKey: "flame-pillar",
    corruptedName: "Cœur Cataclysmique",
    corruptedDesc: "MUTÉ (Faille) : +35% Puissance par 15% PV perdus, Ultime frappe TOUTE la ligne.",
  },
  {
    id: "m_braise_execution",
    name: "Sentence Ardente",
    color: "braise",
    shortDesc: "+45% dégâts sur les cibles sous 50% PV.",
    ultimateDesc: "ULTIME (3 attaques) : Anneau de Feu explosif + Brûlure intense.",
    fxKey: "fire-ring",
    corruptedName: "Bûcher Sans Merci",
    corruptedDesc: "MUTÉ (Faille) : Exécute sous 20% PV et gagne +50% ATB au KO.",
  },

  // GIVRE (Bleu)
  {
    id: "m_givre_distorsion",
    name: "Distorsion de Givre",
    color: "givre",
    shortDesc: "Chaque attaque retire 12% ATB à la cible.",
    ultimateDesc: "ULTIME (3 attaques) : Nova de Givre — vole 28% ATB à tous les ennemis.",
    fxKey: "frost-nova",
    corruptedName: "Gel Absolu",
    corruptedDesc: "MUTÉ (Faille) : Vole 42% ATB en zone et ignore 50% de Couverture.",
  },
  {
    id: "m_givre_lance",
    name: "Lance Transperçante",
    color: "givre",
    shortDesc: "Ignore 45% de la Couverture de Ligne (Percée).",
    ultimateDesc: "ULTIME (3 attaques) : Éclat de Glace perçant avec +55% dégâts directs.",
    fxKey: "ice-shatter",
    corruptedName: "Fracture Temporelle",
    corruptedDesc: "MUTÉ (Faille) : Percée 100% + rejoue immédiatement à 45% ATB.",
  },

  // SEVE (Vert)
  {
    id: "m_seve_ecorce",
    name: "Écorce Tardive",
    color: "seve",
    shortDesc: "Régénère 7% PV max à chaque action.",
    ultimateDesc: "ULTIME (3 actions) : Floraison — soigne 16% PV à toute l'équipe.",
    fxKey: "healing-bloom",
    corruptedName: "Sève Vorace",
    corruptedDesc: "MUTÉ (Faille) : Convertit tout soin en Bouclier épais + +25% Résistance.",
  },
  {
    id: "m_seve_ronces",
    name: "Bastion de Ronces",
    color: "seve",
    shortDesc: "Renvoie 22% des dégâts subis (incluant dégâts interceptés).",
    ultimateDesc: "ULTIME (4 coups reçus) : Tempête d'Épines sur tous les ennemis.",
    fxKey: "thorns",
    corruptedName: "Ronces Sanguines",
    corruptedDesc: "MUTÉ (Faille) : Renvoie 40% des dégâts et applique Poison à l'attaquant.",
  },

  // ECLAT (Or)
  {
    id: "m_eclat_egide",
    name: "Lien d'Égide",
    color: "eclat",
    shortDesc: "+20% Interception en Avant + bouclier allié au départ.",
    ultimateDesc: "ULTIME (3 actions) : Égide Divine — bouclier d'équipe massif.",
    fxKey: "divine-shield",
    corruptedName: "Égide Martyre",
    corruptedDesc: "MUTÉ (Faille) : +35% Interception et redistribue 40% des coups encaissés en soin allié.",
  },
  {
    id: "m_eclat_halo",
    name: "Couronne Solaire",
    color: "eclat",
    shortDesc: "Donne +12% ATB à l'allié le plus lent à chaque action.",
    ultimateDesc: "ULTIME (3 actions) : Éruption Solaire — buff Puissance + frappe sacrée.",
    fxKey: "sunburst",
    corruptedName: "Zénith Aveuglant",
    corruptedDesc: "MUTÉ (Faille) : Booste +25% ATB à TOUS les alliés et frappe l'Avant ennemi.",
  },

  // VENIN (Violet)
  {
    id: "m_venin_fissure",
    name: "Venin Rampant",
    color: "venin",
    shortDesc: "Chaque coup pose 2 cumuls de Poison durable.",
    ultimateDesc: "ULTIME (3 attaques) : Malédiction — fait détoner tous les Poisons ennemis !",
    fxKey: "curse",
    corruptedName: "Peste Abyssale",
    corruptedDesc: "MUTÉ (Faille) : Pose 3 Poisons + détonation propage le poison aux voisins.",
  },
  {
    id: "m_venin_drain",
    name: "Siphon d'Âme",
    color: "venin",
    shortDesc: "Vole 22% des dégâts infligés en PV.",
    ultimateDesc: "ULTIME (3 attaques) : Drain d'Âme — aspire 14% des PV actuels de la cible.",
    fxKey: "soul-drain",
    corruptedName: "Vortex Dévoreur",
    corruptedDesc: "MUTÉ (Faille) : Drain en zone 3v3 qui ignore les boucliers ennemis.",
  },

  // ECHO (Blanc-Argent)
  {
    id: "m_echo_riposte",
    name: "Contre-Écho",
    color: "echo",
    shortDesc: "Tous les 3 coups reçus (ou interceptés) : riposte foudroyante.",
    ultimateDesc: "ULTIME (4 coups reçus) : Arc de Foudre sur toute l'équipe adverse !",
    fxKey: "lightning-strike",
    corruptedName: "Écho Survolté",
    corruptedDesc: "MUTÉ (Faille) : Riposte tous les 2 coups reçus avec +45% dégâts.",
  },
  {
    id: "m_echo_mirage",
    name: "Pas d'Argent",
    color: "echo",
    shortDesc: "22% d'esquive ; chaque esquive donne +25% ATB.",
    ultimateDesc: "ULTIME (3 attaques) : Pluie de Lames qui frappe 3 fois rapidement.",
    fxKey: "dagger-flurry",
    corruptedName: "Reflet Parfait",
    corruptedDesc: "MUTÉ (Faille) : 34% d'esquive + chaque esquive contre-attaque gratuitement.",
  },
];

/**
 * 15 Pixels Brillants (1x1) — secondary automatic triggers & tactical modifiers
 * including dedicated Interception+ and Percée pixels!
 */
export const BRIGHT_TRAITS: BrightTraitDef[] = [
  {
    id: "b_braise_etincelle",
    name: "Étincelle Vive",
    color: "braise",
    shortDesc: "Ajoute 1 cumul de Brûlure à chaque attaque.",
    fxKey: "fireball",
  },
  {
    id: "b_braise_rage",
    name: "Fureur Basse",
    color: "braise",
    shortDesc: "+25% Puissance tant que tu es sous 60% PV.",
    fxKey: "crit-hit",
  },
  {
    id: "b_braise_percee",
    name: "Pointe Incandescente",
    color: "braise",
    shortDesc: "Percée +25% (traverse mieux la ligne Avant).",
    fxKey: "heavy-cleave",
  },
  {
    id: "b_givre_haste",
    name: "Élan Glacial",
    color: "givre",
    shortDesc: "Commence le combat avec +30% d'ATB.",
    fxKey: "ice-lance",
  },
  {
    id: "b_givre_percee",
    name: "Fissure d'Azimut",
    color: "givre",
    shortDesc: "Percée +35% — idéal pour focus le Milieu ou l'Arrière.",
    fxKey: "ice-lance",
  },
  {
    id: "b_seve_vital",
    name: "Pousse Tenace",
    color: "seve",
    shortDesc: "+18% PV max et +4% soin au début de chaque action.",
    fxKey: "heal",
  },
  {
    id: "b_seve_garde",
    name: "Racines d'Ancrage",
    color: "seve",
    shortDesc: "+15% Interception en Avant & +10 Résistance.",
    fxKey: "shield-block",
  },
  {
    id: "b_eclat_bouclier",
    name: "Rempart Doré",
    color: "eclat",
    shortDesc: "+18% Interception en Avant + Bouclier de départ.",
    fxKey: "divine-shield",
  },
  {
    id: "b_eclat_partage",
    name: "Résonance d'Équipe",
    color: "eclat",
    shortDesc: "Quand un allié lance un Ultime, tu gagnes +25% ATB.",
    fxKey: "sunburst",
  },
  {
    id: "b_venin_nuage",
    name: "Spore Corrosive",
    color: "venin",
    shortDesc: "Au début du combat, pose 2 Poisons sur le Front ennemi.",
    fxKey: "poison-cloud",
  },
  {
    id: "b_venin_ombre",
    name: "Morsure d'Ombre",
    color: "venin",
    shortDesc: "Percée +30% et +1 Poison si la cible est en Milieu/Arrière.",
    fxKey: "void-orb",
  },
  {
    id: "b_echo_parade",
    name: "Parade d'Acier",
    color: "echo",
    shortDesc: "Réduit de 25% le premier gros coup reçu chaque cycle.",
    fxKey: "parry",
  },
  {
    id: "b_echo_arc",
    name: "Arc Réflexe",
    color: "echo",
    shortDesc: "Quand tu interceptes des dégâts, riposte d'un éclair léger.",
    fxKey: "spark-arc",
  },
  {
    id: "b_echo_vitesse",
    name: "Cadence Vive",
    color: "echo",
    shortDesc: "+14% Vitesse et +12% esquive.",
    fxKey: "sword-slash",
  },
];

/**
 * 8 Failles (Noir Fissuré) — assumed structural flaws with dramatic identity!
 */
export const FLAWS: FlawDef[] = [
  {
    id: "f_fragile_blade",
    name: "Lame Fragile",
    shortDesc: "Attaques de base -25% dégâts bruts.",
    compensationDesc: "Mais +30% dégâts sur les effets de statut & Ultimes.",
  },
  {
    id: "f_overheat",
    name: "Surchauffe",
    shortDesc: "Chaque attaque te retire 5% de tes PV max.",
    compensationDesc: "Mais +22% Puissance brute (nourrit les builds low-HP !).",
  },
  {
    id: "f_inertia",
    name: "Inertie Pesante",
    shortDesc: "Vitesse réduite de 28% (joue plus rarement).",
    compensationDesc: "Mais +30% PV max & +15% Interception en Avant.",
  },
  {
    id: "f_no_heal",
    name: "Hors-la-loi",
    shortDesc: "Les soins directs reçus sont réduits de 75%.",
    compensationDesc: "Mais +20% Vitesse & +20% Percée.",
  },
  {
    id: "f_stubborn",
    name: "Tête Brûlée",
    shortDesc: "Ignore ton choix de Focus et frappe toujours l'Avant.",
    compensationDesc: "Mais +28% dégâts contre la ligne Avant.",
  },
  {
    id: "f_pacifist",
    name: "Vœu d'Égide",
    shortDesc: "Attaque de base divisée par 2.",
    compensationDesc: "Mais gagne un Bouclier (10% PV max) à chaque action.",
  },
  {
    id: "f_glass",
    name: "Verre Trempé",
    shortDesc: "Résistance réduite de 40%.",
    compensationDesc: "Mais +24% Vitesse et Ultimes chargés 1 action plus vite !",
  },
  {
    id: "f_exposed",
    name: "Sang Exposé",
    shortDesc: "Commence le combat avec 2 cumuls de Poison sur toi.",
    compensationDesc: "Mais +18% Puissance et +25% ATB initial.",
  },
];

/**
 * Hidden emergent synergies between color pairs discovered when both colors
 * have revealed Master Nodes or Bright Pixels!
 */
export const HIDDEN_SYNERGIES: SynergyDef[] = [
  {
    id: "syn_seve_venin",
    name: "Alchimie Symbiotique",
    colors: ["seve", "venin"],
    desc: "Chaque tick de Poison sur un ennemi te soigne de 4% PV max.",
  },
  {
    id: "syn_givre_echo",
    name: "Miroir Chronique",
    colors: ["givre", "echo"],
    desc: "Chaque esquive ou riposte vole 12% d'ATB à l'ennemi.",
  },
  {
    id: "syn_braise_seve",
    name: "Forge Vivante",
    colors: ["braise", "seve"],
    desc: "Tant que tu es sous 65% PV, tes soins et dégâts augmentent de +20%.",
  },
  {
    id: "syn_eclat_echo",
    name: "Paratonnerre Sacré",
    colors: ["eclat", "echo"],
    desc: "Les dégâts que tu interceptes chargent tes contre-attaques deux fois plus vite.",
  },
  {
    id: "syn_givre_venin",
    name: "Gel Nécrotique",
    colors: ["givre", "venin"],
    desc: "Les ennemis empoisonnés subissent +20% de réduction d'ATB.",
  },
  {
    id: "syn_braise_eclat",
    name: "Croisade Solaire",
    colors: ["braise", "eclat"],
    desc: "Tes Ultimes donnent +12% Puissance à toute ton équipe jusqu'à la fin du combat.",
  },
];

/**
 * Compact Catalyst Equipment (4 slots max: armor, boots, relic1, relic2).
 * Built specifically to let players ADAPT to their fixed Pixel-Weapon DNA!
 */
export const CATALYST_CATALOG: CatalystItem[] = [
  // ARMORS
  {
    id: "arm_bastion",
    name: "Cuirasse de Garde",
    slot: "armor",
    colorAffinity: "eclat",
    rarity: "Rare",
    desc: "+140 PV · +14 Résistance · +12% Interception en Avant.",
    stats: { hp: 140, resist: 14, interceptionBonus: 12 },
    dismantleValue: 15,
  },
  {
    id: "arm_plague",
    name: "Manteau Alchimique",
    slot: "armor",
    colorAffinity: "venin",
    rarity: "Épique",
    desc: "+90 PV · Tu commences empoisonné (2), mais +22% Puissance.",
    stats: { hp: 90, power: 16 },
    specialTag: "start_poisoned",
    dismantleValue: 25,
  },
  {
    id: "arm_thorns",
    name: "Écorce Épineuse",
    slot: "armor",
    colorAffinity: "seve",
    rarity: "Rare",
    desc: "+160 PV · Renvoie 15% des dégâts subis à l'attaquant.",
    stats: { hp: 160, resist: 8 },
    specialTag: "thorns_counter",
    dismantleValue: 15,
  },
  {
    id: "arm_mirror",
    name: "Plastron d'Argent",
    slot: "armor",
    colorAffinity: "echo",
    rarity: "Rare",
    desc: "+110 PV · +12 Résistance · Démarre avec un Bouclier (14% PV).",
    stats: { hp: 110, resist: 12 },
    specialTag: "start_shield",
    dismantleValue: 15,
  },

  // BOOTS / ACCESSORY
  {
    id: "boot_frost",
    name: "Bottes de Givre",
    slot: "boots",
    colorAffinity: "givre",
    rarity: "Rare",
    desc: "+16 Vitesse · +15% Percée pour contourner la ligne Avant.",
    stats: { speed: 16, percee: 15 },
    dismantleValue: 15,
  },
  {
    id: "boot_lead",
    name: "Solerets de Plomb",
    slot: "boots",
    colorAffinity: "seve",
    rarity: "Épique",
    desc: "-14 Vitesse volontaire, mais +220 PV & +22 Résistance !",
    stats: { speed: -14, hp: 220, resist: 22, interceptionBonus: 10 },
    specialTag: "slow_tank",
    dismantleValue: 25,
  },
  {
    id: "boot_ember",
    name: "Éperons de Braise",
    slot: "boots",
    colorAffinity: "braise",
    rarity: "Rare",
    desc: "+12 Vitesse · +12 Puissance.",
    stats: { speed: 12, power: 12 },
    dismantleValue: 15,
  },
  {
    id: "boot_rally",
    name: "Sandales d'Éclat",
    slot: "boots",
    colorAffinity: "eclat",
    rarity: "Épique",
    desc: "+8 Vitesse · Quand un allié est touché, +10% ATB.",
    stats: { speed: 8, hp: 70 },
    specialTag: "ally_hit_atb",
    dismantleValue: 25,
  },

  // RELIC 1
  {
    id: "rel1_sniper",
    name: "Lentille de Percée",
    slot: "relic1",
    colorAffinity: "givre",
    rarity: "Épique",
    desc: "Ignore 50% de la Couverture de Ligne (idéal Focus Arrière).",
    stats: { percee: 50, speed: 6 },
    specialTag: "ignore_coverage_50",
    dismantleValue: 25,
  },
  {
    id: "rel1_flaw",
    name: "Sceau des Failles",
    slot: "relic1",
    colorAffinity: "faille",
    rarity: "Épique",
    desc: "+12 Puissance & +12% PV max par Faille révélée sur ton arme !",
    stats: { power: 10 },
    specialTag: "flaw_empower",
    dismantleValue: 25,
  },
  {
    id: "rel1_overheal",
    name: "Calice de Sève",
    slot: "relic1",
    colorAffinity: "seve",
    rarity: "Rare",
    desc: "L'excès de soin se convertit en Bouclier durable.",
    stats: { hp: 100 },
    specialTag: "overheal_shield",
    dismantleValue: 15,
  },
  {
    id: "rel1_crit",
    name: "Braise Concentrée",
    slot: "relic1",
    colorAffinity: "braise",
    rarity: "Rare",
    desc: "+18 Puissance · Chaque 3e attaque inflige +25% dégâts.",
    stats: { power: 18 },
    specialTag: "crit_surge",
    dismantleValue: 15,
  },

  // RELIC 2
  {
    id: "rel2_aegis",
    name: "Médaillon d'Égide",
    slot: "relic2",
    colorAffinity: "eclat",
    rarity: "Rare",
    desc: "+18% Interception en Avant · +100 PV · +10 Résistance.",
    stats: { interceptionBonus: 18, hp: 100, resist: 10 },
    dismantleValue: 15,
  },
  {
    id: "rel2_viper",
    name: "Fiole de Venin Pur",
    slot: "relic2",
    colorAffinity: "venin",
    rarity: "Rare",
    desc: "+14 Puissance · +20% Percée.",
    stats: { power: 14, percee: 20 },
    dismantleValue: 15,
  },
  {
    id: "rel2_echo",
    name: "Diapason d'Argent",
    slot: "relic2",
    colorAffinity: "echo",
    rarity: "Épique",
    desc: "+12 Vitesse · +12 Résistance · Déclenche +10% ATB quand un allié est frappé.",
    stats: { speed: 12, resist: 12 },
    specialTag: "ally_hit_atb",
    dismantleValue: 25,
  },
  {
    id: "rel2_heart",
    name: "Cœur de Titan",
    slot: "relic2",
    colorAffinity: "seve",
    rarity: "Commun",
    desc: "+180 PV · +8 Résistance.",
    stats: { hp: 180, resist: 8 },
    dismantleValue: 10,
  },
];

export function getMasterDef(id?: string): MasterNodeDef | undefined {
  return MASTER_NODES.find((m) => m.id === id);
}

export function getBrightDef(id?: string): BrightTraitDef | undefined {
  return BRIGHT_TRAITS.find((b) => b.id === id);
}

export function getFlawDef(id?: string): FlawDef | undefined {
  return FLAWS.find((f) => f.id === id);
}
