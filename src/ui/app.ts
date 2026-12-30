import { simulateBattle } from "../engine/combat";
import {
  CATALYST_CATALOG,
  getBrightDef,
  getFlawDef,
  getMasterDef,
} from "../engine/dnaCatalog";
import { COLOR_META } from "../engine/palette";
import { SeededRng } from "../engine/rng";
import { SILHOUETTES, SILHOUETTE_IDS } from "../engine/silhouettes";
import type {
  BattleResult,
  CatalystItem,
  CatalystSlot,
  HeroBuild,
  MapTile,
  PixelCell,
  PositionSlot,
  WeaponDna,
  WeaponSilhouetteId,
} from "../engine/types";
import {
  evaluateHero,
  formatStatsInline,
  generateWeapon,
  getMatColorBreakdown,
  getRevealCost,
  getRevealablePixelIds,
  inspectPixelChemistry,
  mutatePixelRandomly,
  revealAllPixels,
  revealPixel,
} from "../engine/weaponGen";
import {
  type WorldMapState,
  canGuildAttackTile,
  createWorldMap,
  getTileWarSignals,
  resolveDailyTick,
  setPlayerDailyOrder,
  toggleNonAggressionPact,
} from "../engine/worldMap";
import {
  type BattleCanvasController,
  mountBattleCanvas,
} from "../render/battleCanvas";
import { type MapCanvasController, mountMapCanvas } from "../render/mapCanvas";
import {
  type WeaponCanvasController,
  drawMiniWeaponSprite,
  mountWeaponCanvas,
} from "../render/weaponCanvas";

interface PantheonEntry {
  season: number;
  weapon: WeaponDna;
  guildScore: number;
  winnerGuildName: string;
}

interface AppState {
  activeTab: "weapon" | "arena" | "map";
  season: number;
  player: HeroBuild;
  shards: number; // Éclats d'Éveil (reveal cost)
  mutagens: number; // Act 2 random pixel mutations
  forgeDust: number; // From dismantling unused catalysts
  pveLeftToday: number;
  inventory: CatalystItem[];
  weaponMode: "reveal" | "mutate";
  hoveredCell: PixelCell | null;
  pinnedCellId: string | null;
  showLinks: boolean;

  // Arena state
  arenaMode: "1v1" | "3v3";
  arenaSpeed: number;
  lastBattle: BattleResult | null;
  lastBattleTitle: string;

  // World Map state
  mapSize: number;
  worldMap: WorldMapState;
  selectedTile: { x: number; y: number };

  // Pantheon across seasons
  pantheon: PantheonEntry[];
}

const SLOT_LABELS: Record<CatalystSlot, string> = {
  armor: "Armure",
  boots: "Bottes / Acc.",
  relic1: "Relique I",
  relic2: "Relique II",
};

const POS_LABELS: Record<PositionSlot, string> = {
  front: "Avant",
  mid: "Milieu",
  back: "Arrière",
};

