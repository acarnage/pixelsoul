import {
  BRIGHT_TRAITS,
  FLAWS,
  HIDDEN_SYNERGIES,
  MASTER_NODES,
  getBrightDef,
  getBrightTraitsForWeapon,
  getFlawDef,
  getMasterDef,
  getMasterNodesForWeapon,
} from "./dnaCatalog";
import { COLOR_META, CORE_COLORS } from "./palette";
import { SeededRng } from "./rng";
import {
  SILHOUETTES,
  SILHOUETTE_IDS,
  buildSilhouetteCoords,
} from "./silhouettes";
import type {
  BaseStats,
  BrightTraitInstance,
  ColorFamily,
  CoreColorFamily,
  EvaluatedHero,
  FlawInstance,
  HeroBuild,
  MasterNodeInstance,
  PixelCell,
  WeaponDna,
  WeaponSilhouetteId,
} from "./types";

const ACHIEVEMENTS = [
  { id: "ach_pve", label: "1er Combat PvE" },
  { id: "ach_3v3", label: "1er Duel 3v3" },
  { id: "ach_map", label: "1er Ordre sur la Carte" },
  { id: "ach_survive", label: "Survie Héroïque" },
];

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function getOrthogonalNeighbors(
  x: number,
  y: number,
  map: Map<string, PixelCell>
): PixelCell[] {
  const out: PixelCell[] = [];
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const c = map.get(coordKey(x + dx, y + dy));
    if (c) out.push(c);
  }
  return out;
}

/**
 * Generates a unique procedural Pixel-Weapon obeying the strict Day-1 equity budget:
 * - Exactly 2 Master Nodes (2x2)
 * - Exactly 5 Bright Pixels (1x1)
 * - Exactly 2 Failles (1x1)
 * - Remaining cells as Pixels Mats (1x1) with density compensation
 * - Measured chromatic dominance (~50% dominant, ~32% secondary, ~18% accent)
 */
