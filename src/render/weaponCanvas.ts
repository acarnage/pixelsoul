import { COLOR_META } from "../engine/palette";
import type { ColorFamily, PixelCell, WeaponDna } from "../engine/types";
import { getRevealablePixelIds } from "../engine/weaponGen";
import { PixelFxLayer } from "./fxBridge";

/**
 * Draws a miniature crisp pixel-art rendering of ANY procedural WeaponDna
 * directly in a hero's hand during 1v1 and 3v3 Arena battles!
 */
export function drawMiniWeaponSprite(
  ctx: CanvasRenderingContext2D,
  weapon: WeaponDna,
  originX: number,
  originY: number,
  pxSize: number,
  flipX: boolean,
  time: number
): void {
  ctx.save();
  for (const cell of weapon.pixels) {
    const lx = flipX ? 15 - cell.x : cell.x;
    const drawX = Math.round(originX + lx * pxSize);
    const drawY = Math.round(originY + cell.y * pxSize);

    if (!cell.revealed) {
      ctx.fillStyle = "#5a6070";
      ctx.fillRect(drawX, drawY, pxSize, pxSize);
      continue;
    }

    const meta = COLOR_META[cell.color];
    if (cell.kind === "faille") {
      const glitch = Math.sin(time * 9 + cell.x * 3 + cell.y) > 0.35;
      ctx.fillStyle = glitch ? "#ff3cb8" : "#1d1028";
      ctx.fillRect(drawX, drawY, pxSize, pxSize);
    } else if (cell.kind === "master") {
      const pulse = 0.5 + 0.5 * Math.sin(time * 5 + cell.x);
      ctx.fillStyle = pulse > 0.65 ? meta.brightHex : meta.hex;
      ctx.fillRect(drawX, drawY, pxSize, pxSize);
    } else if (cell.kind === "brillant") {
      const twinkle = Math.sin(time * 7 + cell.x * 2 + cell.y * 5) > 0.4;
      ctx.fillStyle = twinkle ? "#ffffff" : meta.brightHex;
      ctx.fillRect(drawX, drawY, pxSize, pxSize);
    } else {
      ctx.fillStyle = meta.hex;
      ctx.fillRect(drawX, drawY, pxSize, pxSize);
    }
  }
  ctx.restore();
}

export interface WeaponCanvasController {
  setWeapon(weapon: WeaponDna): void;
  setMode(mode: "reveal" | "mutate"): void;
  triggerFxAtCell(cell: PixelCell, fxKey: string, color?: ColorFamily): void;
  destroy(): void;
}

/**
 * Interactive 16x16 Pixel-Weapon forge canvas with Fog-of-War hover,
 * glowing 2x2 Master Nodes, glitching Failles, and real patch-gg/pixelfx bursts!
 */
