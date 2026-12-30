import { simulateBattle } from "./combat";
import { CATALYST_CATALOG } from "./dnaCatalog";
import { SeededRng } from "./rng";
import type {
  DailyOrder,
  Guild,
  HeroBuild,
  MapTile,
  OfficerMarker,
  PositionSlot,
  TickReport,
  TileBattleReport,
} from "./types";
import { generateWeapon, revealAllPixels } from "./weaponGen";

export interface WorldMapState {
  seasonNumber: number;
  day: number; // 1..30
  size: number; // adaptive square grid (e.g. 10, 12, 16)
  tiles: MapTile[][];
  guilds: Guild[];
  playerGuildId: string;
  orders: DailyOrder[]; // current day pending orders (bots + player)
  officerMarkers: OfficerMarker[];
  history: TickReport[];
}

const BOT_NAMES = [
  "Kaelen", "Lyra", "Tarek", "Sora", "Vex", "Nym",
  "Orin", "Zeph", "Mireille", "Dax", "Elowen", "Ronan",
  "Bram", "Kira", "Sybil", "Joren", "Thalia", "Varek",
  "Yael", "Garrick", "Nyx", "Alric", "Fiora", "Caspian",
];

function createBotHero(
  seed: number,
  id: string,
  name: string,
  guildId: string,
  level: number,
  revealRatio: number
): HeroBuild {
  const rng = new SeededRng(seed);
  const weapon = generateWeapon(seed);
  if (revealRatio >= 1) {
    revealAllPixels(weapon);
  } else {
    const targetCount = Math.max(3, Math.floor(weapon.pixels.length * revealRatio));
    let safety = 0;
    while (
      weapon.pixels.filter((p) => p.revealed).length < targetCount &&
      safety < 80
    ) {
      safety++;
      const unrev = weapon.pixels.filter((p) => !p.revealed);
      if (!unrev.length) break;
      rng.pick(unrev).revealed = true;
    }
  }

  const armors = CATALYST_CATALOG.filter((i) => i.slot === "armor");
  const boots = CATALYST_CATALOG.filter((i) => i.slot === "boots");
  const r1 = CATALYST_CATALOG.filter((i) => i.slot === "relic1");
  const r2 = CATALYST_CATALOG.filter((i) => i.slot === "relic2");

  const pos: PositionSlot =
    weapon.dominantColor === "eclat" || weapon.dominantColor === "seve"
      ? "front"
      : weapon.dominantColor === "givre" || weapon.dominantColor === "venin"
      ? "back"
      : "mid";

  const focus: PositionSlot =
    weapon.dominantColor === "givre" || weapon.dominantColor === "venin"
      ? "back"
      : rng.pick(["front", "mid", "back"]);

  return {
    id,
    name,
    guildId,
    level,
    weapon,
    equipment: {
      armor: rng.pick(armors),
      boots: rng.pick(boots),
      relic1: rng.pick(r1),
      relic2: rng.pick(r2),
    },
    position: pos,
    focus,
  };
}

