import type { MapTile } from "../engine/types";
import {
  type WorldMapState,
  canGuildAttackTile,
  getTileWarSignals,
} from "../engine/worldMap";

export interface MapCanvasController {
  setState(state: WorldMapState): void;
  setSelected(x: number, y: number): void;
  destroy(): void;
}

/**
 * Interactive Pixel World Map renderer supporting adaptive grid sizes (10x10..16x16+),
 * strategic points, adjacency attack outlines, officer markers, and live Fog-of-War War Signals!
 */
export function mountMapCanvas(
  canvas: HTMLCanvasElement,
  initialState: WorldMapState,
  onSelectTile: (tile: MapTile) => void
): MapCanvasController {
  const SIZE = 432;
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;

  let state = initialState;
  let selected: { x: number; y: number } | null = null;
  let hovered: { x: number; y: number } | null = null;
  let rafId = 0;

  const getTileAtEvent = (e: MouseEvent): MapTile | null => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * state.size);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * state.size);
    return state.tiles[y]?.[x] ?? null;
  };

  const onMove = (e: MouseEvent) => {
    const tile = getTileAtEvent(e);
    hovered = tile ? { x: tile.x, y: tile.y } : null;
    canvas.style.cursor = tile ? "pointer" : "default";
  };

  const onLeave = () => {
    hovered = null;
  };

  const onClick = (e: MouseEvent) => {
    const tile = getTileAtEvent(e);
    if (tile) {
      selected = { x: tile.x, y: tile.y };
      onSelectTile(tile);
    }
  };

  canvas.addEventListener("mousemove", onMove);
  canvas.addEventListener("mouseleave", onLeave);
  canvas.addEventListener("click", onClick);

  const render = (now: number) => {
    const t = now / 1000;
    const cell = SIZE / state.size;
    const guildById = new Map(state.guilds.map((g) => [g.id, g]));

    ctx.fillStyle = "#090b12";
    ctx.fillRect(0, 0, SIZE, SIZE);

    for (let y = 0; y < state.size; y++) {
      for (let x = 0; x < state.size; x++) {
        const tile = state.tiles[y][x];
        const px = Math.floor(x * cell);
        const py = Math.floor(y * cell);
        const cw = Math.ceil(cell);
        const ch = Math.ceil(cell);

        const owner = tile.ownerGuildId ? guildById.get(tile.ownerGuildId) : null;
        const canAttack = canGuildAttackTile(state, state.playerGuildId, x, y);
        const signals = getTileWarSignals(state, x, y);

        // Tile fill
        if (owner) {
          ctx.fillStyle = owner.color;
          ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
          ctx.fillStyle = owner.darkColor;
          ctx.fillRect(px + 1, py + ch - 4, cw - 2, 3);
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#181d2c" : "#141826";
          ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
        }

        // Strategic tile visual icon
        if (tile.strategicType === "core") {
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 3, py + 3, cw - 6, ch - 6);
          ctx.fillStyle = "#ffe066";
          ctx.font = `bold ${Math.max(10, Math.floor(cell * 0.42))}px monospace`;
          ctx.textAlign = "center";
          ctx.fillText("★", px + cw / 2, py + ch / 2 + 4);
        } else if (tile.strategicType === "bastion") {
          ctx.fillStyle = "rgba(255,255,255,0.82)";
          ctx.font = `bold ${Math.max(9, Math.floor(cell * 0.36))}px monospace`;
          ctx.textAlign = "center";
          ctx.fillText("♜", px + cw / 2, py + ch / 2 + 4);
        } else if (tile.strategicType === "shrine") {
          ctx.fillStyle = "rgba(180,240,255,0.82)";
          ctx.font = `bold ${Math.max(9, Math.floor(cell * 0.36))}px monospace`;
          ctx.textAlign = "center";
          ctx.fillText("◆", px + cw / 2, py + ch / 2 + 4);
        }

        // Legal adjacent frontier glow for player guild
        if (canAttack) {
          const pulse = 0.25 + 0.25 * Math.sin(t * 3.5 + x + y);
          ctx.strokeStyle = `rgba(120, 220, 255, ${pulse.toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px + 2, py + 2, cw - 4, ch - 4);
        }

        // Fog-of-War Live War Signals (Attack / Defense activity — NO count/identity!)
        if (signals.hasAttackSignal) {
          const pulse = 0.55 + 0.45 * Math.sin(t * 7);
          ctx.fillStyle = `rgba(255, 78, 56, ${pulse.toFixed(2)})`;
          ctx.fillRect(px + cw - 11, py + 2, 9, 9);
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 8px monospace";
          ctx.textAlign = "center";
          ctx.fillText("⚔", px + cw - 6.5, py + 9);
        }
        if (signals.hasDefenseSignal) {
          ctx.fillStyle = "rgba(70, 195, 255, 0.88)";
          ctx.fillRect(px + 2, py + 2, 9, 9);
          ctx.fillStyle = "#081422";
          ctx.font = "bold 8px monospace";
          ctx.textAlign = "center";
          ctx.fillText("⛨", px + 6.5, py + 9);
        }

        // Officer Marker
        const marker = state.officerMarkers.find(
          (m) => m.tileX === x && m.tileY === y
        );
        if (marker) {
          ctx.fillStyle =
            marker.kind === "attack"
              ? "#ff9b38"
              : marker.kind === "defend"
              ? "#6ef58c"
              : "#df6eff";
          ctx.fillRect(px + 2, py + ch - 8, 6, 6);
        }

        // Player's own placed Daily Order indicator!
        if (signals.playerOrder) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.5;
          ctx.strokeRect(px + 2, py + 2, cw - 4, ch - 4);
        }

        // Selection / Hover highlight
        if (selected && selected.x === x && selected.y === y) {
          ctx.strokeStyle = "#ffe066";
          ctx.lineWidth = 2.5;
          ctx.strokeRect(px + 1.5, py + 1.5, cw - 3, ch - 3);
        } else if (hovered && hovered.x === x && hovered.y === y) {
          ctx.strokeStyle = "rgba(255,255,255,0.65)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(px + 1.5, py + 1.5, cw - 3, ch - 3);
        }
      }
    }

    rafId = requestAnimationFrame(render);
  };

  rafId = requestAnimationFrame(render);

  return {
    setState(next: WorldMapState) {
      state = next;
    },
    setSelected(x: number, y: number) {
      selected = { x, y };
    },
    destroy() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      canvas.removeEventListener("click", onClick);
    },
  };
}