export function generateWeapon(
  seed: number,
  forcedSilhouette?: WeaponSilhouetteId
): WeaponDna {
  const rng = new SeededRng(seed);
  const silhouetteId = forcedSilhouette ?? rng.pick(SILHOUETTE_IDS);
  const tpl = SILHOUETTES[silhouetteId];
  const coords = buildSilhouetteCoords(silhouetteId, rng);

  // Coherent weapon-scoped pools (e.g. Hammer gets thunder/martial, Tome gets curses/arcane!)
  const weaponMasters = getMasterNodesForWeapon(silhouetteId);
  const weaponBrights = getBrightTraitsForWeapon(silhouetteId);
  const masterColorsAvailable = [
    ...new Set(weaponMasters.map((m) => m.color)),
  ] as CoreColorFamily[];
  const otherColors = CORE_COLORS.filter(
    (c) => !masterColorsAvailable.includes(c)
  );

  // Pick chromatic profile from colors coherent with this weapon's spell pool
  const shuffledMasterCols = rng.shuffle(masterColorsAvailable);
  const dominantColor = shuffledMasterCols[0] ?? CORE_COLORS[0];
  const secondaryColor =
    shuffledMasterCols[1] ?? shuffledMasterCols[0] ?? CORE_COLORS[1];
  const accentPool = [...shuffledMasterCols.slice(2), ...rng.shuffle(otherColors)];
  const accentColor = accentPool[0] ?? CORE_COLORS[2];

  const pickChromaticColor = (): CoreColorFamily => {
    const r = rng.next();
    if (r < 0.52) return dominantColor;
    if (r < 0.84) return secondaryColor;
    return accentColor;
  };

  // Build initial cells (all mat & dormant)
  const cells: PixelCell[] = coords.map((pt, idx) => ({
    id: `px_${idx}`,
    x: pt.x,
    y: pt.y,
    kind: "mat",
    color: pickChromaticColor(),
    revealed: false,
    mutatedCount: 0,
  }));

  const cellMap = new Map<string, PixelCell>();
  for (const c of cells) cellMap.set(coordKey(c.x, c.y), c);

  // Find all valid 2x2 squares inside silhouette for Master Nodes
  const candidate2x2: Array<{ x: number; y: number; ids: string[] }> = [];
  for (const c of cells) {
    const c1 = cellMap.get(coordKey(c.x + 1, c.y));
    const c2 = cellMap.get(coordKey(c.x, c.y + 1));
    const c3 = cellMap.get(coordKey(c.x + 1, c.y + 1));
    if (c1 && c2 && c3) {
      candidate2x2.push({
        x: c.x,
        y: c.y,
        ids: [c.id, c1.id, c2.id, c3.id],
      });
    }
  }

  // Pick 2 non-overlapping 2x2 Master Nodes (preferring slight distance)
  const usedCellIds = new Set<string>();
  const picked2x2: Array<{ x: number; y: number; ids: string[] }> = [];
  const shuffled2x2 = rng.shuffle(candidate2x2);

  for (const cand of shuffled2x2) {
    if (cand.ids.some((id) => usedCellIds.has(id))) continue;
    if (
      picked2x2.length === 1 &&
      Math.hypot(cand.x - picked2x2[0].x, cand.y - picked2x2[0].y) < 2.2 &&
      shuffled2x2.length > 4
    ) {
      continue;
    }
    picked2x2.push(cand);
    cand.ids.forEach((id) => usedCellIds.add(id));
    if (picked2x2.length === 2) break;
  }

  // Fallback if silhouette was ultra tight (e.g. allow adjacent 2x2)
  if (picked2x2.length < 2) {
    for (const cand of shuffled2x2) {
      if (cand.ids.some((id) => usedCellIds.has(id))) continue;
      picked2x2.push(cand);
      cand.ids.forEach((id) => usedCellIds.add(id));
      if (picked2x2.length === 2) break;
    }
  }

  // Assign Master Node definitions strictly from this weapon's coherent spell pool!
  const masterColors: CoreColorFamily[] = [dominantColor, secondaryColor];
  const usedMasterDefs = new Set<string>();
  picked2x2.forEach((block, idx) => {
    const color = masterColors[idx % masterColors.length];
    const pool = weaponMasters.filter(
      (m) => m.color === color && !usedMasterDefs.has(m.id)
    );
    const fallbackPool = weaponMasters.filter((m) => !usedMasterDefs.has(m.id));
    const def = rng.pick(
      pool.length ? pool : fallbackPool.length ? fallbackPool : MASTER_NODES
    );
    usedMasterDefs.add(def.id);
    const groupId = `master_${idx}`;

    block.ids.forEach((cid, i) => {
      const cell = cells.find((c) => c.id === cid)!;
      cell.kind = "master";
      cell.color = def.color;
      cell.masterGroupId = groupId;
      cell.masterAnchor = i === 0;
      cell.traitId = def.id;
    });
  });

  // Remaining cells for 5 Bright Pixels and 2 Failles
  const remaining = rng.shuffle(cells.filter((c) => !usedCellIds.has(c.id)));

  // Place 2 Failles (try to place at least one adjacent to a Master Node ~70% of the time for juicy Mutations!)
  const pickedFlawDefs = rng.shuffle(FLAWS).slice(0, 2);
  const adjacentToMaster = remaining.filter((c) =>
    getOrthogonalNeighbors(c.x, c.y, cellMap).some((n) => n.kind === "master")
  );

  const flawCells: PixelCell[] = [];
  if (adjacentToMaster.length > 0 && rng.chance(0.7)) {
    flawCells.push(adjacentToMaster[0]);
  }
  for (const cand of remaining) {
    if (flawCells.length >= 2) break;
    if (!flawCells.includes(cand)) flawCells.push(cand);
  }
  flawCells.forEach((cell, idx) => {
    cell.kind = "faille";
    cell.color = "faille";
    cell.traitId = pickedFlawDefs[idx].id;
    usedCellIds.add(cell.id);
  });

  // Place 5 Bright Pixels strictly from this weapon's coherent pool!
  const brightPool = remaining.filter((c) => !usedCellIds.has(c.id));
  const usedBrightDefs = new Set<string>();
  const brightCount = Math.min(5, brightPool.length);
  for (let i = 0; i < brightCount; i++) {
    const cell = brightPool[i];
    const col = i < 2 ? dominantColor : i < 4 ? secondaryColor : accentColor;
    const candidates = weaponBrights.filter(
      (b) => b.color === col && !usedBrightDefs.has(b.id)
    );
    const fallback = weaponBrights.filter((b) => !usedBrightDefs.has(b.id));
    const def = rng.pick(
      candidates.length
        ? candidates
        : fallback.length
        ? fallback
        : BRIGHT_TRAITS
    );
    usedBrightDefs.add(def.id);
    cell.kind = "brillant";
    cell.color = def.color;
    cell.traitId = def.id;
    usedCellIds.add(cell.id);
  }

  // Pick the Heart pixel (central mat pixel revealed at Day 1)
  const avgX = cells.reduce((s, c) => s + c.x, 0) / cells.length;
  const avgY = cells.reduce((s, c) => s + c.y, 0) / cells.length;
  const matCells = cells.filter((c) => c.kind === "mat");
  const heart = [...(matCells.length ? matCells : cells)].sort(
    (a, b) =>
      Math.hypot(a.x - avgX, a.y - avgY) - Math.hypot(b.x - avgX, b.y - avgY)
  )[0];
  heart.revealed = true;
  heart.isHeart = true;

  // Tag 4 non-heart pixels with Achievement horizontal unlocks
  const achCandidates = rng.shuffle(
    cells.filter((c) => !c.revealed && c.kind !== "master")
  );
  ACHIEVEMENTS.forEach((ach, i) => {
    const target = achCandidates[i];
    if (target) {
      target.achievementId = ach.id;
      target.achievementLabel = ach.label;
    }
  });

  const matCount = Math.max(8, cells.filter((c) => c.kind === "mat").length);
  const densityMultiplier = Number(
    Math.max(0.75, Math.min(1.65, 22 / matCount)).toFixed(2)
  );

  // Generate evocative fantasy weapon name
  const prefix = rng.pick(tpl.fantasyPrefix);
  const domName = COLOR_META[dominantColor].fantasy;
  const secName = COLOR_META[secondaryColor].fantasy;
  const name = `${prefix} ${domName}-${secName}`;

  const weapon: WeaponDna = {
    seed,
    name,
    silhouetteId,
    silhouetteLabel: tpl.label,
    width: 16,
    height: 16,
    pixels: cells,
    dominantColor,
    secondaryColor,
    accentColor,
    densityMultiplier,
    masterNodes: [],
    brightTraits: [],
    flaws: [],
    activeSynergies: [],
  };

  return recomputeWeaponChemistry(weapon);
}