export function createWorldMap(
  size: number,
  playerHero: HeroBuild,
  seed: number,
  seasonNumber = 1
): WorldMapState {
  const rng = new SeededRng(seed);

  // 4 Guilds (Player Guild + 3 Bot Guilds)
  const guildConfigs = [
    {
      id: "g_player",
      name: "Ordre des Pixels",
      tag: "PXL",
      color: "#38a5f2",
      darkColor: "#143d63",
      isPlayerGuild: true,
      corner: [0, 0] as [number, number],
    },
    {
      id: "g_braise",
      name: "Cendre Pourpre",
      tag: "CND",
      color: "#e8452c",
      darkColor: "#5e1810",
      isPlayerGuild: false,
      corner: [size - 1, 0] as [number, number],
    },
    {
      id: "g_seve",
      name: "Racine d'Émeraude",
      tag: "RCN",
      color: "#34c759",
      darkColor: "#144d23",
      isPlayerGuild: false,
      corner: [0, size - 1] as [number, number],
    },
    {
      id: "g_venin",
      name: "Conclave d'Ombre",
      tag: "OMB",
      color: "#a84bf5",
      darkColor: "#401866",
      isPlayerGuild: false,
      corner: [size - 1, size - 1] as [number, number],
    },
  ];

  let nameCursor = 0;
  const guilds: Guild[] = guildConfigs.map((cfg, gIdx) => {
    const members: HeroBuild[] = [];
    if (cfg.isPlayerGuild) {
      playerHero.guildId = cfg.id;
      members.push(playerHero);
    }
    const botCount = cfg.isPlayerGuild ? 8 : 9;
    for (let i = 0; i < botCount; i++) {
      const bName = BOT_NAMES[nameCursor % BOT_NAMES.length];
      nameCursor++;
      members.push(
        createBotHero(
          seed + gIdx * 1000 + i * 37 + 11,
          `bot_${cfg.id}_${i}`,
          `${bName}`,
          cfg.id,
          playerHero.level,
          0.45
        )
      );
    }
    return {
      id: cfg.id,
      name: cfg.name,
      tag: cfg.tag,
      color: cfg.color,
      darkColor: cfg.darkColor,
      isPlayerGuild: cfg.isPlayerGuild,
      alliedGuildIds: [],
      score: 0,
      members,
    };
  });

  // Build adaptive square grid
  const tiles: MapTile[][] = [];
  const mid = Math.floor(size / 2);

  for (let y = 0; y < size; y++) {
    const row: MapTile[] = [];
    for (let x = 0; x < size; x++) {
      let strategicType: MapTile["strategicType"] = "normal";
      let dailyPoints = 1;
      let closingBonus = 5;

      // Central Core (2x2 center for even sizes, 1x1 for odd)
      const isCore =
        (size % 2 === 0 && (x === mid || x === mid - 1) && (y === mid || y === mid - 1)) ||
        (size % 2 === 1 && x === mid && y === mid);

      if (isCore) {
        strategicType = "core";
        dailyPoints = 8;
        closingBonus = 45;
      } else if (
        (x === 2 && y === mid) ||
        (x === size - 3 && y === mid) ||
        (x === mid && y === 2) ||
        (x === mid && y === size - 3)
      ) {
        strategicType = "bastion";
        dailyPoints = 5;
        closingBonus = 25;
      } else if (
        (x === 3 && y === 3) ||
        (x === size - 4 && y === 3) ||
        (x === 3 && y === size - 4) ||
        (x === size - 4 && y === size - 4)
      ) {
        strategicType = "shrine";
        dailyPoints = 3;
        closingBonus = 15;
      }

      row.push({
        x,
        y,
        ownerGuildId: null,
        strategicType,
        dailyPoints,
        closingBonus,
        lastCapturedDay: 0,
      });
    }
    tiles.push(row);
  }

  // Assign 2x2 starting territories in the 4 corners
  for (const cfg of guildConfigs) {
    const [cx, cy] = cfg.corner;
    const dx = cx === 0 ? 1 : -1;
    const dy = cy === 0 ? 1 : -1;
    for (const [ox, oy] of [
      [0, 0],
      [dx, 0],
      [0, dy],
      [dx, dy],
    ]) {
      tiles[cy + oy][cx + ox].ownerGuildId = cfg.id;
    }
  }

  const state: WorldMapState = {
    seasonNumber,
    day: 1,
    size,
    tiles,
    guilds,
    playerGuildId: "g_player",
    orders: [],
    officerMarkers: [
      { tileX: 2, tileY: 0, kind: "attack", label: "Expansion Nord" },
      { tileX: 1, tileY: 1, kind: "defend", label: "Verrou Centre" },
    ],
    history: [],
  };

  // Pre-seed bot daily orders for Day 1 so War Signals are visible live!
  generateBotDailyOrders(state, rng);
  return state;
}

export function getAdjacentTiles(state: WorldMapState, x: number, y: number): MapTile[] {
  const out: MapTile[] = [];
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < state.size && ny >= 0 && ny < state.size) {
      out.push(state.tiles[ny][nx]);
    }
  }
  return out;
}

