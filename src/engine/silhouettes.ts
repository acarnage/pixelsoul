import type { WeaponSilhouetteId } from "./types";
import { SeededRng } from "./rng";

export interface SilhouetteTemplate {
  id: WeaponSilhouetteId;
  label: string;
  archetypeTag: string; // Thematic weapon family shown in UI
  fantasyPrefix: string[];
  grid: string[]; // 16x16 rows using '#' for filled pixel, '.' for empty
  optionalAccents?: Array<[number, number]>;
}

/**
 * 9 radically distinct pixel-art weapon silhouettes with clear thematic identities:
 * - Agile / Blades: Dague Courbe, Épée Large, Faux Lunaire, Chakram
 * - Heavy / Martial: Double-Hache, Grand Marteau
 * - Arcane / Mystic: Bâton Runique, Orbe Runique, Grimoire
 */
export const SILHOUETTES: Record<WeaponSilhouetteId, SilhouetteTemplate> = {
  dagger: {
    id: "dagger",
    label: "Dague Courbe",
    archetypeTag: "Agile · Lame & Poison",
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

  orb: {
    id: "orb",
    label: "Orbe Runique",
    archetypeTag: "Mystique · Auras & Tempo",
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

  tome: {
    id: "tome",
    label: "Grimoire",
    archetypeTag: "Occulte · Sorts & Malédictions",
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

  staff: {
    id: "staff",
    label: "Bâton Runique",
    archetypeTag: "Arcanique · Élémentaire & Soutien",
    fantasyPrefix: ["Sceptre", "Rameau", "Crosse", "Bâton"],
    grid: [
      "................",
      ".....##..##.....",
      "....########....",
      "....########....",
      ".....######.....",
      "......####......",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      ".......##.......",
      "......####......",
      "................",
      "................",
    ],
    optionalAccents: [
      [7, 0],
      [8, 0],
      [3, 2],
      [12, 2],
    ],
  },

  sword: {
    id: "sword",
    label: "Épée Large",
    archetypeTag: "Chevalier · Lames & Garde",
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

  axe: {
    id: "axe",
    label: "Double-Hache",
    archetypeTag: "Brutale · Fureur & Orage",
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

  scythe: {
    id: "scythe",
    label: "Faux Lunaire",
    archetypeTag: "Faucheuse · Exécution & Ombre",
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

  chakram: {
    id: "chakram",
    label: "Chakram",
    archetypeTag: "Agile · Tempo & Ricochet",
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

  hammer: {
    id: "hammer",
    label: "Grand Marteau",
    archetypeTag: "Lourde · Bastion & Tonnerre",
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
  "sword",
  "axe",
  "hammer",
  "scythe",
  "chakram",
  "staff",
  "orb",
  "tome",
];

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