/**
 * Recomputes all adjacency feeding, Faille mutations, and hidden synergies
 * based on currently revealed pixels.
 */
export function recomputeWeaponChemistry(weapon: WeaponDna): WeaponDna {
  const cellMap = new Map<string, PixelCell>();
  for (const c of weapon.pixels) cellMap.set(coordKey(c.x, c.y), c);

  // 1. Group Master Nodes
  const masterGroups = new Map<string, PixelCell[]>();
  for (const c of weapon.pixels) {
    if (c.kind === "master" && c.masterGroupId) {
      const list = masterGroups.get(c.masterGroupId) ?? [];
      list.push(c);
      masterGroups.set(c.masterGroupId, list);
    }
  }

  const masterNodes: MasterNodeInstance[] = [];
  for (const [groupId, groupCells] of masterGroups.entries()) {
    const anchor = groupCells.find((c) => c.masterAnchor) ?? groupCells[0];
    const revealed = groupCells.some((c) => c.revealed);
    // Sync reveal across all 4 cells of a 2x2 Master Node
    if (revealed) groupCells.forEach((c) => (c.revealed = true));

    const adjacentSet = new Set<PixelCell>();
    for (const gc of groupCells) {
      for (const n of getOrthogonalNeighbors(gc.x, gc.y, cellMap)) {
        if (n.masterGroupId !== groupId && n.revealed) {
          adjacentSet.add(n);
        }
      }
    }

    let fedSameColor = 0;
    const crossSet = new Set<CoreColorFamily>();
    let corruptedByFaille = false;

    for (const adj of adjacentSet) {
      if (adj.kind === "faille") {
        corruptedByFaille = true;
      } else if (adj.kind === "mat") {
        if (adj.color === anchor.color) {
          fedSameColor++;
        } else if (adj.color !== "faille") {
          crossSet.add(adj.color);
        }
      }
    }

    const powerMultiplier = Number(
      (1 + fedSameColor * 0.15 + crossSet.size * 0.06).toFixed(2)
    );

    masterNodes.push({
      groupId,
      defId: anchor.traitId ?? MASTER_NODES[0].id,
      color: anchor.color as CoreColorFamily,
      anchorX: anchor.x,
      anchorY: anchor.y,
      cellIds: groupCells.map((c) => c.id),
      revealed,
      fedSameColor,
      fedCrossColors: [...crossSet],
      corruptedByFaille,
      powerMultiplier,
    });
  }

  // 2. Bright Traits
  const brightTraits: BrightTraitInstance[] = weapon.pixels
    .filter((c) => c.kind === "brillant")
    .map((c) => {
      const neighbors = getOrthogonalNeighbors(c.x, c.y, cellMap).filter(
        (n) => n.revealed && n.kind === "mat"
      );
      const fedSameColor = neighbors.filter((n) => n.color === c.color).length;
      return {
        cellId: c.id,
        defId: c.traitId ?? BRIGHT_TRAITS[0].id,
        color: c.color as CoreColorFamily,
        x: c.x,
        y: c.y,
        revealed: c.revealed,
        fedSameColor,
        powerMultiplier: Number((1 + fedSameColor * 0.12).toFixed(2)),
      };
    });

  // 3. Flaws
  const flaws: FlawInstance[] = weapon.pixels
    .filter((c) => c.kind === "faille")
    .map((c) => {
      const adjMasters = new Set<string>();
      for (const n of getOrthogonalNeighbors(c.x, c.y, cellMap)) {
        if (n.kind === "master" && n.masterGroupId) {
          adjMasters.add(n.masterGroupId);
        }
      }
      return {
        cellId: c.id,
        defId: c.traitId ?? FLAWS[0].id,
        x: c.x,
        y: c.y,
        revealed: c.revealed,
        adjacentMasterIds: [...adjMasters],
      };
    });

  // 4. Hidden Synergies (active when both colors are represented in revealed specials)
  const specialColors = new Set<CoreColorFamily>();
  masterNodes
    .filter((m) => m.revealed)
    .forEach((m) => specialColors.add(m.color));
  brightTraits
    .filter((b) => b.revealed)
    .forEach((b) => specialColors.add(b.color));

  const activeSynergies = HIDDEN_SYNERGIES.filter(
    (syn) =>
      specialColors.has(syn.colors[0]) && specialColors.has(syn.colors[1])
  );

  weapon.masterNodes = masterNodes;
  weapon.brightTraits = brightTraits;
  weapon.flaws = flaws;
  weapon.activeSynergies = activeSynergies;

  return weapon;
}