/**
 * Checks whether a guild can legally attack tile (x,y):
 * - Not owned by self
 * - Not owned by a Non-Aggression Ally
 * - Orthogonally adjacent to at least one tile owned by the guild
 */
export function canGuildAttackTile(
  state: WorldMapState,
  guildId: string,
  x: number,
  y: number
): boolean {
  const tile = state.tiles[y]?.[x];
  if (!tile) return false;
  if (tile.ownerGuildId === guildId) return false;
  const guild = state.guilds.find((g) => g.id === guildId);
  if (!guild) return false;
  if (tile.ownerGuildId && guild.alliedGuildIds.includes(tile.ownerGuildId)) {
    return false;
  }
  return getAdjacentTiles(state, x, y).some((n) => n.ownerGuildId === guildId);
}

/**
 * Computes Fog-of-War War Signals per tile (visible live until 21h Tick!):
 * Shows whether Attack or Defense activity exists WITHOUT revealing counts (1-3)
 * or enemy identities!
 */
export function getTileWarSignals(
  state: WorldMapState,
  x: number,
  y: number
): {
  hasAttackSignal: boolean;
  hasDefenseSignal: boolean;
  allyAttackCount: number;
  allyDefenseCount: number;
  playerOrder?: DailyOrder;
} {
  const tileOrders = state.orders.filter((o) => o.tileX === x && o.tileY === y);
  const hasAttackSignal = tileOrders.some((o) => o.type === "attack");
  const hasDefenseSignal = tileOrders.some((o) => o.type === "defend");
  const allyAttackCount = tileOrders.filter(
    (o) => o.type === "attack" && o.guildId === state.playerGuildId
  ).length;
  const allyDefenseCount = tileOrders.filter(
    (o) => o.type === "defend" && o.guildId === state.playerGuildId
  ).length;
  const playerOrder = tileOrders.find((o) => o.heroId === "hero_player");

  return {
    hasAttackSignal,
    hasDefenseSignal,
    allyAttackCount,
    allyDefenseCount,
    playerOrder,
  };
}

/**
 * Places (or replaces) the player's single daily War Order (max 3 guild members per tile/side).
 */
export function setPlayerDailyOrder(
  state: WorldMapState,
  playerHero: HeroBuild,
  x: number,
  y: number
): { ok: boolean; message: string } {
  const tile = state.tiles[y]?.[x];
  if (!tile) return { ok: false, message: "Pixel hors carte." };

  const guildId = state.playerGuildId;
  const isOwn = tile.ownerGuildId === guildId;

  if (!isOwn && !canGuildAttackTile(state, guildId, x, y)) {
    const guild = state.guilds.find((g) => g.id === guildId);
    if (tile.ownerGuildId && guild?.alliedGuildIds.includes(tile.ownerGuildId)) {
      return {
        ok: false,
        message: "Pacte de non-agression actif avec cette guilde alliée !",
      };
    }
    return {
      ok: false,
      message: "Conquête par adjacence : ce pixel doit toucher votre territoire.",
    };
  }

  const type: "attack" | "defend" = isOwn ? "defend" : "attack";

  // Remove player's previous order for today
  state.orders = state.orders.filter((o) => o.heroId !== playerHero.id);

  // Check 3-player cap for player's guild on this tile/side (bump a bot if full so player always has priority!)
  const sameSide = state.orders.filter(
    (o) =>
      o.guildId === guildId &&
      o.tileX === x &&
      o.tileY === y &&
      o.type === type
  );
  if (sameSide.length >= 3) {
    const botToMove = sameSide.find((o) => o.heroId !== playerHero.id);
    if (botToMove) {
      state.orders = state.orders.filter((o) => o !== botToMove);
    }
  }

  state.orders.push({
    heroId: playerHero.id,
    guildId,
    type,
    tileX: x,
    tileY: y,
    position: playerHero.position,
    focus: playerHero.focus,
  });

  return {
    ok: true,
    message:
      type === "attack"
        ? `Ordre d'ATTAQUE posé sur (${x}, ${y}) pour le Tick de 21h !`
        : `Ordre de DÉFENSE posé sur (${x}, ${y}) pour le Tick de 21h !`,
  };
}

