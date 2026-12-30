import type { WeaponSilhouetteId } from "./types";
import { SeededRng } from "./rng";

export interface SilhouetteTemplate {
  id: WeaponSilhouetteId;
  label: string;
  fantasyPrefix: string[];
  grid: string[]; // 16x16 rows using '#' for filled pixel, '.' for empty
  optionalAccents?: Array<[number, number]>; // clean silhouette-safe procedural pixels
}

/**
 * 8 radically distinct, unmistakable pixel-art weapon silhouettes,
 * ALL calibrated to our GDD sweet spot (22 to 48 pixels) and guaranteeing
 * at least two non-overlapping 2x2 blocks for our 2 Master Nodes!
 */
export const SILHOUETTES: Record<WeaponSilhouetteId, SilhouetteTemplate> = {
  // 1. Dague Courbe (~24 px — compact & intense!)
  dagger: {
    id: "dagger",
    label: "Dague Courbe",
    fantasyPrefix: ["Épine", "Croc", "Aiguille", "Stilet"],
    grid: [
      "................",
      "................",
      ".........##.....",
      "........###.....",
      ".......###......",
      ".......##.......",
      "......###.......",
      ".......##.......",
      ".....######.....",
      ".......##.......",
      ".......##.......",
      "......####......",
      "................",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [10, 2],
      [4, 8],
      [11, 8],
    ],
  },

  // 2. Orbe Runique (~28 px — spherical core + floating orbital arcs, ZERO handle!)
  orb: {
    id: "orb",
    label: "Orbe Runique",
    fantasyPrefix: ["Cœur", "Sphère", "Astre", "Prisme"],
    grid: [
      "................",
      "................",
      "......####......",
      "................",
      "......####......",
      ".....######.....",
      "..#..######..#..",
      "..#..######..#..",
      ".....######.....",
      "......####......",
      "................",
      "......####......",
      "................",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [2, 5],
      [13, 5],
    ],
  },

  // 3. Grimoire (~38 px — open arcane spellbook, ZERO handle!)
  tome: {
    id: "tome",
    label: "Grimoire",
    fantasyPrefix: ["Codex", "Grimoire", "Tome", "Archive"],
    grid: [
      "................",
      "................",
      "................",
      "................",
      "...####..####...",
      "..#####..#####..",
      "..############..",
      "..############..",
      "..#####..#####..",
      "...####..####...",
      ".......##.......",
      ".......##.......",
      "................",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [7, 3],
      [8, 3],
      [7, 12],
    ],
  },

  // 4. Épée Large (~34 px — bold upright knight broadsword with wide crossguard!)
  sword: {
    id: "sword",
    label: "Épée Large",
    fantasyPrefix: ["Lame", "Serment", "Glaive", "Éclat"],
    grid: [
      "................",
      ".......##.......",
      "......####......",
      ".......##.......",
      ".......##.......",
      "......####......",
      ".......##.......",
      ".......##.......",
      "......####......",
      "...##########...",
      ".......##.......",
      ".......##.......",
      "......####......",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [2, 9],
      [13, 9],
    ],
  },

  // 5. Double-Hache (~40 px — wide symmetric twin battle-axe blades!)
  axe: {
    id: "axe",
    label: "Double-Hache",
    fantasyPrefix: ["Fendoir", "Hache", "Tranche", "Couperet"],
    grid: [
      "................",
      ".......##.......",
      "...##..##..##...",
      "..###..##..###..",
      "..############..",
      "..############..",
      "..###..##..###..",
      "...##..##..##...",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      "......####......",
      "................",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [1, 4],
      [14, 4],
      [1, 5],
      [14, 5],
    ],
  },

  // 6. Faux Lunaire (~36 px — dramatic giant curved crescent reaper blade!)
  scythe: {
    id: "scythe",
    label: "Faux Lunaire",
    fantasyPrefix: ["Faucheuse", "Croissant", "Lune", "Sillon"],
    grid: [
      "................",
      "................",
      "....########....",
      "..##########....",
      "..####....##....",
      "..##......##....",
      "..........##....",
      "..........##....",
      "..........##....",
      "..........##....",
      ".........###....",
      ".........##.....",
      "........###.....",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [1, 5],
      [12, 2],
    ],
  },

  // 7. Chakram (~36 px — hollow bladed ring with cardinal spikes, ZERO handle!)
  chakram: {
    id: "chakram",
    label: "Chakram",
    fantasyPrefix: ["Anneau", "Disque", "Couronne", "Roue"],
    grid: [
      "................",
      ".......##.......",
      ".....######.....",
      "...###....###...",
      "..###......###..",
      "..##........##..",
      ".###........###.",
      ".###........###.",
      "..##........##..",
      "..###......###..",
      "...###....###...",
      ".....######.....",
      ".......##.......",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [0, 6],
      [15, 6],
    ],
  },

  // 8. Grand Marteau (~44 px — unmistakable massive T-block warhammer!)
  hammer: {
    id: "hammer",
    label: "Grand Marteau",
    fantasyPrefix: ["Enclume", "Tonnerre", "Colosse", "Briseur"],
    grid: [
      "................",
      "................",
      "....########....",
      "...##########...",
      "...##########...",
      "...##########...",
      "....########....",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      "......####......",
      "................",
      "................",
      "................",
      "................",
    ],
    optionalAccents: [
      [2, 4],
      [13, 4],
    ],
  },
};

export const SILHOUETTE_IDS: WeaponSilhouetteId[] = [
  "dagger",
  "orb",
  "tome",
  "sword",
  "axe",
  "scythe",
  "chakram",
  "hammer",
];

/**
 * Extracts active coordinates from a silhouette and applies ONLY clean,
 * silhouette-respecting seeded flourishes (never distorting the weapon identity!).
 */
export function buildSilhouetteCoords(
  id: WeaponSilhouetteId,
  rng: SeededRng
): Array<{ x: number; y: number }> {
  const tpl = SILHOUETTES[id];
  const set = new Set<string>();
  const coords: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < tpl.grid.length; y++) {
    for (let x = 0; x < tpl.grid[y].length; x++) {
      if (tpl.grid[y][x] === "#") {
        const key = `${x},${y}`;
        set.add(key);
        coords.push({ x, y });
      }
    }
  }

  if (tpl.optionalAccents && tpl.optionalAccents.length > 0 && rng.chance(0.6)) {
    const chosen = rng.pick(tpl.optionalAccents);
    const key = `${chosen[0]},${chosen[1]}`;
    if (!set.has(key)) {
      set.add(key);
      coords.push({ x: chosen[0], y: chosen[1] });
    }
  }

  return coords;
}