export function mountApp(root: HTMLElement): void {
  const initialSeed = Math.floor(Math.random() * 899999) + 100000;
  const starterWeapon = generateWeapon(initialSeed);
  const starterPlayer: HeroBuild = {
    id: "hero_player",
    name: "Toi",
    guildId: "g_player",
    level: 1,
    weapon: starterWeapon,
    equipment: {
      armor: CATALYST_CATALOG[0],
      boots: CATALYST_CATALOG[4],
    },
    position: "front",
    focus: "front",
  };

  const state: AppState = {
    activeTab: "weapon",
    season: 1,
    player: starterPlayer,
    shards: 95,
    mutagens: 3,
    forgeDust: 30,
    pveLeftToday: 5,
    inventory: [CATALYST_CATALOG[8], CATALYST_CATALOG[9], CATALYST_CATALOG[12]],
    weaponMode: "reveal",
    hoveredCell: null,
    pinnedCellId: null,
    showLinks: true,
    arenaMode: "3v3",
    arenaSpeed: 1,
    lastBattle: null,
    lastBattleTitle: "",
    mapSize: 12,
    worldMap: createWorldMap(12, starterPlayer, initialSeed + 77, 1),
    selectedTile: { x: 2, y: 0 },
    pantheon: [],
  };

  let weaponCtrl: WeaponCanvasController | null = null;
  let battleCtrl: BattleCanvasController | null = null;
  let mapCtrl: MapCanvasController | null = null;
  let toastTimer = 0;

  // Persistent toast node
  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  document.body.appendChild(toastEl);

  const notify = (msg: string) => {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 3200);
  };

  const unlockAchievement = (achId: string) => {
    const cell = state.player.weapon.pixels.find(
      (p) => p.achievementId === achId && !p.revealed
    );
    if (!cell) return;
    const res = revealPixel(state.player.weapon, cell.id);
    if (res.revealedCells.length > 0) {
      notify(
        `Haut Fait « ${cell.achievementLabel} » : un pixel caché s'éveille gratuitement !`
      );
      weaponCtrl?.triggerFxAtCell(cell, "sunburst", cell.color);
    }
  };

  const getPlayerGuild = () =>
    state.worldMap.guilds.find((g) => g.id === state.worldMap.playerGuildId)!;

  const isWeaponFullyRevealed = () =>
    state.player.weapon.pixels.every((p) => p.revealed);

  const isAct2 = () => state.worldMap.day >= 16 || isWeaponFullyRevealed();

  const cleanupCanvases = () => {
    weaponCtrl?.destroy();
    weaponCtrl = null;
    battleCtrl?.destroy();
    battleCtrl = null;
    mapCtrl?.destroy();
    mapCtrl = null;
  };

  const getInspectedCell = (): PixelCell | null => {
    if (state.hoveredCell) return state.hoveredCell;
    if (state.pinnedCellId) {
      return (
        state.player.weapon.pixels.find((p) => p.id === state.pinnedCellId) ??
        null
      );
    }
    return null;
  };

  const renderHoverHtml = (cell: PixelCell | null): string => {
    if (!cell) {
      const revealCost = getRevealCost(state.player.weapon);
      return state.weaponMode === "reveal"
        ? `<div style="color:var(--muted)">Survole ou <strong>clique un pixel révélé</strong> pour épingler son analyse et voir ses liens lumineux. Clique un <strong>pixel gris adjacent</strong> pour l'éveiller (${revealCost} Éclats).</div>`
        : `<div style="color:#ff9ce6"><strong>Mode Mutation (Acte 2) :</strong> Clique sur n'importe quel pixel révélé pour dépenser <strong>1 Mutagène</strong> et relancer sa nature de façon <strong>100 % aléatoire sans retour en arrière</strong> !</div>`;
    }

    const pinTag =
      state.pinnedCellId === cell.id && !state.hoveredCell
        ? `<span class="badge badge-gold">📌 ÉPINGLÉ</span>`
        : "";

    if (!cell.revealed) {
      const canRev = getRevealablePixelIds(state.player.weapon).has(cell.id);
      const cost = getRevealCost(state.player.weapon);
      const achNote = cell.achievementLabel
        ? `<div class="inspect-row feed">★ Haut Fait caché : « ${cell.achievementLabel} » (éveil gratuit)</div>`
        : "";
      return `
        <div><strong>Pixel Dormant (${cell.x}, ${cell.y})</strong></div>
        <div style="color:var(--muted)">${
          canRev
            ? `Adjacent à ton ADN éveillé — clique pour révéler (${cost} Éclats).`
            : "Encore hors de portée : révèle d'abord un pixel adjacent."
        }</div>
        ${achNote}
      `;
    }

    const meta = COLOR_META[cell.color];
    const info = inspectPixelChemistry(state.player.weapon, cell);

    if (cell.kind === "master") {
      const m = state.player.weapon.masterNodes.find(
        (x) => x.groupId === cell.masterGroupId
      );
      const def = getMasterDef(cell.traitId);
      const fedHtml =
        info.fedBy.length > 0
          ? `<div class="inspect-row feed">🔗 Nourri par <strong>${info.fedBy.length}</strong> pixel(s) Mat adjacent(s) : ${info.fedBy
              .map(
                (f) =>
                  `<span style="color:${COLOR_META[f.color].brightHex}">${COLOR_META[f.color].fantasy} (${f.bonusLabel})</span>`
              )
              .join(", ")} → <strong>×${m?.powerMultiplier ?? 1}</strong></div>`
          : `<div class="inspect-row auto">Aucun Pixel Mat révélé adjacent pour l'instant (×1.00).</div>`;
      const corruptHtml =
        info.corruptedByFlaws.length > 0
          ? `<div class="inspect-row corrupt">⚡ MUTÉ par Faille adjacente : <strong>${info.corruptedByFlaws
              .map((f) => f.name)
              .join(", ")}</strong></div>`
          : "";
      return `
        <div class="trait-head">
          <span><span class="swatch" style="background:${meta.hex}"></span>NŒUD MAÎTRE 2×2 — ${
        m?.corruptedByFaille ? def?.corruptedName : def?.name
      }</span>
          <span>${pinTag} <span class="badge">×${m?.powerMultiplier ?? 1}</span></span>
        </div>
        <div>${m?.corruptedByFaille ? def?.corruptedDesc : def?.shortDesc}</div>
        <div style="color:var(--gold);margin-top:2px">${def?.ultimateDesc ?? ""}</div>
        ${fedHtml}
        ${corruptHtml}
      `;
    }

    if (cell.kind === "brillant") {
      const b = state.player.weapon.brightTraits.find((x) => x.cellId === cell.id);
      const def = getBrightDef(cell.traitId);
      const fedHtml =
        info.fedBy.length > 0
          ? `<div class="inspect-row feed">🔗 Nourri par <strong>${info.fedBy.length}</strong> pixel(s) Mat ${meta.fantasy} (+12% chacun → <strong>×${b?.powerMultiplier ?? 1}</strong>)</div>`
          : `<div class="inspect-row auto">Aucun Pixel Mat ${meta.fantasy} adjacent (×1.00).</div>`;
      return `
        <div class="trait-head">
          <span><span class="swatch" style="background:${meta.brightHex}"></span>Pixel Brillant — ${def?.name} (${meta.fantasy})</span>
          ${pinTag}
        </div>
        <div>${def?.shortDesc ?? ""}</div>
        ${fedHtml}
      `;
    }

    if (cell.kind === "faille") {
      const def = getFlawDef(cell.traitId);
      const mutHtml =
        info.corruptsMasters.length > 0
          ? info.corruptsMasters
              .map(
                (cm) =>
                  `<div class="inspect-row corrupt">⚡ Mute le Nœud Maître adjacent « ${cm.name} » → <strong>« ${cm.corruptedName} »</strong> !</div>`
              )
              .join("")
          : `<div class="inspect-row auto">Faille isolée (ne touche aucun Nœud Maître 2×2 révélé).</div>`;
      return `
        <div class="trait-head">
          <span><span class="swatch" style="background:${meta.brightHex}"></span><strong style="color:#ff8be0">FAILLE — ${def?.name}</strong></span>
          ${pinTag}
        </div>
        <div>${def?.shortDesc ?? ""}</div>
        <div style="color:#9dffb2">${def?.compensationDesc ?? ""}</div>
        ${mutHtml}
      `;
    }

    // Pixel Mat (Base pixel) — crystal clear stats + feeding links OR autonomous role!
    const statsText = formatStatsInline(info.ownStats);
    const feedHtml =
      info.feeds.length > 0
        ? info.feeds
            .map(
              (f) =>
                `<div class="inspect-row feed">🔗 Nourrit ${
                  f.kind === "master" ? "Nœud Maître" : "Pixel Brillant"
                } <strong style="color:${COLOR_META[f.color].brightHex}">« ${f.name} »</strong> : <strong>${f.bonusLabel}</strong></div>`
            )
            .join("")
        : `<div class="inspect-row auto">◆ <strong>Pixel autonome</strong> : ne touche aucun Nœud/Brillant révélé autour → apporte 100 % de ses stats pures ci-dessus (cible idéale pour une Mutation en Acte 2).</div>`;

    return `
      <div class="trait-head">
        <span><span class="swatch" style="background:${meta.hex}"></span>Pixel de Base (Mat) — ${meta.fantasy}</span>
        <span>${pinTag} ${
      info.feeds.length > 0
        ? `<span class="badge badge-gold">🔗 NOURRICIER</span>`
        : `<span class="badge">◆ AUTONOME</span>`
    }</span>
      </div>
      <div class="inspect-row"><strong>Stats propres de ce pixel :</strong> <span class="mono" style="color:#fff">${statsText}</span> <span style="color:var(--muted)">(densité ×${state.player.weapon.densityMultiplier})</span></div>
      ${feedHtml}
    `;
  };

  const startNewSeason = (forcedSil?: WeaponSilhouetteId) => {
    // Archive current weapon into Pantheon before wiping clean!
    const sortedGuilds = [...state.worldMap.guilds].sort((a, b) => b.score - a.score);
    state.pantheon.unshift({
      season: state.season,
      weapon: structuredClone(state.player.weapon),
      guildScore: getPlayerGuild().score,
      winnerGuildName: sortedGuilds[0]?.name ?? "",
    });

    state.season += 1;
    const nextSeed = Math.floor(Math.random() * 899999) + 100000;
    state.player.level = 1;
    state.player.weapon = generateWeapon(nextSeed, forcedSil);
    state.player.equipment = {
      armor: CATALYST_CATALOG[0],
      boots: CATALYST_CATALOG[4],
    };
    state.shards = 95;
    state.mutagens = 3;
    state.forgeDust = 30;
    state.pveLeftToday = 5;
    state.weaponMode = "reveal";
    state.worldMap = createWorldMap(
      state.mapSize,
      state.player,
      nextSeed + 77,
      state.season
    );
    state.selectedTile = { x: 2, y: 0 };
    notify(
      `Saison ${state.season} lancée ! Ton ancienne arme entre au Panthéon — découvre ta nouvelle Arme-Pixel !`
    );
    render();
  };

  const runQuickPve = () => {
    if (state.pveLeftToday <= 0) {
      notify("Tes 5 combats PvE du jour sont terminés ! Passe au Tick de 21h sur la Carte pour avancer au lendemain.");
      return;
    }
    const rng = new SeededRng(Date.now() % 999999);
    const enemyWeapon = generateWeapon(rng.int(1000, 999999));
    // Match rough enemy reveal ratio to player
    const ratio =
      state.player.weapon.pixels.filter((p) => p.revealed).length /
      state.player.weapon.pixels.length;
    enemyWeapon.pixels.forEach((p, idx) => {
      if (idx / enemyWeapon.pixels.length < Math.max(0.15, ratio * 0.85)) {
        p.revealed = true;
      }
    });
    const enemy: HeroBuild = {
      id: "pve_mob",
      name: `Gardien Niv.${state.player.level}`,
      level: Math.max(1, state.player.level),
      weapon: enemyWeapon,
      equipment: {},
      position: "front",
      focus: "front",
    };

    const res = simulateBattle([state.player], [enemy], rng.int(1, 999999));
    state.pveLeftToday -= 1;
    state.player.level += 1;

    const shardGain = res.winner === "A" ? 36 : 22;
    state.shards += shardGain;
    if (isAct2()) state.mutagens += 1;

    // Loot a random Catalyst item
    const loot = rng.pick(CATALYST_CATALOG);
    state.inventory.unshift(loot);

    unlockAchievement("ach_pve");
    const finalSelf = res.finalSnapshots.find((s) => s.team === "A");
    if (finalSelf && finalSelf.alive && finalSelf.hp / finalSelf.maxHp < 0.25) {
      unlockAchievement("ach_survive");
    }

    notify(
      `${res.winner === "A" ? "Victoire PvE" : "Défaite PvE (XP gagnée)"} ! Niv.${state.player.level} · +${shardGain} Éclats · Loot : ${loot.name}${
        isAct2() ? " · +1 Mutagène" : ""
      }`
    );
    render();
  };

  const launchArenaBattle = (customReplay?: { result: BattleResult; title: string }) => {
    if (customReplay) {
      state.lastBattle = customReplay.result;
      state.lastBattleTitle = customReplay.title;
      state.activeTab = "arena";
      render();
      return;
    }

    const rng = new SeededRng(Date.now() % 999999);
    const playerGuild = getPlayerGuild();
    const enemyGuild = state.worldMap.guilds.find((g) => !g.isPlayerGuild)!;

    let teamA: HeroBuild[];
    let teamB: HeroBuild[];
    let title: string;

    if (state.arenaMode === "1v1") {
      const rival = enemyGuild.members[rng.int(0, enemyGuild.members.length - 1)];
      teamA = [{ ...state.player, position: "front", focus: "front" }];
      teamB = [{ ...rival, level: state.player.level, position: "front", focus: "front" }];
      title = `Duel 1v1 : ${state.player.name} vs ${rival.name}`;
    } else {
      const allies = playerGuild.members.filter((m) => m.id !== state.player.id).slice(0, 2);
      const otherSlots: PositionSlot[] = (["front", "mid", "back"] as PositionSlot[]).filter(
        (s) => s !== state.player.position
      );
      teamA = [
        state.player,
        { ...allies[0], level: state.player.level, position: otherSlots[0] },
        { ...allies[1], level: state.player.level, position: otherSlots[1] },
      ];
      const foes = enemyGuild.members.slice(0, 3);
      teamB = [
        { ...foes[0], level: state.player.level, position: "front" },
        { ...foes[1], level: state.player.level, position: "mid" },
        { ...foes[2], level: state.player.level, position: "back" },
      ];
      title = `Escarmouche 3v3 : [${playerGuild.tag}] vs [${enemyGuild.tag}]`;
      unlockAchievement("ach_3v3");
    }

    state.lastBattle = simulateBattle(teamA, teamB, rng.int(1, 999999));
    state.lastBattleTitle = title;
    render();
  };

  const render = () => {
    cleanupCanvases();
    const ev = evaluateHero(state.player);
    const revealCost = getRevealCost(state.player.weapon);
    const act2 = isAct2();

    root.innerHTML = `
      <div class="app-shell">
        <header class="hud-bar">
          <div class="brand">
            <span class="brand-logo">PIXELSOUL</span>
            <span class="season-pill ${act2 ? "act2" : ""}">
              SAISON ${state.season} · JOUR ${state.worldMap.day}/30 · ${
      act2 ? "ACTE 2 : MUTATION" : "ACTE 1 : ÉVEIL"
    }
            </span>
          </div>
          <div class="hud-resources">
            <span class="res-chip">✦ Éclats : <strong>${state.shards}</strong></span>
            <span class="res-chip" style="border-color:${
              act2 ? "var(--faille)" : "var(--border)"
            }">☣ Mutagènes : <strong>${state.mutagens}</strong></span>
            <span class="res-chip">⚒ Fragments : <strong>${state.forgeDust}</strong></span>
            <span class="res-chip">⚔ PvE/j : <strong>${state.pveLeftToday}/5</strong></span>
            <button class="btn btn-sm btn-gold" id="btn-new-season">Nouvelle Saison</button>
          </div>
        </header>

        <nav class="tabs-bar">
          <button class="tab-btn ${state.activeTab === "weapon" ? "active" : ""}" data-tab="weapon">
            1. Mon Arme & ADN (${ev.revealedCount}/${ev.totalPixels})
          </button>
          <button class="tab-btn ${state.activeTab === "arena" ? "active" : ""}" data-tab="arena">
            2. Arène ATB (1v1 / 3v3)
          </button>
          <button class="tab-btn ${state.activeTab === "map" ? "active" : ""}" data-tab="map">
            3. Carte en Pixels (Tick 21h)
          </button>
        </nav>

        <main id="tab-content"></main>
      </div>
    `;

    root.querySelector("#btn-new-season")?.addEventListener("click", () => startNewSeason());
    root.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeTab = btn.dataset.tab as AppState["activeTab"];
        render();
      });
    });

    const content = root.querySelector("#tab-content") as HTMLElement;

    if (state.activeTab === "weapon") {
      renderWeaponTab(content, ev, revealCost, act2);
    } else if (state.activeTab === "arena") {
      renderArenaTab(content, ev);
    } else {
      renderMapTab(content);
    }
  };

  const renderWeaponTab = (
    container: HTMLElement,
    ev: ReturnType<typeof evaluateHero>,
    revealCost: number,
    act2: boolean
  ) => {
    const w = state.player.weapon;
    const domMeta = COLOR_META[w.dominantColor];
    const secMeta = COLOR_META[w.secondaryColor];
    const silMeta = SILHOUETTES[w.silhouetteId];
    const matBreakdown = getMatColorBreakdown(w);
    const inspected = getInspectedCell();
    const isPinnedDisplay = Boolean(state.pinnedCellId && !state.hoveredCell);

    container.innerHTML = `
      <div class="grid-2">
        <div>
          <div class="panel">
            <div class="panel-title">
              <span>${w.name}</span>
              <span class="badge">${w.silhouetteLabel} · ${w.pixels.length} px (×${w.densityMultiplier})</span>
            </div>
            <div class="subtitle">
              Famille : <strong>${silMeta.archetypeTag}</strong> · Niv. ${state.player.level}<br/>
              Dominante : <strong style="color:${domMeta.brightHex}">${domMeta.fantasy}</strong> ·
              Secondaire : <strong style="color:${secMeta.brightHex}">${secMeta.fantasy}</strong>
            </div>

            <canvas id="weapon-canvas" class="pixel-canvas"></canvas>

            <div class="legend-strip">
              <span class="legend-item"><span class="swatch" style="background:#e8452c;margin:0"></span>Mat = Stats + Nourrit (point doré)</span>
              <span class="legend-item"><span class="swatch" style="background:#9ee5ff;margin:0"></span>Brillant = Passif</span>
              <span class="legend-item"><span class="swatch" style="background:#f5be2e;margin:0"></span>2×2 = Nœud Maître</span>
              <span class="legend-item"><span class="swatch" style="background:#ff3cb8;margin:0"></span>Fissuré = Faille</span>
            </div>

            <div class="btn-row" style="margin-top:10px">
              <button class="btn ${state.weaponMode === "reveal" ? "btn-primary" : ""}" id="mode-reveal">
                ✦ Éveiller (${revealCost} Éclats)
              </button>
              <button class="btn ${state.weaponMode === "mutate" ? "btn-mutate" : ""}" id="mode-mutate" ${
      !act2 ? "title='Se débloque à l\\'Acte 2 (Jour 16 ou arme révélée)'" : ""
    }>
                ☣ Muter (1 Mutagène) ${act2 ? "" : "🔒"}
              </button>
              <button class="btn btn-sm ${state.showLinks ? "btn-gold" : ""}" id="btn-toggle-links" title="Afficher/masquer les circuits de chimie sur l'arme">
                🔗 Liens ${state.showLinks ? "ON" : "OFF"}
              </button>
            </div>

            <div class="hover-box ${isPinnedDisplay ? "pinned" : ""}" id="weapon-hover">${renderHoverHtml(inspected)}</div>

            <div class="btn-row" style="margin-top:10px">
              <button class="btn btn-gold" id="btn-pve">⚔ Combat PvE Rapide (${state.pveLeftToday}/5)</button>
              <button class="btn btn-sm" id="btn-reveal-all">Tout révéler (Test Acte 2)</button>
            </div>

            <div class="btn-row" style="margin-top:8px">
              <select class="pixel-select" id="sel-silhouette">
                <option value="">Silhouette aléatoire</option>
                ${SILHOUETTE_IDS.map(
                  (sid) =>
                    `<option value="${sid}" ${
                      sid === w.silhouetteId ? "selected" : ""
                    }>${SILHOUETTES[sid].label} (${SILHOUETTES[sid].archetypeTag})</option>`
                ).join("")}
              </select>
              <button class="btn btn-sm" id="btn-reroll-test">Tester une autre Arme</button>
            </div>
          </div>
        </div>

        <div>
          <div class="panel">
            <div class="panel-title">
              <span>ADN Évalué (Inné + Catalyseurs)</span>
              <span class="badge">${ev.revealedCount}/${ev.totalPixels} pixels éveillés</span>
            </div>
            <div class="stats-grid">
              <div class="stat-box"><div class="stat-label">PV Max</div><div class="stat-value" style="color:#6ef58c">${ev.stats.hp}</div></div>
              <div class="stat-box"><div class="stat-label">Puissance</div><div class="stat-value" style="color:#ff8957">${ev.stats.power}</div></div>
              <div class="stat-box"><div class="stat-label">Vitesse ATB</div><div class="stat-value" style="color:#70ceff">${ev.stats.speed}</div></div>
              <div class="stat-box"><div class="stat-label">Résistance</div><div class="stat-value" style="color:#ffe066">${ev.stats.resist}</div></div>
              <div class="stat-box"><div class="stat-label">Interception</div><div class="stat-value" style="color:#ffd866">+${ev.stats.interceptionBonus}%</div></div>
              <div class="stat-box"><div class="stat-label">Percée</div><div class="stat-value" style="color:#d49eff">${ev.stats.percee}%</div></div>
            </div>

            <div class="stat-label" style="margin-bottom:6px">
              Apport détaillé des Pixels de Base (Pixels Mats révélés · densité ×${w.densityMultiplier})
            </div>
            <div class="mat-breakdown">
              ${
                matBreakdown.length === 0
                  ? `<div class="subtitle">Aucun Pixel Mat révélé.</div>`
                  : matBreakdown
                      .map((mb) => {
                        const cm = COLOR_META[mb.color];
                        return `
                          <div class="mat-chip" style="border-left-color:${cm.hex}">
                            <div class="mat-chip-head">
                              <span><span class="swatch" style="background:${cm.hex}"></span>${mb.totalCount}× ${cm.fantasy}</span>
                              <span class="badge">${mb.feedingCount} 🔗 · ${mb.autonomousCount} ◆</span>
                            </div>
                            <div class="mat-chip-stats">${formatStatsInline(mb.stats)}</div>
                          </div>
                        `;
                      })
                      .join("")
              }
            </div>

            <div class="trait-list">
              ${
                ev.activeMasters.length === 0
                  ? `<div class="subtitle">Aucun <strong>Nœud Maître (2×2)</strong> révélé pour l'instant — explore ton arme en brouillard de guerre !</div>`
                  : ev.activeMasters
                      .map((m) => {
                        const def = getMasterDef(m.defId)!;
                        const cm = COLOR_META[m.color];
                        return `
                          <div class="trait-card ${m.corruptedByFaille ? "corrupted" : ""}" style="border-left-color:${cm.hex}">
                            <div class="trait-head">
                              <span>◆ NŒUD MAÎTRE : ${m.corruptedByFaille ? def.corruptedName : def.name}</span>
                              <span>
                                ${
                                  def.isSignature
                                    ? `<span class="badge badge-gold">★ SIGNATURE</span>`
                                    : ""
                                }
                                ${
                                  m.corruptedByFaille
                                    ? `<span class="badge badge-faille">MUTÉ PAR FAILLE</span>`
                                    : ""
                                }
                                <span class="badge">Nourri ×${m.powerMultiplier} (${m.fedSameColor} ${cm.fantasy}${m.fedCrossColors.length ? ` + ${m.fedCrossColors.length} croisé` : ""})</span>
                              </span>
                            </div>
                            <div>${m.corruptedByFaille ? def.corruptedDesc : def.shortDesc}</div>
                            <div style="color:var(--gold);margin-top:2px">${def.ultimateDesc}</div>
                          </div>
                        `;
                      })
                      .join("")
              }

              ${ev.activeBrights
                .map((b) => {
                  const def = getBrightDef(b.defId)!;
                  const cm = COLOR_META[b.color];
                  return `
                    <div class="trait-card" style="border-left-color:${cm.brightHex}">
                      <div class="trait-head">
                        <span>✦ Pixel Brillant : ${def.name}</span>
                        <span class="badge">${cm.fantasy} · ×${b.powerMultiplier}${b.fedSameColor > 0 ? ` (${b.fedSameColor} 🔗)` : ""}</span>
                      </div>
                      <div>${def.shortDesc}</div>
                    </div>
                  `;
                })
                .join("")}

              ${ev.activeFlaws
                .map((f) => {
                  const def = getFlawDef(f.defId)!;
                  return `
                    <div class="trait-card corrupted">
                      <div class="trait-head">
                        <span style="color:#ff8be0">⚡ FAILLE : ${def.name}</span>
                        <span class="badge badge-faille">Contrainte assumée</span>
                      </div>
                      <div>${def.shortDesc} <span style="color:#9dffb2">${def.compensationDesc}</span></div>
                    </div>
                  `;
                })
                .join("")}

              ${ev.activeSynergies
                .map(
                  (syn) => `
                  <div class="trait-card" style="border-left-color:var(--gold);background:#1b1810">
                    <div class="trait-head">
                      <span style="color:var(--gold)">★ SYNERGIE CACHÉE : ${syn.name}</span>
                      <span class="badge badge-gold">${COLOR_META[syn.colors[0]].fantasy} + ${COLOR_META[syn.colors[1]].fantasy}</span>
                    </div>
                    <div>${syn.desc}</div>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>

          <div class="panel">
            <div class="panel-title">
              <span>Équipement Catalyseur (4 emplacements compacts)</span>
              <button class="btn btn-sm btn-gold" id="btn-forge" ${
                state.forgeDust < 20 ? "disabled" : ""
              }>⚒ Forger un Catalyseur (20 Frags)</button>
            </div>
            <div class="equip-grid">
              ${(["armor", "boots", "relic1", "relic2"] as CatalystSlot[])
                .map((slot) => {
                  const item = state.player.equipment[slot];
                  return `
                    <div class="equip-slot">
                      <div class="stat-label">${SLOT_LABELS[slot]}</div>
                      ${
                        item
                          ? `<div style="font-weight:700;color:${
                              COLOR_META[item.colorAffinity].brightHex
                            }">${item.name}</div>
                             <div style="color:var(--muted);font-size:0.74rem">${item.desc}</div>`
                          : `<div style="color:var(--muted)">— Vide —</div>`
                      }
                    </div>
                  `;
                })
                .join("")}
            </div>

            <div class="stat-label" style="margin-bottom:6px">Sac & Démantèlement (Solo Self-Found · ${
              state.inventory.length
            } objets)</div>
            <div class="inv-list">
              ${
                state.inventory.length === 0
                  ? `<div class="subtitle">Sac vide — fais un combat PvE ou forge un catalyseur !</div>`
                  : state.inventory
                      .map(
                        (item, idx) => `
                        <div class="inv-row">
                          <div>
                            <strong style="color:${COLOR_META[item.colorAffinity].brightHex}">${item.name}</strong>
                            <span class="badge">${SLOT_LABELS[item.slot]}</span>
                            <div style="color:var(--muted);font-size:0.72rem">${item.desc}</div>
                          </div>
                          <div class="btn-row">
                            <button class="btn btn-sm btn-primary" data-equip="${idx}">Équiper</button>
                            <button class="btn btn-sm btn-danger" data-dismantle="${idx}">♻ +${item.dismantleValue}</button>
                          </div>
                        </div>
                      `
                      )
                      .join("")
              }
            </div>
          </div>
        </div>
      </div>
    `;

    // Mount interactive Weapon Canvas
    const canvas = container.querySelector("#weapon-canvas") as HTMLCanvasElement;
    const hoverBox = container.querySelector("#weapon-hover") as HTMLElement;

    weaponCtrl = mountWeaponCanvas(canvas, state.player.weapon, {
      onHoverCell(cell) {
        state.hoveredCell = cell;
        const shown = getInspectedCell();
        hoverBox.classList.toggle("pinned", Boolean(state.pinnedCellId && !state.hoveredCell));
        hoverBox.innerHTML = renderHoverHtml(shown);
      },
      onClickCell(cell) {
        if (state.weaponMode === "reveal") {
          if (cell.revealed) {
            // Click on an already revealed pixel pins/unpins its chemistry inspection!
            state.pinnedCellId = state.pinnedCellId === cell.id ? null : cell.id;
            weaponCtrl?.setPinnedCell(state.pinnedCellId);
            hoverBox.classList.toggle("pinned", Boolean(state.pinnedCellId));
            hoverBox.innerHTML = renderHoverHtml(getInspectedCell());
            return;
          }
          const revealable = getRevealablePixelIds(state.player.weapon);
          if (!revealable.has(cell.id)) {
            notify("Brouillard de guerre : choisis un pixel gris collé à ton ADN déjà révélé !");
            return;
          }
          const cost = getRevealCost(state.player.weapon);
          if (state.shards < cost) {
            notify(`Il te faut ${cost} Éclats (fais un combat PvE rapide pour en gagner !).`);
            return;
          }
          state.shards -= cost;
          const res = revealPixel(state.player.weapon, cell.id);
          state.pinnedCellId = cell.id;
          const fxName =
            cell.kind === "master"
              ? "sunburst"
              : cell.kind === "faille"
              ? "dark-explosion"
              : cell.kind === "brillant"
              ? "spark-arc"
              : "hit-spark";
          weaponCtrl?.triggerFxAtCell(cell, fxName, cell.color);
          if (res.unlockedMaster) {
            const def = getMasterDef(res.unlockedMaster.defId);
            notify(`NŒUD MAÎTRE 2×2 ÉVEILLÉ : ${def?.name} !`);
          } else if (cell.kind === "faille") {
            const fdef = getFlawDef(cell.traitId);
            notify(`FAILLE DÉCOUVERTE : ${fdef?.name} !`);
          }
          setTimeout(() => render(), 420);
        } else {
          // Act 2 Pure Random Mutation
          if (!act2) {
            notify("Les Mutations se débloquent à l'Acte 2 (Jour 16 ou arme totalement révélée) !");
            return;
          }
          if (!cell.revealed) {
            notify("Tu ne peux muter qu'un pixel déjà révélé !");
            return;
          }
          if (state.mutagens <= 0) {
            notify("Plus de Mutagènes ! Fais un combat PvE en Acte 2 pour en obtenir.");
            return;
          }
          state.mutagens -= 1;
          const mut = mutatePixelRandomly(
            state.player.weapon,
            cell.id,
            new SeededRng(Date.now() % 999999)
          );
          if (mut) {
            state.pinnedCellId = cell.id;
            weaponCtrl?.triggerFxAtCell(cell, "curse", mut.color);
            notify(mut.summary);
            setTimeout(() => render(), 450);
          }
        }
      },
    });
    weaponCtrl.setMode(state.weaponMode);
    weaponCtrl.setPinnedCell(state.pinnedCellId);
    weaponCtrl.setShowLinks(state.showLinks);

    container.querySelector("#mode-reveal")?.addEventListener("click", () => {
      state.weaponMode = "reveal";
      weaponCtrl?.setMode("reveal");
      render();
    });
    container.querySelector("#mode-mutate")?.addEventListener("click", () => {
      if (!act2) {
        notify("Révèle toute ton arme (ou atteins le Jour 16) pour débloquer l'Acte 2 : Mutation !");
        return;
      }
      state.weaponMode = "mutate";
      weaponCtrl?.setMode("mutate");
      render();
    });
    container.querySelector("#btn-toggle-links")?.addEventListener("click", () => {
      state.showLinks = !state.showLinks;
      weaponCtrl?.setShowLinks(state.showLinks);
      render();
    });
    container.querySelector("#btn-pve")?.addEventListener("click", runQuickPve);
    container.querySelector("#btn-reveal-all")?.addEventListener("click", () => {
      revealAllPixels(state.player.weapon);
      state.mutagens = Math.max(state.mutagens, 4);
      notify("Arme 100 % révélée ! Mode Mutation Acte 2 débloqué.");
      render();
    });
    container.querySelector("#btn-reroll-test")?.addEventListener("click", () => {
      const sel = (container.querySelector("#sel-silhouette") as HTMLSelectElement)
        .value as WeaponSilhouetteId | "";
      const seed = Math.floor(Math.random() * 899999) + 100000;
      state.player.weapon = generateWeapon(seed, sel || undefined);
      state.pinnedCellId = null;
      state.shards = Math.max(state.shards, 120);
      state.weaponMode = "reveal";
      notify(`Nouvelle Arme-Pixel générée : ${state.player.weapon.name} !`);
      render();
    });
    container.querySelector("#btn-forge")?.addEventListener("click", () => {
      if (state.forgeDust < 20) return;
      state.forgeDust -= 20;
      const rng = new SeededRng(Date.now() % 999999);
      const crafted = rng.pick(CATALYST_CATALOG);
      state.inventory.unshift(crafted);
      notify(`Catalyseur forgé : ${crafted.name} !`);
      render();
    });

    container.querySelectorAll<HTMLButtonElement>("[data-equip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.equip);
        const item = state.inventory[idx];
        if (!item) return;
        const prev = state.player.equipment[item.slot];
        state.player.equipment[item.slot] = item;
        state.inventory.splice(idx, 1);
        if (prev) state.inventory.push(prev);
        notify(`${item.name} équipé !`);
        render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-dismantle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.dismantle);
        const item = state.inventory[idx];
        if (!item) return;
        state.inventory.splice(idx, 1);
        state.forgeDust += item.dismantleValue;
        notify(`${item.name} démantelé (+${item.dismantleValue} Fragments).`);
        render();
      });
    });
  };

  const renderArenaTab = (
    container: HTMLElement,
    ev: ReturnType<typeof evaluateHero>
  ) => {
    container.innerHTML = `
      <div class="grid-arena">
        <div class="panel">
          <div class="panel-title">
            <span>${state.lastBattleTitle || "Arène Auto-Battler ATB"}</span>
            <div class="btn-row">
              <button class="btn btn-sm ${state.arenaMode === "1v1" ? "btn-primary" : ""}" id="arena-1v1">1v1 Solo</button>
              <button class="btn btn-sm ${state.arenaMode === "3v3" ? "btn-primary" : ""}" id="arena-3v3">3v3 Guilde</button>
              <button class="btn btn-sm ${state.arenaSpeed === 1 ? "btn-gold" : ""}" id="spd-1">1×</button>
              <button class="btn btn-sm ${state.arenaSpeed === 2 ? "btn-gold" : ""}" id="spd-2">2×</button>
            </div>
          </div>

          <canvas id="battle-canvas" class="pixel-canvas arena-canvas"></canvas>

          <div class="btn-row" style="margin-top:12px;justify-content:space-between">
            <div class="btn-row">
              <button class="btn btn-primary" id="btn-fight">▶ Lancer un Combat ${state.arenaMode.toUpperCase()}</button>
              ${
                state.lastBattle
                  ? `<button class="btn" id="btn-replay">↻ Rejouer le Replay</button>`
                  : ""
              }
            </div>
            <div class="subtitle" style="margin:0">
              Couverture Avant : <strong>25%</strong> (Milieu) / <strong>45%</strong> (Arrière) · Ton Interception <strong>+${
                ev.stats.interceptionBonus
              }%</strong> · Percée <strong>${ev.stats.percee}%</strong>
            </div>
          </div>
        </div>

        <div>
          <div class="panel">
            <div class="panel-title"><span>Tactique Avant-Combat</span></div>
            <div class="subtitle">Positionne ton héros et choisis ton Focus prioritaire avant le Tick ou l'escarmouche :</div>
            <div class="squad-row">
              <strong>${state.player.name} (${state.player.weapon.name})</strong>
              <label>Poste
                <select class="pixel-select" id="sel-pos">
                  ${(["front", "mid", "back"] as PositionSlot[])
                    .map(
                      (p) =>
                        `<option value="${p}" ${
                          state.player.position === p ? "selected" : ""
                        }>${POS_LABELS[p]}</option>`
                    )
                    .join("")}
                </select>
              </label>
              <label>Focus
                <select class="pixel-select" id="sel-focus">
                  ${(["front", "mid", "back"] as PositionSlot[])
                    .map(
                      (p) =>
                        `<option value="${p}" ${
                          state.player.focus === p ? "selected" : ""
                        }>${POS_LABELS[p]}</option>`
                    )
                    .join("")}
                </select>
              </label>
            </div>
          </div>

          <div class="panel">
            <div class="panel-title"><span>Journal de Combat ATB</span></div>
            <div class="combat-log" id="combat-log">
              <div class="log-line">Prêt. Lance un combat pour observer les déclencheurs automatiques et la Couverture de Ligne.</div>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = container.querySelector("#battle-canvas") as HTMLCanvasElement;
    const logEl = container.querySelector("#combat-log") as HTMLElement;
    battleCtrl = mountBattleCanvas(canvas);
    battleCtrl.setSpeed(state.arenaSpeed);

    const playCurrent = () => {
      if (!state.lastBattle) return;
      logEl.innerHTML = "";
      battleCtrl?.play(state.lastBattle, (event) => {
        const line = document.createElement("div");
        line.className = `log-line ${
          event.isUltimate
            ? "ultimate"
            : event.kind === "intercept"
            ? "intercept"
            : event.kind === "ko"
            ? "ko"
            : event.kind === "heal"
            ? "heal"
            : ""
        }`;
        line.textContent = `[T${event.tick}] ${event.text}`;
        logEl.appendChild(line);
        logEl.scrollTop = logEl.scrollHeight;
      });
    };

    if (state.lastBattle) playCurrent();

    container.querySelector("#arena-1v1")?.addEventListener("click", () => {
      state.arenaMode = "1v1";
      render();
    });
    container.querySelector("#arena-3v3")?.addEventListener("click", () => {
      state.arenaMode = "3v3";
      render();
    });
    container.querySelector("#spd-1")?.addEventListener("click", () => {
      state.arenaSpeed = 1;
      battleCtrl?.setSpeed(1);
      render();
    });
    container.querySelector("#spd-2")?.addEventListener("click", () => {
      state.arenaSpeed = 2;
      battleCtrl?.setSpeed(2);
      render();
    });
    container.querySelector("#btn-fight")?.addEventListener("click", () => launchArenaBattle());
    container.querySelector("#btn-replay")?.addEventListener("click", playCurrent);
    container.querySelector("#sel-pos")?.addEventListener("change", (e) => {
      state.player.position = (e.target as HTMLSelectElement).value as PositionSlot;
      notify(`Position mise à jour : ${POS_LABELS[state.player.position]}`);
    });
    container.querySelector("#sel-focus")?.addEventListener("change", (e) => {
      state.player.focus = (e.target as HTMLSelectElement).value as PositionSlot;
      notify(`Focus prioritaire mis à jour : ${POS_LABELS[state.player.focus]}`);
    });
  };

  const renderMapTab = (container: HTMLElement) => {
    const wm = state.worldMap;
    const selTile = wm.tiles[state.selectedTile.y]?.[state.selectedTile.x] ?? wm.tiles[0][0];
    const owner = wm.guilds.find((g) => g.id === selTile.ownerGuildId);
    const signals = getTileWarSignals(wm, selTile.x, selTile.y);
    const canAtk = canGuildAttackTile(wm, wm.playerGuildId, selTile.x, selTile.y);
    const isOwn = selTile.ownerGuildId === wm.playerGuildId;
    const playerGuild = getPlayerGuild();
    const latestTick = wm.history[0];

    const stratLabel: Record<MapTile["strategicType"], string> = {
      normal: "Standard (+1 pt/j · +5 fin)",
      shrine: "◆ Sanctuaire (+3 pts/j · +15 fin)",
      bastion: "♜ Bastion (+5 pts/j · +25 fin)",
      core: "★ CŒUR DE CARTE (+8 pts/j · +45 fin)",
    };

    container.innerHTML = `
      <div class="grid-map">
        <div>
          <div class="panel">
            <div class="panel-title">
              <span>Carte en Pixels (${wm.size}×${wm.size}) · Jour ${wm.day}/30</span>
              <select class="pixel-select" id="sel-mapsize">
                ${[10, 12, 16]
                  .map(
                    (s) =>
                      `<option value="${s}" ${
                        s === state.mapSize ? "selected" : ""
                      }>Grille ${s}×${s}</option>`
                  )
                  .join("")}
              </select>
            </div>

            <canvas id="map-canvas" class="pixel-canvas"></canvas>

            <div class="subtitle" style="margin-top:8px">
              ⚔ Signal d'Attaque · ⛨ Signal de Défense (effectifs & identités ennemis <strong>masqués jusqu'à 21h</strong>) · Cadre blanc = ton ordre.
            </div>

            <div class="btn-row" style="margin-top:10px">
              <button class="btn btn-gold" id="btn-tick" style="flex:1">
                ⏰ Lancer le Tick de 21h (Résoudre Jour ${wm.day})
              </button>
            </div>
          </div>

          ${
            state.pantheon.length > 0
              ? `
            <div class="panel">
              <div class="panel-title"><span>Panthéon des Armes (Historique)</span></div>
              <div class="pantheon-grid" id="pantheon-grid">
                ${state.pantheon
                  .map(
                    (entry, idx) => `
                  <div class="pantheon-card">
                    <canvas class="pixel-canvas" data-pantheon="${idx}" width="64" height="64"></canvas>
                    <div style="font-weight:700;margin-top:4px">Saison ${entry.season}</div>
                    <div style="color:var(--muted)">${entry.weapon.name}</div>
                    <div style="color:var(--gold)">Score : ${entry.guildScore}</div>
                  </div>
                `
                  )
                  .join("")}
              </div>
            </div>
          `
              : ""
          }
        </div>

        <div>
          <div class="panel">
            <div class="panel-title">
              <span>Pixel (${selTile.x}, ${selTile.y}) — ${stratLabel[selTile.strategicType]}</span>
              ${
                owner
                  ? `<span class="badge" style="background:${owner.darkColor};color:#fff">[${owner.tag}] ${owner.name}</span>`
                  : `<span class="badge">Territoire Neutre</span>`
              }
            </div>

            <div class="subtitle">
              Signaux en direct :
              ${signals.hasAttackSignal ? `<strong style="color:#ff7b6b">⚔ Attaque détectée (effectif secret)</strong>` : "Aucune attaque"}
              ·
              ${signals.hasDefenseSignal ? `<strong style="color:#7cd4ff">⛨ Défense détectée (effectif secret)</strong>` : "Aucune défense"}
              <br/>
              Ta guilde sur ce pixel : <strong>${signals.allyAttackCount}/3</strong> Attaque · <strong>${signals.allyDefenseCount}/3</strong> Défense
            </div>

            <div class="btn-row">
              <button class="btn btn-primary" id="btn-order" ${!isOwn && !canAtk ? "disabled" : ""}>
                ${
                  isOwn
                    ? "⛨ Poser mon Ordre de DÉFENSE ici"
                    : canAtk
                    ? "⚔ Poser mon Ordre d'ATTAQUE ici"
                    : "Hors frontière adjacente / Alliés"
                }
              </button>
              <button class="btn btn-sm" id="btn-mark-atk">🚩 Marqueur Officier : Attaquer</button>
              <button class="btn btn-sm" id="btn-mark-def">🛡 Marqueur Officier : Défendre</button>
            </div>
          </div>

          <div class="panel">
            <div class="panel-title"><span>Guildes & Pactes de Non-Agression</span></div>
            ${[...wm.guilds]
              .sort((a, b) => b.score - a.score)
              .map((g) => {
                const count = wm.tiles.flat().filter((t) => t.ownerGuildId === g.id).length;
                const isAllied = playerGuild.alliedGuildIds.includes(g.id);
                return `
                  <div class="guild-row">
                    <div>
                      <span class="swatch" style="background:${g.color}"></span>
                      <strong>[${g.tag}] ${g.name}</strong> ${g.isPlayerGuild ? `<span class="badge badge-gold">TA GUILDE</span>` : ""}
                      ${isAllied ? `<span class="badge" style="background:#17472c;color:#8cffb6">ALLIÉ (Non-Agression)</span>` : ""}
                    </div>
                    <div class="btn-row">
                      <span class="mono">${count} px · <strong>${g.score} pts</strong></span>
                      ${
                        !g.isPlayerGuild
                          ? `<button class="btn btn-sm" data-ally="${g.id}">${
                              isAllied ? "Rompre Pacte" : "Pacte Non-Agression"
                            }</button>`
                          : ""
                      }
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>

          <div class="panel">
            <div class="panel-title">
              <span>${
                latestTick
                  ? `Rapport du Tick 21h — Jour ${latestTick.day} (${latestTick.battles.length} batailles)`
                  : "Rapport du Tick de 21h"
              }</span>
            </div>
            <div class="combat-log" style="max-height:240px">
              ${
                !latestTick
                  ? `<div class="log-line">Place ton ordre quotidien sur un pixel adjacent (ou allié) puis lance le Tick de 21h !</div>`
                  : latestTick.battles
                      .map(
                        (b, bIdx) => `
                        <div class="log-line ${b.isMiniTournament ? "ultimate" : ""}">
                          ${b.isMiniTournament ? "🏆 MINI-TOURNOI ! " : ""}${b.summary}
                          ${b.rounds
                            .map(
                              (r, rIdx) =>
                                `<button class="btn btn-sm" style="margin-left:6px" data-replay-b="${bIdx}" data-replay-r="${rIdx}">▶ ${r.stage}</button>`
                            )
                            .join("")}
                        </div>
                      `
                      )
                      .join("")
              }
            </div>
          </div>
        </div>
      </div>
    `;

    const mapCanvas = container.querySelector("#map-canvas") as HTMLCanvasElement;
    mapCtrl = mountMapCanvas(mapCanvas, wm, (tile) => {
      state.selectedTile = { x: tile.x, y: tile.y };
      render();
    });
    mapCtrl.setSelected(selTile.x, selTile.y);

    // Draw Pantheon mini weapons if any exist
    container.querySelectorAll<HTMLCanvasElement>("[data-pantheon]").forEach((c) => {
      const idx = Number(c.dataset.pantheon);
      const entry = state.pantheon[idx];
      if (!entry) return;
      const pctx = c.getContext("2d")!;
      pctx.fillStyle = "#080a12";
      pctx.fillRect(0, 0, 64, 64);
      drawMiniWeaponSprite(pctx, entry.weapon, 4, 4, 3.5, false, 0);
    });

    container.querySelector("#sel-mapsize")?.addEventListener("change", (e) => {
      state.mapSize = Number((e.target as HTMLSelectElement).value);
      state.worldMap = createWorldMap(
        state.mapSize,
        state.player,
        Math.floor(Math.random() * 99999),
        state.season
      );
      state.selectedTile = { x: 2, y: 0 };
      notify(`Carte adaptative régénérée en ${state.mapSize}×${state.mapSize} !`);
      render();
    });

    container.querySelector("#btn-order")?.addEventListener("click", () => {
      const res = setPlayerDailyOrder(wm, state.player, selTile.x, selTile.y);
      notify(res.message);
      if (res.ok) unlockAchievement("ach_map");
      render();
    });

    container.querySelector("#btn-mark-atk")?.addEventListener("click", () => {
      wm.officerMarkers = wm.officerMarkers.filter(
        (m) => !(m.tileX === selTile.x && m.tileY === selTile.y)
      );
      wm.officerMarkers.push({
        tileX: selTile.x,
        tileY: selTile.y,
        kind: "attack",
        label: "Cible Officier",
      });
      notify(`Marqueur Officier « Attaquer » posé sur (${selTile.x}, ${selTile.y}).`);
      render();
    });

    container.querySelector("#btn-mark-def")?.addEventListener("click", () => {
      wm.officerMarkers = wm.officerMarkers.filter(
        (m) => !(m.tileX === selTile.x && m.tileY === selTile.y)
      );
      wm.officerMarkers.push({
        tileX: selTile.x,
        tileY: selTile.y,
        kind: "defend",
        label: "Défense Officier",
      });
      notify(`Marqueur Officier « Défendre » posé sur (${selTile.x}, ${selTile.y}).`);
      render();
    });

    container.querySelectorAll<HTMLButtonElement>("[data-ally]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gId = btn.dataset.ally!;
        const allied = toggleNonAggressionPact(wm, gId);
        const g = wm.guilds.find((x) => x.id === gId);
        notify(
          allied
            ? `Pacte de non-agression signé avec ${g?.name} !`
            : `Pacte rompu avec ${g?.name}.`
        );
        render();
      });
    });

    container.querySelector("#btn-tick")?.addEventListener("click", () => {
      const report = resolveDailyTick(wm, state.player);
      // Daily reset: refresh 5 PvE fights + passive daily Éclats / Mutagènes
      state.pveLeftToday = 5;
      state.shards += 25;
      if (isAct2()) state.mutagens += 1;

      if (report.isSeasonEnd) {
        const sorted = [...wm.guilds].sort((a, b) => b.score - a.score);
        notify(
          `FIN DE SAISON ${state.season} (Jour 30) ! Bonus de clôture appliqués — Vainqueur : ${sorted[0].name} (${sorted[0].score} pts) !`
        );
      } else {
        notify(
          `Tick 21h résolu (Jour ${report.day}) : ${report.battles.length} batailles ! Nouveau jour (${wm.day}/30) : +25 Éclats et 5 combats PvE rechargés.`
        );
      }
      render();
    });

    container.querySelectorAll<HTMLButtonElement>("[data-replay-b]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bIdx = Number(btn.dataset.replayB);
        const rIdx = Number(btn.dataset.replayR);
        const battle = latestTick?.battles[bIdx];
        const round = battle?.rounds[rIdx];
        if (!battle || !round) return;
        launchArenaBattle({
          result: round.result,
          title: `Replay (${battle.tileX},${battle.tileY}) — ${round.stage}`,
        });
      });
    });
  };

  render();
}