/**
 * Returns IDs of grey pixels orthogonally adjacent to at least one revealed pixel (Fog of War).
 * For floating silhouettes (e.g. Orbe Runique orbital rings), automatically bridges 1-pixel gaps
 * once adjacent revealed pixels reach the edge of the island so 100% of pixels are always reachable!
 */
export function getRevealablePixelIds(weapon: WeaponDna): Set<string> {
  const cellMap = new Map<string, PixelCell>();
  for (const c of weapon.pixels) cellMap.set(coordKey(c.x, c.y), c);

  const revealable = new Set<string>();
  const revealedCells = weapon.pixels.filter((p) => p.revealed);

  for (const c of weapon.pixels) {
    if (c.revealed) continue;
    const touchesRevealed = getOrthogonalNeighbors(c.x, c.y, cellMap).some(
      (n) => n.revealed
    );
    if (touchesRevealed) revealable.add(c.id);
  }

  // Bridge floating 1-pixel gaps (like Orb rings) when the main body reaches within 2 cells
  if (revealable.size === 0) {
    for (const c of weapon.pixels) {
      if (c.revealed) continue;
      const nearRevealed = revealedCells.some(
        (r) => Math.abs(r.x - c.x) <= 2 && Math.abs(r.y - c.y) <= 2
      );
      if (nearRevealed) revealable.add(c.id);
    }
  }

  // Final safety fallback if any distant island remains
  if (revealable.size === 0) {
    for (const c of weapon.pixels) {
      if (!c.revealed) revealable.add(c.id);
    }
  }

  return revealable;
}

/**
 * Progressive reveal cost in Éclats d'Éveil (scales smoothly as you awaken the weapon).
 */
export function getRevealCost(weapon: WeaponDna): number {
  const revealed = weapon.pixels.filter((p) => p.revealed).length;
  return 10 + Math.floor(revealed * 1.5);
}

/**
 * Reveals a pixel (and if it belongs to a 2x2 Master Node, awakens all 4 pixels at once!).
 */
export function revealPixel(
  weapon: WeaponDna,
  cellId: string
): { revealedCells: PixelCell[]; unlockedMaster?: MasterNodeInstance } {
  const cell = weapon.pixels.find((c) => c.id === cellId);
  if (!cell || cell.revealed) return { revealedCells: [] };

  const newlyRevealed: PixelCell[] = [];
  if (cell.kind === "master" && cell.masterGroupId) {
    for (const c of weapon.pixels) {
      if (c.masterGroupId === cell.masterGroupId && !c.revealed) {
        c.revealed = true;
        newlyRevealed.push(c);
      }
    }
  } else {
    cell.revealed = true;
    newlyRevealed.push(cell);
  }

  recomputeWeaponChemistry(weapon);
  const unlockedMaster = cell.masterGroupId
    ? weapon.masterNodes.find((m) => m.groupId === cell.masterGroupId)
    : undefined;

  return { revealedCells: newlyRevealed, unlockedMaster };
}

/**
 * Reveals all pixels instantly (for bots or quick Act-2 testing).
 */
export function revealAllPixels(weapon: WeaponDna): WeaponDna {
  weapon.pixels.forEach((p) => (p.revealed = true));
  return recomputeWeaponChemistry(weapon);
}

/**
 * Act 2 — Pure 100% Random Mutation (no rollback!) on any revealed pixel.
 * Can turn a Mat pixel into another color or even a Bright/Faille, or reroll a Flaw/Master Node!
 */