/**
 * Generates realistic bot guild orders (including player's AI guildmates) so the map feels alive.
 */
export function generateBotDailyOrders(state: WorldMapState, rng: SeededRng): void {
  // Keep only player's manual order if already set
  state.orders = state.orders.filter((o) => o.heroId === "hero_player");

  for (const guild of state.guilds) {
    const bots = guild.members.filter((m) => m.id !== "hero_player");
    // Sync bot level & reveal progression with day
    const revealTarget = Math.min(1, 0.2 + state.day * 0.055);
    for (const b of bots) {
      b.level = Math.max(b.level, 1 + Math.floor(state.day * 0.9));
      const desired = Math.floor(b.weapon.pixels.length * revealTarget);
      let current = b.weapon.pixels.filter((p) => p.revealed).length;
      for (const p of b.weapon.pixels) {
        if (current >= desired) break;
        if (!p.revealed) {
          p.revealed = true;
          current++;
        }
      }
    }

    // Collect legal attack targets (prioritize strategic & center pixels!)
    const attackTargets: MapTile[] = [];
    const ownBorderTiles: MapTile[] = [];

    for (let y = 0; y < state.size; y++) {
      for (let x = 0; x < state.size; x++) {
        const t = state.tiles[y][x];
        if (canGuildAttackTile(state, guild.id, x, y)) {
          attackTargets.push(t);
        } else if (
          t.ownerGuildId === guild.id &&
          getAdjacentTiles(state, x, y).some(
            (n) =>
              n.ownerGuildId !== guild.id &&
              (!n.ownerGuildId || !guild.alliedGuildIds.includes(n.ownerGuildId))
          )
        ) {
          ownBorderTiles.push(t);
        }
      }
    }

    const mid = state.size / 2;
    attackTargets.sort(
      (a, b) =>
        b.dailyPoints - a.dailyPoints ||
        Math.hypot(a.x - mid, a.y - mid) - Math.hypot(b.x - mid, b.y - mid)
    );
    ownBorderTiles.sort((a, b) => b.dailyPoints - a.dailyPoints);

    // Split bots into 2-3 squads of 2-3 heroes (1-2 Attack squads, 1 Defense squad)
    const shuffledBots = rng.shuffle(bots);
    let idx = 0;

    const assignSquad = (tile: MapTile, type: "attack" | "defend", count: number) => {
      const slots: PositionSlot[] = ["front", "mid", "back"];
      for (let k = 0; k < count && idx < shuffledBots.length; k++) {
        const hero = shuffledBots[idx++];
        hero.position = slots[k % 3];
        state.orders.push({
          heroId: hero.id,
          guildId: guild.id,
          type,
          tileX: tile.x,
          tileY: tile.y,
          position: hero.position,
          focus: hero.focus,
        });
      }
    };

    if (attackTargets.length > 0) {
      assignSquad(attackTargets[0], "attack", 3);
    }
    if (attackTargets.length > 1) {
      assignSquad(attackTargets[1], "attack", rng.int(2, 3));
    }
    if (ownBorderTiles.length > 0 && idx < shuffledBots.length) {
      assignSquad(ownBorderTiles[0], "defend", Math.min(3, shuffledBots.length - idx));
    }
  }
}

export function toggleNonAggressionPact(
  state: WorldMapState,
  targetGuildId: string
): boolean {
  const playerGuild = state.guilds.find((g) => g.id === state.playerGuildId);
  const targetGuild = state.guilds.find((g) => g.id === targetGuildId);
  if (!playerGuild || !targetGuild || targetGuild.id === playerGuild.id) return false;

  const alreadyAllied = playerGuild.alliedGuildIds.includes(targetGuildId);
  if (alreadyAllied) {
    playerGuild.alliedGuildIds = playerGuild.alliedGuildIds.filter(
      (id) => id !== targetGuildId
    );
    targetGuild.alliedGuildIds = targetGuild.alliedGuildIds.filter(
      (id) => id !== playerGuild.id
    );
    return false;
  } else {
    playerGuild.alliedGuildIds.push(targetGuildId);
    targetGuild.alliedGuildIds.push(playerGuild.id);
    // Cancel any conflicting orders between newly allied guilds
    state.orders = state.orders.filter((o) => {
      if (o.type !== "attack") return true;
      const tile = state.tiles[o.tileY][o.tileX];
      if (
        (o.guildId === playerGuild.id && tile.ownerGuildId === targetGuild.id) ||
        (o.guildId === targetGuild.id && tile.ownerGuildId === playerGuild.id)
      ) {
        return false;
      }
      return true;
    });
    return true;
  }
}

