import type { WeaponSilhouetteId } from "./types";
import { SeededRng } from "./rng";

export interface SilhouetteTemplate {
  id: WeaponSilhouetteId;
  label: string;
  fantasyPrefix: string[];
  grid: string[]; // 16x16 rows using '#' for filled pixel, '.' for empty
}

/**
 * Every template guarantees at least two non-overlapping 2x2 blocks so the
 * strict equity invariant (exactly 2 Master Nodes 2x2) is always satisfied.
 */
export const SILHOUETTES: Record<WeaponSilhouetteId, SilhouetteTemplate> = {
  // ~22 pixels — compact & intense!
  dagger: {
    id: "dagger",
    label: "Dague",
    fantasyPrefix: ["Épine", "Croc", "Aiguille", "Stilet"],
    grid: [
      "................",
      "................",
      "..........##....",
      ".........###....",
      "........###.....",
      ".......###......",
      "......###.......",
      ".....###........",
      "....###.........",
      "....##..........",
      "...##...........",
      "..##............",
      "................",
      "................",
      "................",
      "................",
    ],
  },
  // ~26 pixels — compact mystic orb!
  orb: {
    id: "orb",
    label: "Orbe",
    fantasyPrefix: ["Cœur", "Sphère", "Astre", "Prisme"],
    grid: [
      "................",
      "................",
      "................",
      "......####......",
      ".....######.....",
      "....########....",
      "....########....",
      "....########....",
      ".....######.....",
      "......####......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
  },
  // ~34 pixels — balanced iconic sword
  sword: {
    id: "sword",
    label: "Épée",
    fantasyPrefix: ["Lame", "Serment", "Éclat", "Glaive"],
    grid: [
      "................",
      "............##..",
      "...........###..",
      "..........###...",
      ".........###....",
      "........###.....",
      ".......###......",
      "......###.......",
      "...#.###........",
      "....####........",
      "....###.#.......",
      "...###..........",
      "..###...........",
      "..##............",
      "................",
      "................",
    ],
  },
  // ~38 pixels — curved scythe
  scythe: {
    id: "scythe",
    label: "Faux",
    fantasyPrefix: ["Faucheuse", "Croissant", "Lune", "Sillon"],
    grid: [
      "................",
      ".....######.....",
      "....########....",
      "...###....###...",
      "..##.......##...",
      "..........##....",
      ".........##.....",
      "........##......",
      ".......##.......",
      "......##........",
      ".....##.........",
      "....##..........",
      "...##...........",
      "..##............",
      "................",
      "................",
    ],
  },
  // ~40 pixels — arcane staff with crystal head
  staff: {
    id: "staff",
    label: "Bâton",
    fantasyPrefix: ["Sceptre", "Rameau", "Crosse", "Pilier"],
    grid: [
      "................",
      ".........####...",
      "........######..",
      "........######..",
      "........######..",
      ".........####...",
      "........##......",
      ".......##.......",
      "......##........",
      ".....##.........",
      "....##..........",
      "...##...........",
      "..##............",
      "..#.............",
      "................",
      "................",
    ],
  },
  // ~46 pixels — heavy massive warhammer
  hammer: {
    id: "hammer",
    label: "Grand Marteau",
    fantasyPrefix: ["Enclume", "Tonnerre", "Colosse", "Briseur"],
    grid: [
      "................",
      ".......#####....",
      "......#######...",
      "......#######...",
      "......#######...",
      ".......#####....",
      "........###.....",
      ".......##.......",
      "......##........",
      ".....##.........",
      "....##..........",
      "...##...........",
      "..###...........",
      "..##............",
      "................",
      "................",
    ],
  },
};

export const SILHOUETTE_IDS: WeaponSilhouetteId[] = [
  "dagger",
  "orb",
  "sword",
  "scythe",
  "staff",
  "hammer",
];

/**
 * Extracts active coordinates from a silhouette and applies tiny seeded
 * procedural flourishes (1-2 pixels) while preserving connectivity.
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

  // Add 1-2 organic procedural flourishes on the rim so every weapon silhouette feels personal
  const flourishCount = rng.int(1, 2);
  for (let f = 0; f < flourishCount; f++) {
    const base = rng.pick(coords);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const [dx, dy] = rng.pick(dirs);
    const nx = base.x + dx;
    const ny = base.y + dy;
    const key = `${nx},${ny}`;
    if (nx >= 1 && nx <= 14 && ny >= 1 && ny <= 14 && !set.has(key)) {
      set.add(key);
      coords.push({ x: nx, y: ny });
    }
  }

  return coords;
}