export function mutatePixelRandomly(
  weapon: WeaponDna,
  cellId: string,
  rng: SeededRng
): { summary: string; color: ColorFamily } | null {
  const cell = weapon.pixels.find((c) => c.id === cellId);
  if (!cell || !cell.revealed) return null;

  cell.mutatedCount += 1;

  if (cell.kind === "master" && cell.masterGroupId) {
    const weaponMasters = getMasterNodesForWeapon(weapon.silhouetteId);
    const pool = weaponMasters.filter((m) => m.id !== cell.traitId);
    const def = rng.pick(pool.length ? pool : weaponMasters);
    for (const c of weapon.pixels) {
      if (c.masterGroupId === cell.masterGroupId) {
        c.color = def.color;
        c.traitId = def.id;
        c.mutatedCount += 1;
      }
    }
    recomputeWeaponChemistry(weapon);
    return {
      summary: `Nœud Maître muté en « ${def.name} » (${COLOR_META[def.color].fantasy}) !`,
      color: def.color,
    };
  }

  // Non-master pixel: pure chaotic gamble coherent with weapon type!
  const roll = rng.next();
  if (roll < 0.16) {
    const flaw = rng.pick(FLAWS);
    cell.kind = "faille";
    cell.color = "faille";
    cell.traitId = flaw.id;
    recomputeWeaponChemistry(weapon);
    return {
      summary: `Mutation instable ! Le pixel se fissure en Faille « ${flaw.name} » !`,
      color: "faille",
    };
  } else if (roll < 0.48) {
    const weaponBrights = getBrightTraitsForWeapon(weapon.silhouetteId);
    const bright = rng.pick(weaponBrights.length ? weaponBrights : BRIGHT_TRAITS);
    cell.kind = "brillant";
    cell.color = bright.color;
    cell.traitId = bright.id;
    recomputeWeaponChemistry(weapon);
    return {
      summary: `Mutation brillante ! Devient « ${bright.name} » (${COLOR_META[bright.color].fantasy}) !`,
      color: bright.color,
    };
  } else {
    const newColor = rng.pick(CORE_COLORS.filter((c) => c !== cell.color));
    cell.kind = "mat";
    cell.color = newColor;
    cell.traitId = undefined;
    recomputeWeaponChemistry(weapon);
    return {
      summary: `Pixel muté en Mat ${COLOR_META[newColor].fantasy} !`,
      color: newColor,
    };
  }
}

/**
 * Exact stat contribution of ONE single revealed Pixel Mat of a given color
 * taking the weapon's densityMultiplier into account.
 */
export function getMatPixelOwnStats(
  color: ColorFamily,
  densityMultiplier: number
): Partial<BaseStats> {
  const d = densityMultiplier;
  switch (color) {
    case "braise":
      return { power: Math.round(4.5 * d), hp: Math.round(8 * d) };
    case "givre":
      return { speed: Math.round(3.2 * d), percee: Math.max(1, Math.round(1.4 * d)) };
    case "seve":
      return { hp: Math.round(30 * d), resist: Math.max(1, Math.round(1.2 * d)) };
    case "eclat":
      return {
        resist: Math.max(1, Math.round(2.4 * d)),
        hp: Math.round(16 * d),
        interceptionBonus: Math.max(1, Math.round(0.9 * d)),
      };
    case "venin":
      return { power: Math.round(3.0 * d), speed: Math.max(1, Math.round(1.6 * d)) };
    case "echo":
      return { speed: Math.round(2.0 * d), resist: Math.round(2.0 * d) };
    default:
      return {};
  }
}

export function formatStatsInline(s: Partial<BaseStats>): string {
  const parts: string[] = [];
  if (s.hp) parts.push(`+${s.hp} PV`);
  if (s.power) parts.push(`+${s.power} Puissance`);
  if (s.speed) parts.push(`+${s.speed} Vitesse`);
  if (s.resist) parts.push(`+${s.resist} Résistance`);
  if (s.interceptionBonus) parts.push(`+${s.interceptionBonus}% Interception`);
  if (s.percee) parts.push(`+${s.percee}% Percée`);
  return parts.join(" · ") || "—";
}

/**
 * Computes complete combat stats & active DNA rules for a HeroBuild.
 */