/**
 * Resolves the 21h00 Daily Server Tick!
 * - Multi-guild conflicts on the same pixel trigger a 3v3 Mini-Tournament!
 * - Awards daily points + Closing Bonus on Day 30!
 */
export function resolveDailyTick(
  state: WorldMapState,
  playerHero: HeroBuild
): TickReport {
  const rng = new SeededRng(state.seasonNumber * 10000 + state.day * 97 + 13);
  const heroById = new Map<string, HeroBuild>();
  heroById.set(playerHero.id, playerHero);
  for (const g of state.guilds) {
    for (const m of g.members) heroById.set(m.id, m);
  }

  // Group all orders by tile
  const tileGroups = new Map<string, DailyOrder[]>();
  for (const o of state.orders) {
    const k = `${o.tileX},${o.tileY}`;
    const list = tileGroups.get(k) ?? [];
    list.push(o);
    tileGroups.set(k, list);
  }

  const battles: TileBattleReport[] = [];

  for (const [, tileOrders] of tileGroups.entries()) {
    const { tileX, tileY } = tileOrders[0];
    const tile = state.tiles[tileY][tileX];
    const attacks = tileOrders.filter((o) => o.type === "attack");
    if (attacks.length === 0) continue; // No battle if nobody attacked!

    const previousOwnerId = tile.ownerGuildId;

    // Group attackers by guild (cap 3 per guild)
    const attackGuildMap = new Map<string, HeroBuild[]>();
    for (const a of attacks) {
      const hero = heroById.get(a.heroId);
      if (!hero) continue;
      const list = attackGuildMap.get(a.guildId) ?? [];
      if (list.length < 3) {
        list.push({ ...hero, position: a.position, focus: a.focus });
        attackGuildMap.set(a.guildId, list);
      }
    }

    const attackingGuildIds = rng.shuffle([...attackGuildMap.keys()]);
    const isMiniTournament = attackingGuildIds.length > 1;
    const rounds: TileBattleReport["rounds"] = [];

    // Step 1: Mini-Tournament among competing attackers if 2+ guilds attack the same pixel!
    let championGuildId = attackingGuildIds[0];
    let championSquad = attackGuildMap.get(championGuildId)!;

    for (let i = 1; i < attackingGuildIds.length; i++) {
      const challengerId = attackingGuildIds[i];
      const challengerSquad = attackGuildMap.get(challengerId)!;
      const res = simulateBattle(
        championSquad,
        challengerSquad,
        rng.int(1, 999999)
      );
      rounds.push({
        stage: `Mini-Tournoi (Assaut #${i})`,
        guildAId: championGuildId,
        guildBId: challengerId,
        result: res,
      });
      if (res.winner === "B") {
        championGuildId = challengerId;
        championSquad = challengerSquad;
      }
    }

    // Step 2: Champion Attacker vs Defense (or Neutral PvE Garrison)
    const defenseOrders = tileOrders.filter(
      (o) => o.type === "defend" && o.guildId === previousOwnerId
    );
    const defenders: HeroBuild[] = [];
    for (const d of defenseOrders.slice(0, 3)) {
      const hero = heroById.get(d.heroId);
      if (hero) defenders.push({ ...hero, position: d.position, focus: d.focus });
    }

    let newOwnerId = previousOwnerId;
    let summary = "";

    const champName =
      state.guilds.find((g) => g.id === championGuildId)?.tag ?? championGuildId;

    if (defenders.length === 0) {
      if (previousOwnerId === null && tile.strategicType !== "normal") {
        // Strategic neutral pixel guarded by a neutral Pixel Guardian
        const guardian = createBotHero(
          tileX * 131 + tileY * 97 + state.seasonNumber,
          `guard_${tileX}_${tileY}`,
          `Gardien (${tile.strategicType})`,
          "neutral",
          Math.max(2, playerHero.level),
          0.6
        );
        const res = simulateBattle(championSquad, [guardian], rng.int(1, 999999));
        rounds.push({
          stage: "Assaut contre Gardien Neutre",
          guildAId: championGuildId,
          guildBId: null,
          result: res,
        });
        if (res.winner === "A") {
          newOwnerId = championGuildId;
          summary = `[${champName}] terrasse le Gardien et capture (${tileX},${tileY}) !`;
        } else {
          summary = `Le Gardien de (${tileX},${tileY}) repousse [${champName}] !`;
        }
      } else {
        // Undefended tile captured directly!
        newOwnerId = championGuildId;
        summary = `[${champName}] capture (${tileX},${tileY}) sans résistance${
          isMiniTournament ? " après Mini-Tournoi" : ""
        } !`;
      }
    } else {
      const res = simulateBattle(championSquad, defenders, rng.int(1, 999999));
      rounds.push({
        stage: isMiniTournament ? "Finale contre la Défense" : "Bataille 3v3 de Pixel",
        guildAId: championGuildId,
        guildBId: previousOwnerId,
        result: res,
      });
      const defTag =
        state.guilds.find((g) => g.id === previousOwnerId)?.tag ?? "DEF";
      if (res.winner === "A") {
        newOwnerId = championGuildId;
        summary = `[${champName}] bat [${defTag}] et conquiert (${tileX},${tileY}) !`;
      } else {
        newOwnerId = previousOwnerId;
        summary = `[${defTag}] repousse [${champName}] et défend (${tileX},${tileY}) !`;
      }
    }

    if (newOwnerId !== previousOwnerId) {
      tile.ownerGuildId = newOwnerId;
      tile.lastCapturedDay = state.day;
    }

    battles.push({
      tileX,
      tileY,
      previousOwnerId,
      newOwnerId,
      isMiniTournament,
      rounds,
      summary,
    });
  }

  // Step 3: Daily Territory Points
  const scoreDeltas: Record<string, number> = {};
  for (const g of state.guilds) scoreDeltas[g.id] = 0;

  for (let y = 0; y < state.size; y++) {
    for (let x = 0; x < state.size; x++) {
      const tile = state.tiles[y][x];
      if (tile.ownerGuildId && scoreDeltas[tile.ownerGuildId] !== undefined) {
        scoreDeltas[tile.ownerGuildId] += tile.dailyPoints;
      }
    }
  }

  for (const g of state.guilds) {
    g.score += scoreDeltas[g.id] ?? 0;
  }

  // Step 4: Day 30 Closing Bonus!
  const isSeasonEnd = state.day >= 30;
  let closingBonuses: Record<string, number> | undefined;
  if (isSeasonEnd) {
    closingBonuses = {};
    for (const g of state.guilds) closingBonuses[g.id] = 0;
    for (let y = 0; y < state.size; y++) {
      for (let x = 0; x < state.size; x++) {
        const tile = state.tiles[y][x];
        if (tile.ownerGuildId && closingBonuses[tile.ownerGuildId] !== undefined) {
          closingBonuses[tile.ownerGuildId] += tile.closingBonus;
        }
      }
    }
    for (const g of state.guilds) {
      g.score += closingBonuses[g.id] ?? 0;
    }
  }

  const report: TickReport = {
    day: state.day,
    battles,
    scoreDeltas,
    isSeasonEnd,
    closingBonuses,
  };
  state.history.unshift(report);

  if (!isSeasonEnd) {
    state.day += 1;
    state.orders = [];
    generateBotDailyOrders(state, rng);
  } else {
    state.orders = [];
  }

  return report;
}