export function mountWeaponCanvas(
  canvas: HTMLCanvasElement,
  initialWeapon: WeaponDna,
  callbacks: {
    onHoverCell: (cell: PixelCell | null) => void;
    onClickCell: (cell: PixelCell) => void;
  }
): WeaponCanvasController {
  const SIZE = 320;
  const CELL = SIZE / 16; // 20px per weapon pixel
  canvas.width = SIZE;
  canvas.height = SIZE;

  const ctx = canvas.getContext("2d")!;
  const fx = new PixelFxLayer(160, 160); // crisp 2x pixel-art VFX overlay

  let weapon = initialWeapon;
  let mode: "reveal" | "mutate" = "reveal";
  let hoveredId: string | null = null;
  let rafId = 0;
  let lastTime = performance.now();

  const findCellAtEvent = (e: MouseEvent): PixelCell | null => {
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor(((e.clientX - rect.left) / rect.width) * 16);
    const gy = Math.floor(((e.clientY - rect.top) / rect.height) * 16);
    return weapon.pixels.find((p) => p.x === gx && p.y === gy) ?? null;
  };

  const onMove = (e: MouseEvent) => {
    const cell = findCellAtEvent(e);
    const nextId = cell?.id ?? null;
    if (nextId !== hoveredId) {
      hoveredId = nextId;
      callbacks.onHoverCell(cell);
    }
    canvas.style.cursor = cell ? "pointer" : "default";
  };

  const onLeave = () => {
    hoveredId = null;
    callbacks.onHoverCell(null);
  };

  const onClick = (e: MouseEvent) => {
    const cell = findCellAtEvent(e);
    if (cell) callbacks.onClickCell(cell);
  };

  canvas.addEventListener("mousemove", onMove);
  canvas.addEventListener("mouseleave", onLeave);
  canvas.addEventListener("click", onClick);

  const render = (now: number) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    const t = now / 1000;
    fx.update(dt);

    // Background obsidian forge grid
    ctx.fillStyle = "#0b0d16";
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Subtle radial ambient glow matching revealed dominant color
    const domMeta = COLOR_META[weapon.dominantColor];
    const revealedRatio =
      weapon.pixels.filter((p) => p.revealed).length / Math.max(1, weapon.pixels.length);
    const grad = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 12, SIZE / 2, SIZE / 2, 150);
    grad.addColorStop(
      0,
      revealedRatio > 0.15 ? domMeta.glowRgba.replace("0.7", "0.22") : "rgba(120,140,180,0.12)"
    );
    grad.addColorStop(1, "rgba(11,13,22,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Faint pixel blueprint grid
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL + 0.5, 0);
      ctx.lineTo(i * CELL + 0.5, SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL + 0.5);
      ctx.lineTo(SIZE, i * CELL + 0.5);
      ctx.stroke();
    }

    const revealableIds = getRevealablePixelIds(weapon);

    // Draw dark silhouette outline shadow behind weapon
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    for (const cell of weapon.pixels) {
      ctx.fillRect(cell.x * CELL - 2, cell.y * CELL - 2, CELL + 4, CELL + 4);
    }

    // Draw each weapon pixel
    for (const cell of weapon.pixels) {
      const px = cell.x * CELL;
      const py = cell.y * CELL;
      const isHovered = cell.id === hoveredId;

      if (!cell.revealed) {
        const isRevealable = revealableIds.has(cell.id);
        // Dormant stone grey pixel
        ctx.fillStyle = isRevealable ? "#474f63" : "#2c3140";
        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
        // Top-left bevel
        ctx.fillStyle = isRevealable ? "#65708a" : "#3b4254";
        ctx.fillRect(px + 1, py + 1, CELL - 2, 3);
        ctx.fillRect(px + 1, py + 1, 3, CELL - 2);

        // Breathing Fog-of-War highlight on adjacent revealable pixels
        if (isRevealable && mode === "reveal") {
          const pulse = 0.4 + 0.5 * Math.sin(t * 4.5 + cell.x + cell.y);
          ctx.strokeStyle = isHovered
            ? "#ffffff"
            : `rgba(110, 224, 255, ${pulse.toFixed(2)})`;
          ctx.lineWidth = isHovered ? 2 : 1.5;
          ctx.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4);
        }

        // Achievement pip marker!
        if (cell.achievementId) {
          ctx.fillStyle = "#ffd95e";
          ctx.fillRect(px + CELL / 2 - 2, py + CELL / 2 - 2, 4, 4);
        }
        continue;
      }

      // Revealed Pixel!
      const meta = COLOR_META[cell.color];

      if (cell.kind === "faille") {
        // Cracked Glitching Obsidian Faille
        ctx.fillStyle = "#160d20";
        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
        const flicker = Math.sin(t * 10 + cell.x * 5 + cell.y * 3) > 0;
        ctx.strokeStyle = flicker ? "#ff3cb8" : "#b81f84";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + 4, py + 4);
        ctx.lineTo(px + 10, py + 10);
        ctx.lineTo(px + 16, py + 6);
        ctx.moveTo(px + 10, py + 10);
        ctx.lineTo(px + 14, py + 16);
        ctx.stroke();
      } else if (cell.kind === "master") {
        // 2x2 Master Node cell (unified glow rendered after loop too)
        ctx.fillStyle = meta.hex;
        ctx.fillRect(px, py, CELL, CELL);
        ctx.fillStyle = meta.brightHex;
        ctx.fillRect(px + 3, py + 3, CELL - 6, CELL - 6);
      } else if (cell.kind === "brillant") {
        // Sparkling Bright 1x1 Pixel
        ctx.save();
        ctx.shadowColor = meta.brightHex;
        ctx.shadowBlur = 10;
        ctx.fillStyle = meta.hex;
        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
        ctx.restore();

        // Animated pixel cross-glint
        const glint = 0.5 + 0.5 * Math.sin(t * 6.5 + cell.x * 2 + cell.y);
        ctx.fillStyle = glint > 0.45 ? "#ffffff" : meta.brightHex;
        ctx.fillRect(px + CELL / 2 - 2, py + 4, 4, CELL - 8);
        ctx.fillRect(px + 4, py + CELL / 2 - 2, CELL - 8, 4);
      } else {
        // Pixel Mat (1x1)
        ctx.fillStyle = meta.hex;
        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
        // Subtle pixel art bevel
        ctx.fillStyle = meta.brightHex;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(px + 1, py + 1, CELL - 2, 3);
        ctx.fillStyle = meta.darkHex;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(px + 1, py + CELL - 4, CELL - 2, 3);
        ctx.globalAlpha = 1;
      }

      // Heart marker
      if (cell.isHeart) {
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 4, py + 4, CELL - 8, CELL - 8);
      }

      // Mutation mode hover target
      if (mode === "mutate" && isHovered) {
        ctx.strokeStyle = "#ff4de1";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(px + 1, py + 1, CELL - 2, CELL - 2);
      } else if (isHovered) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, CELL - 2, CELL - 2);
      }
    }

    // Unified 2x2 Master Node visual crystal frames & pulsing cores!
    for (const m of weapon.masterNodes) {
      if (!m.revealed) continue;
      const meta = COLOR_META[m.color];
      const mx = m.anchorX * CELL;
      const my = m.anchorY * CELL;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + m.anchorX);

      ctx.save();
      ctx.shadowColor = m.corruptedByFaille ? "#ff3cb8" : meta.brightHex;
      ctx.shadowBlur = 14 + pulse * 10;
      ctx.strokeStyle = m.corruptedByFaille ? "#ff52cc" : "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(mx + 2, my + 2, CELL * 2 - 4, CELL * 2 - 4);

      // Diamond pixel core in center of the 2x2 block
      const cx = mx + CELL;
      const cy = my + CELL;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
      ctx.fillStyle = m.corruptedByFaille ? "#ff3cb8" : meta.brightHex;
      ctx.fillRect(cx - 2, cy - 8, 4, 16);
      ctx.fillRect(cx - 8, cy - 2, 16, 4);
      ctx.restore();
    }

    // Composite real patch-gg/pixelfx bursts on top!
    fx.drawTo(ctx, SIZE, SIZE);

    rafId = requestAnimationFrame(render);
  };

  rafId = requestAnimationFrame(render);

  return {
    setWeapon(next: WeaponDna) {
      weapon = next;
    },
    setMode(nextMode: "reveal" | "mutate") {
      mode = nextMode;
    },
    triggerFxAtCell(cell: PixelCell, fxKey: string, color?: ColorFamily) {
      // Map 16x16 grid into 160x160 fx canvas coordinates
      const fxX = (cell.x + 0.5) * 10;
      const fxY = (cell.y + 0.5) * 10;
      fx.spawn(fxKey, fxX, fxY, { color: color ?? cell.color, maxLife: 1.1 });
    },
    destroy() {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      canvas.removeEventListener("click", onClick);
    },
  };
}