export function evaluateHero(hero: HeroBuild): EvaluatedHero {
  recomputeWeaponChemistry(hero.weapon);

  const lvl = hero.level;
  const stats: BaseStats = {
    hp: 620 + lvl * 38,
    power: 52 + lvl * 4,
    speed: 60 + Math.floor(lvl * 0.8),
    resist: 14 + Math.floor(lvl * 0.9),
    interceptionBonus: 0,
    percee: 0,
  };

  const d = hero.weapon.densityMultiplier;

  // 1. Contribution from revealed Pixels Mats (exact per-pixel formula)
  for (const p of hero.weapon.pixels) {
    if (!p.revealed || p.kind !== "mat") continue;
    const own = getMatPixelOwnStats(p.color, d);
    if (own.hp) stats.hp += own.hp;
    if (own.power) stats.power += own.power;
    if (own.speed) stats.speed += own.speed;
    if (own.resist) stats.resist += own.resist;
    if (own.interceptionBonus) stats.interceptionBonus += own.interceptionBonus;
    if (own.percee) stats.percee += own.percee;
  }

  const activeMasters = hero.weapon.masterNodes.filter((m) => m.revealed);
  const activeBrights = hero.weapon.brightTraits.filter((b) => b.revealed);
  const activeFlaws = hero.weapon.flaws.filter((f) => f.revealed);

  // 2. Passive stat bonuses from revealed Bright Pixels
  for (const b of activeBrights) {
    const mult = b.powerMultiplier;
    if (b.defId === "b_braise_percee") stats.percee += Math.round(25 * mult);
    if (b.defId === "b_givre_percee") stats.percee += Math.round(35 * mult);
    if (b.defId === "b_givre_froid") {
      stats.speed = Math.round(stats.speed * (1 + 0.16 * mult));
    }
    if (b.defId === "b_venin_ombre") stats.percee += Math.round(30 * mult);
    if (b.defId === "b_seve_vital") stats.hp = Math.round(stats.hp * (1 + 0.18 * mult));
    if (b.defId === "b_seve_garde") {
      stats.interceptionBonus += Math.round(15 * mult);
      stats.resist += Math.round(10 * mult);
    }
    if (b.defId === "b_eclat_bouclier") {
      stats.interceptionBonus += Math.round(18 * mult);
    }
    if (b.defId === "b_echo_vitesse") {
      stats.speed = Math.round(stats.speed * (1 + 0.14 * mult));
    }
  }

  // 3. Passive stat bonuses from Master Nodes (including Signature Master Nodes)
  for (const m of activeMasters) {
    if (m.defId === "m_givre_lance") {
      stats.percee += m.corruptedByFaille ? 100 : Math.round(45 * m.powerMultiplier);
    }
    if (m.defId === "m_sig_blade") {
      stats.percee += Math.round(30 * m.powerMultiplier);
    }
    if (m.defId === "m_givre_chrono") {
      stats.speed = Math.round(stats.speed * (1 + 0.18 * m.powerMultiplier));
    }
    if (m.defId === "m_sig_orb") {
      stats.speed = Math.round(stats.speed * (1 + 0.22 * m.powerMultiplier));
    }
    if (m.defId === "m_eclat_egide") {
      stats.interceptionBonus += m.corruptedByFaille ? 35 : 20;
    }
    if (m.defId === "m_seve_ecorce" && m.corruptedByFaille) {
      stats.resist = Math.round(stats.resist * 1.25);
    }
  }

  // 4. Equipment Catalyst stats
  let hasFlawEmpower = false;
  for (const item of Object.values(hero.equipment)) {
    if (!item) continue;
    if (item.stats.hp) stats.hp += item.stats.hp;
    if (item.stats.power) stats.power += item.stats.power;
    if (item.stats.speed) stats.speed += item.stats.speed;
    if (item.stats.resist) stats.resist += item.stats.resist;
    if (item.stats.interceptionBonus)
      stats.interceptionBonus += item.stats.interceptionBonus;
    if (item.stats.percee) stats.percee += item.stats.percee;
    if (item.specialTag === "flaw_empower") hasFlawEmpower = true;
  }

  // 5. Passive stat effects from revealed Failles
  for (const f of activeFlaws) {
    if (f.defId === "f_overheat") stats.power = Math.round(stats.power * 1.22);
    if (f.defId === "f_inertia") {
      stats.speed = Math.round(stats.speed * 0.72);
      stats.hp = Math.round(stats.hp * 1.3);
      stats.interceptionBonus += 15;
    }
    if (f.defId === "f_no_heal") {
      stats.speed = Math.round(stats.speed * 1.2);
      stats.percee += 20;
    }
    if (f.defId === "f_glass") {
      stats.resist = Math.round(stats.resist * 0.6);
      stats.speed = Math.round(stats.speed * 1.24);
    }
    if (f.defId === "f_exposed") stats.power = Math.round(stats.power * 1.18);
    if (f.defId === "f_mercy") stats.power = Math.round(stats.power * 1.42);
    if (f.defId === "f_chaos_aim") {
      stats.power = Math.round(stats.power * 1.28);
      stats.percee += 15;
    }
    if (f.defId === "f_no_dodge") stats.resist += 12;
    if (f.defId === "f_late_bloomer") stats.hp = Math.round(stats.hp * 1.38);
    if (f.defId === "f_blood_pact") stats.power = Math.round(stats.power * 1.32);
  }

  if (hasFlawEmpower && activeFlaws.length > 0) {
    stats.power += activeFlaws.length * 12;
    stats.hp = Math.round(stats.hp * (1 + activeFlaws.length * 0.12));
  }

  // Sanity clamps
  stats.speed = Math.max(22, stats.speed);
  stats.resist = Math.max(0, Math.min(75, stats.resist));
  stats.interceptionBonus = Math.max(0, Math.min(50, stats.interceptionBonus));
  stats.percee = Math.max(0, Math.min(100, stats.percee));

  return {
    hero,
    stats,
    revealedCount: hero.weapon.pixels.filter((p) => p.revealed).length,
    totalPixels: hero.weapon.pixels.length,
    activeMasters,
    activeBrights,
    activeFlaws,
    activeSynergies: hero.weapon.activeSynergies,
    dominantColor: hero.weapon.dominantColor,
  };
}

export interface ChemistryLink {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromCellId: string;
  toCellIds: string[];
  kind: "feed_same" | "feed_cross" | "corrupt";
  color: ColorFamily;
}

export interface PixelInspection {
  cell: PixelCell;
  ownStats: Partial<BaseStats>;
  feeds: Array<{
    kind: "master" | "brillant";
    name: string;
    color: CoreColorFamily;
    sameColor: boolean;
    bonusLabel: string;
    targetCellIds: string[];
    toX: number;
    toY: number;
  }>;
  fedBy: Array<{
    cellId: string;
    x: number;
    y: number;
    color: CoreColorFamily;
    sameColor: boolean;
    bonusLabel: string;
  }>;
  corruptsMasters: Array<{
    groupId: string;
    name: string;
    corruptedName: string;
    cellIds: string[];
    toX: number;
    toY: number;
  }>;
  corruptedByFlaws: Array<{
    cellId: string;
    name: string;
    x: number;
    y: number;
  }>;
  isAutonomousMat: boolean;
  adjacentDormantSpecialsCount: number;
}

/**
 * Computes the EXACT chemistry links & stat contributions of a single pixel
 * so both the Canvas links and the UI Inspector show 100% transparent mechanics!
 */
export function inspectPixelChemistry(
  weapon: WeaponDna,
  cell: PixelCell
): PixelInspection {
  const cellMap = new Map<string, PixelCell>();
  for (const c of weapon.pixels) cellMap.set(coordKey(c.x, c.y), c);

  const ownStats =
    cell.kind === "mat"
      ? getMatPixelOwnStats(cell.color, weapon.densityMultiplier)
      : {};

  const feeds: PixelInspection["feeds"] = [];
  const fedBy: PixelInspection["fedBy"] = [];
  const corruptsMasters: PixelInspection["corruptsMasters"] = [];
  const corruptedByFlaws: PixelInspection["corruptedByFlaws"] = [];
  let adjacentDormantSpecialsCount = 0;

  if (cell.kind === "mat" && cell.revealed) {
    const seenMasters = new Set<string>();
    const neighbors = getOrthogonalNeighbors(cell.x, cell.y, cellMap);
    for (const n of neighbors) {
      if (!n.revealed) {
        if (n.kind === "master" || n.kind === "brillant") {
          adjacentDormantSpecialsCount++;
        }
        continue;
      }
      if (n.kind === "master" && n.masterGroupId && !seenMasters.has(n.masterGroupId)) {
        seenMasters.add(n.masterGroupId);
        const m = weapon.masterNodes.find((x) => x.groupId === n.masterGroupId);
        const def = getMasterDef(n.traitId);
        if (m && def) {
          const sameColor = cell.color === m.color;
          feeds.push({
            kind: "master",
            name: m.corruptedByFaille ? def.corruptedName : def.name,
            color: m.color,
            sameColor,
            bonusLabel: sameColor
              ? "+15% puissance (même couleur)"
              : "+6% résonance croisée",
            targetCellIds: m.cellIds,
            toX: m.anchorX + 0.5,
            toY: m.anchorY + 0.5,
          });
        }
      } else if (n.kind === "brillant") {
        const def = getBrightDef(n.traitId);
        if (def && cell.color === n.color) {
          feeds.push({
            kind: "brillant",
            name: def.name,
            color: def.color,
            sameColor: true,
            bonusLabel: "+12% puissance (même couleur)",
            targetCellIds: [n.id],
            toX: n.x,
            toY: n.y,
          });
        }
      }
    }
  } else if (cell.kind === "master" && cell.masterGroupId && cell.revealed) {
    const m = weapon.masterNodes.find((x) => x.groupId === cell.masterGroupId);
    if (m) {
      const seenMats = new Set<string>();
      const seenFlaws = new Set<string>();
      for (const cid of m.cellIds) {
        const gc = weapon.pixels.find((p) => p.id === cid);
        if (!gc) continue;
        for (const n of getOrthogonalNeighbors(gc.x, gc.y, cellMap)) {
          if (!n.revealed || n.masterGroupId === m.groupId) continue;
          if (n.kind === "mat" && !seenMats.has(n.id)) {
            seenMats.add(n.id);
            const same = n.color === m.color;
            fedBy.push({
              cellId: n.id,
              x: n.x,
              y: n.y,
              color: n.color as CoreColorFamily,
              sameColor: same,
              bonusLabel: same ? "+15%" : "+6% croisé",
            });
          } else if (n.kind === "faille" && !seenFlaws.has(n.id)) {
            seenFlaws.add(n.id);
            const fdef = getFlawDef(n.traitId);
            corruptedByFlaws.push({
              cellId: n.id,
              name: fdef?.name ?? "Faille",
              x: n.x,
              y: n.y,
            });
          }
        }
      }
    }
  } else if (cell.kind === "brillant" && cell.revealed) {
    for (const n of getOrthogonalNeighbors(cell.x, cell.y, cellMap)) {
      if (n.revealed && n.kind === "mat" && n.color === cell.color) {
        fedBy.push({
          cellId: n.id,
          x: n.x,
          y: n.y,
          color: n.color as CoreColorFamily,
          sameColor: true,
          bonusLabel: "+12%",
        });
      }
    }
  } else if (cell.kind === "faille" && cell.revealed) {
    const seenMasters = new Set<string>();
    for (const n of getOrthogonalNeighbors(cell.x, cell.y, cellMap)) {
      if (n.revealed && n.kind === "master" && n.masterGroupId && !seenMasters.has(n.masterGroupId)) {
        seenMasters.add(n.masterGroupId);
        const m = weapon.masterNodes.find((x) => x.groupId === n.masterGroupId);
        const def = getMasterDef(n.traitId);
        if (m && def) {
          corruptsMasters.push({
            groupId: m.groupId,
            name: def.name,
            corruptedName: def.corruptedName,
            cellIds: m.cellIds,
            toX: m.anchorX + 0.5,
            toY: m.anchorY + 0.5,
          });
        }
      }
    }
  }

  return {
    cell,
    ownStats,
    feeds,
    fedBy,
    corruptsMasters,
    corruptedByFlaws,
    isAutonomousMat: cell.kind === "mat" && feeds.length === 0,
    adjacentDormantSpecialsCount,
  };
}

/**
 * Returns ALL active feeding & corruption links on the weapon for canvas circuit rendering!
 */
export function getAllChemistryLinks(weapon: WeaponDna): ChemistryLink[] {
  const links: ChemistryLink[] = [];
  for (const c of weapon.pixels) {
    if (!c.revealed) continue;
    if (c.kind === "mat") {
      const info = inspectPixelChemistry(weapon, c);
      for (const f of info.feeds) {
        links.push({
          fromX: c.x,
          fromY: c.y,
          toX: f.toX,
          toY: f.toY,
          fromCellId: c.id,
          toCellIds: f.targetCellIds,
          kind: f.sameColor ? "feed_same" : "feed_cross",
          color: c.color,
        });
      }
    } else if (c.kind === "faille") {
      const info = inspectPixelChemistry(weapon, c);
      for (const m of info.corruptsMasters) {
        links.push({
          fromX: c.x,
          fromY: c.y,
          toX: m.toX,
          toY: m.toY,
          fromCellId: c.id,
          toCellIds: m.cellIds,
          kind: "corrupt",
          color: "faille",
        });
      }
    }
  }
  return links;
}

export interface MatColorSummary {
  color: CoreColorFamily;
  totalCount: number;
  feedingCount: number;
  autonomousCount: number;
  stats: Partial<BaseStats>;
}

/**
 * Summarizes every revealed Pixel Mat by color: count, feeding vs autonomous, and exact summed stats!
 */
export function getMatColorBreakdown(weapon: WeaponDna): MatColorSummary[] {
  const map = new Map<CoreColorFamily, MatColorSummary>();
  for (const p of weapon.pixels) {
    if (!p.revealed || p.kind !== "mat" || p.color === "faille") continue;
    const col = p.color as CoreColorFamily;
    let entry = map.get(col);
    if (!entry) {
      entry = {
        color: col,
        totalCount: 0,
        feedingCount: 0,
        autonomousCount: 0,
        stats: {},
      };
      map.set(col, entry);
    }
    entry.totalCount += 1;
    const info = inspectPixelChemistry(weapon, p);
    if (info.feeds.length > 0) entry.feedingCount += 1;
    else entry.autonomousCount += 1;

    for (const [k, v] of Object.entries(info.ownStats)) {
      const key = k as keyof BaseStats;
      entry.stats[key] = (entry.stats[key] ?? 0) + (v ?? 0);
    }
  }
  return [...map.values()].sort((a, b) => b.totalCount - a.totalCount);
}

export function describeFlaw(defId: string): string {
  const f = getFlawDef(defId);
  return f ? `${f.shortDesc} ${f.compensationDesc}` : "";
}

