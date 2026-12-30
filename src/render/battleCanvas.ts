import { COLOR_META } from "../engine/palette";
import type {
  BattleEvent,
  BattleResult,
  FighterSnapshot,
  PositionSlot,
} from "../engine/types";
import { PixelFxLayer } from "./fxBridge";
import { drawMiniWeaponSprite } from "./weaponCanvas";

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

export interface BattleCanvasController {
  play(
    result: BattleResult,
    onEvent?: (ev: BattleEvent, idx: number) => void,
    onDone?: () => void
  ): void;
  setSpeed(mult: number): void;
  destroy(): void;
}

// Spacious 480x260 crisp pixel arena so 3v3 lanes, held Pixel-Weapons, and pixelfx VFX never overlap or clip!
const W = 480;
const H = 260;

// Coordinates represent each hero's GROUND FEET anchor (x, feetY)!
const LANE_FEET: Record<"A" | "B", Record<PositionSlot, { x: number; feetY: number }>> = {
  A: {
    back: { x: 64, feetY: 186 },
    mid: { x: 126, feetY: 204 },
    front: { x: 188, feetY: 188 },
  },
  B: {
    front: { x: 292, feetY: 188 },
    mid: { x: 354, feetY: 204 },
    back: { x: 416, feetY: 186 },
  },
};

function drawPixelHeroBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  feetY: number,
  team: "A" | "B",
  dominantHex: string,
  alive: boolean,
  hitFlash: number
): void {
  ctx.save();
  if (!alive) ctx.globalAlpha = 0.28;

  // Ground shadow anchored right at feetY
  ctx.fillStyle = "rgba(0,0,0,0.48)";
  ctx.fillRect(x - 13, feetY - 2, 26, 5);

  const primary = hitFlash > 0 ? "#ffffff" : team === "A" ? "#38a5f2" : "#e8452c";
  const primaryDark = hitFlash > 0 ? "#e0e6ff" : team === "A" ? "#1d5d99" : "#8f2116";
  const cloak = hitFlash > 0 ? "#ffffff" : dominantHex;
  const skin = hitFlash > 0 ? "#ffffff" : "#f2cfa5";

  // Boots (feetY - 7 .. feetY)
  ctx.fillStyle = "#161926";
  ctx.fillRect(x - 8, feetY - 7, 5, 7);
  ctx.fillRect(x + 3, feetY - 7, 5, 7);

  // Tunic / Armor torso (feetY - 21 .. feetY - 6)
  ctx.fillStyle = primary;
  ctx.fillRect(x - 8, feetY - 21, 16, 15);
  ctx.fillStyle = primaryDark;
  ctx.fillRect(x - 8, feetY - 10, 16, 4);

  // DNA-colored cape / shoulder pads
  ctx.fillStyle = cloak;
  ctx.fillRect(x - 10, feetY - 21, 4, 13);
  ctx.fillRect(x + 6, feetY - 21, 4, 13);
  ctx.fillRect(x - 8, feetY - 22, 16, 3);

  // Head (feetY - 33 .. feetY - 22)
  ctx.fillStyle = skin;
  ctx.fillRect(x - 6, feetY - 32, 12, 10);

  // Helm / hood crest
  ctx.fillStyle = "#262c42";
  ctx.fillRect(x - 7, feetY - 35, 14, 5);
  ctx.fillStyle = cloak;
  ctx.fillRect(x - 3, feetY - 37, 6, 3);

  // Eyes facing opponent
  ctx.fillStyle = "#0e1018";
  const eyeX = team === "A" ? x + 1 : x - 5;
  ctx.fillRect(eyeX, feetY - 28, 2, 2);
  ctx.fillRect(eyeX + 4, feetY - 28, 2, 2);

  ctx.restore();
}

/**
 * Live 1v1 & 3v3 Auto-Battler Arena rendered in crisp pixel-art with:
 * - Each fighter holding their ACTUAL unique procedural Pixel-Weapon
 * - Properly anchored & scaled patch-gg/pixelfx dual-buffer VFX (zero ghost actors, zero clipping!)
 * - Hit-stop freeze and screen shake on Ultimates
 */
export function mountBattleCanvas(canvas: HTMLCanvasElement): BattleCanvasController {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const fx = new PixelFxLayer();

  let currentResult: BattleResult | null = null;
  let snapshots: FighterSnapshot[] = [];
  let eventIdx = 0;
  let speed = 1;
  let eventTimer = 0;
  let hitStop = 0;
  let shake = 0;
  let bannerText = "";
  let bannerTimer = 0;
  let bannerColor = "#ffd95e";

  let onEventCb: ((ev: BattleEvent, idx: number) => void) | undefined;
  let onDoneCb: (() => void) | undefined;
  let doneNotified = false;

  const lunges = new Map<string, number>();
  const flashes = new Map<string, number>();
  const floaters: FloatingText[] = [];

  let rafId = 0;
  let lastTime = performance.now();

  const getFighterAnchor = (f: FighterSnapshot) => {
    const base = LANE_FEET[f.team][f.position];
    const lunge = lunges.get(f.id) ?? 0;
    const dir = f.team === "A" ? 1 : -1;
    const x = base.x + lunge * dir * 20;
    const feetY = base.feetY;
    const centerY = feetY - 17;
    return { x, feetY, centerY };
  };

  const triggerEvent = (ev: BattleEvent, idx: number) => {
    snapshots = ev.snapshots;

    const actor = snapshots.find((s) => s.id === ev.actorId);
    const target = snapshots.find((s) => s.id === ev.targetId);

    if (actor && (ev.kind === "attack" || ev.kind === "ultimate" || ev.kind === "intercept")) {
      lunges.set(actor.id, 1);
    }

    if (target) {
      const pos = getFighterAnchor(target);
      if (ev.fxKey) {
        const anchorMode = fx.getAnchorMode(ev.fxKey);
        const spawnY =
          anchorMode === "center" || anchorMode === "projectile"
            ? pos.centerY
            : pos.feetY;
        // Direction from attacker -> target so melee slashes & projectiles fly cleanly INTO the target!
        const flip = actor ? actor.team === "B" : target.team === "A";
        fx.spawn(ev.fxKey, pos.x, spawnY, {
          color: ev.color,
          flip,
          scale: ev.isUltimate ? 1.18 : 1.0,
          maxLife: ev.isUltimate ? 1.25 : 0.85,
        });
      }

      if (ev.amount && (ev.kind === "attack" || ev.kind === "ultimate" || ev.kind === "intercept")) {
        flashes.set(target.id, 0.22);
        floaters.push({
          x: pos.x + (Math.random() * 14 - 7),
          y: pos.feetY - 40,
          text: `-${ev.amount}`,
          color: ev.isUltimate ? "#ffe066" : ev.kind === "intercept" ? "#7cd4ff" : "#ff6b57",
          life: 0,
          maxLife: 0.95,
          big: ev.isUltimate,
        });
      } else if (ev.amount && ev.kind === "heal") {
        floaters.push({
          x: pos.x,
          y: pos.feetY - 40,
          text: `+${ev.amount}`,
          color: "#6ef58c",
          life: 0,
          maxLife: 0.9,
        });
      } else if (ev.amount && ev.kind === "shield") {
        floaters.push({
          x: pos.x,
          y: pos.feetY - 42,
          text: `+${ev.amount} ⛨`,
          color: "#ffe066",
          life: 0,
          maxLife: 0.9,
        });
      } else if (ev.kind === "ko") {
        shake = 6;
        floaters.push({
          x: pos.x,
          y: pos.feetY - 44,
          text: "K.O.!",
          color: "#ff3cb8",
          life: 0,
          maxLife: 1.2,
          big: true,
        });
      }
    } else if (ev.kind === "sudden_death" || ev.kind === "victory") {
      fx.spawn(ev.fxKey ?? "sunburst", W / 2, 130, {
        color: ev.color ?? "eclat",
        scale: 1.25,
        maxLife: 1.35,
      });
    }

    if (ev.isUltimate) {
      hitStop = 0.08;
      shake = 5;
      bannerText = ev.text.split(":")[0].slice(0, 44);
      bannerColor = ev.color ? COLOR_META[ev.color].brightHex : "#ffe066";
      bannerTimer = 1.1;
    } else if (ev.kind === "sudden_death" || ev.kind === "victory") {
      bannerText = ev.text.slice(0, 48);
      bannerColor = ev.kind === "victory" ? "#ffe066" : "#ff6b57";
      bannerTimer = 1.8;
    }

    onEventCb?.(ev, idx);
  };

  const render = (now: number) => {
    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const t = now / 1000;

    if (hitStop > 0) {
      hitStop -= rawDt;
    } else {
      const dt = rawDt * speed;
      fx.update(dt);
      shake = Math.max(0, shake - rawDt * 18);
      bannerTimer = Math.max(0, bannerTimer - rawDt);

      for (const [k, v] of lunges.entries()) {
        const next = Math.max(0, v - dt * 5.5);
        if (next <= 0) lunges.delete(k);
        else lunges.set(k, next);
      }
      for (const [k, v] of flashes.entries()) {
        const next = Math.max(0, v - dt);
        if (next <= 0) flashes.delete(k);
        else flashes.set(k, next);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].life += dt;
        floaters[i].y -= dt * 22;
        if (floaters[i].life >= floaters[i].maxLife) floaters.splice(i, 1);
      }

      if (currentResult && eventIdx < currentResult.events.length) {
        eventTimer -= dt;
        if (eventTimer <= 0) {
          const ev = currentResult.events[eventIdx];
          triggerEvent(ev, eventIdx);
          eventIdx++;
          eventTimer = ev.isUltimate ? 0.65 : ev.kind === "start" ? 0.35 : 0.4;
        }
      } else if (currentResult && !doneNotified) {
        doneNotified = true;
        onDoneCb?.();
      }
    }

    // --- Draw Pixel Arena ---
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (shake > 0) {
      const sx = Math.round((Math.random() - 0.5) * shake * 2);
      const sy = Math.round((Math.random() - 0.5) * shake * 2);
      ctx.translate(sx, sy);
    }

    // Dungeon wall backdrop
    ctx.fillStyle = "#0e101c";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#15192b";
    ctx.fillRect(0, 0, W, 132);

    // Subtle pixel brick lines
    ctx.fillStyle = "#1d2238";
    for (let y = 18; y < 130; y += 18) {
      ctx.fillRect(0, y, W, 1);
      const off = (y / 18) % 2 === 0 ? 0 : 22;
      for (let x = off; x < W; x += 44) {
        ctx.fillRect(x, y, 1, 18);
      }
    }

    // Arena stone floor
    ctx.fillStyle = "#1c2030";
    ctx.fillRect(0, 132, W, H - 132);
    ctx.fillStyle = "#2b324c";
    ctx.fillRect(0, 132, W, 3);

    // Center dividing line
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(W / 2 - 1, 135, 2, H - 135);

    // Lane pads & labels
    ctx.font = "8px monospace";
    ctx.textAlign = "center";
    for (const side of ["A", "B"] as const) {
      for (const slot of ["back", "mid", "front"] as const) {
        const p = LANE_FEET[side][slot];
        ctx.fillStyle =
          side === "A" ? "rgba(56,165,242,0.14)" : "rgba(232,69,44,0.14)";
        ctx.fillRect(p.x - 18, p.feetY - 3, 36, 9);
        ctx.fillStyle = "rgba(180,200,240,0.36)";
        const lbl = slot === "front" ? "AVT" : slot === "mid" ? "MIL" : "ARR";
        ctx.fillText(lbl, p.x, p.feetY + 15);
      }
    }

    // Draw fighters sorted by feetY (proper back-to-front depth!)
    const sortedFighters = [...snapshots].sort(
      (a, b) => LANE_FEET[a.team][a.position].feetY - LANE_FEET[b.team][b.position].feetY
    );

    for (const f of sortedFighters) {
      const pos = getFighterAnchor(f);
      const bob = f.alive ? Math.round(Math.sin(t * 4.5 + pos.x) * 1.2) : 0;
      const drawFeetY = pos.feetY + bob;
      const domHex = COLOR_META[f.weapon.dominantColor].hex;

      drawPixelHeroBody(
        ctx,
        pos.x,
        drawFeetY,
        f.team,
        domHex,
        f.alive,
        flashes.get(f.id) ?? 0
      );

      // Draw the fighter's exact unique Pixel-Weapon clearly held at their side!
      if (f.alive) {
        const weaponPx = 1.35; // 16 * 1.35 ≈ 21.6px crisp sprite
        const weaponX = f.team === "A" ? pos.x + 6 : pos.x - 28;
        const weaponY = drawFeetY - 30;
        drawMiniWeaponSprite(
          ctx,
          f.weapon,
          weaponX,
          weaponY,
          weaponPx,
          f.team === "B",
          t
        );
      }

      // Name + HP + Shield + ATB bars cleanly positioned above the head
      const barW = 44;
      const bx = Math.round(pos.x - barW / 2);
      const by = pos.feetY - 49;

      ctx.font = "8px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = f.alive ? "#eef3ff" : "#6a718a";
      ctx.fillText(f.name.slice(0, 10), pos.x, by - 4);

      // HP bar
      ctx.fillStyle = "#090b14";
      ctx.fillRect(bx - 1, by - 1, barW + 2, 7);
      const hpRatio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
      ctx.fillStyle = f.team === "A" ? "#34c759" : "#e8452c";
      ctx.fillRect(bx, by, Math.round(barW * hpRatio), 5);

      // Shield overlay
      if (f.shield > 0) {
        const shRatio = Math.min(1, f.shield / Math.max(1, f.maxHp));
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(bx, by, Math.max(2, Math.round(barW * shRatio)), 2);
      }

      // ATB bar underneath
      ctx.fillStyle = "#090b14";
      ctx.fillRect(bx - 1, by + 7, barW + 2, 4);
      ctx.fillStyle = "#38a5f2";
      ctx.fillRect(bx, by + 8, Math.round((barW * f.atb) / 100), 2);

      // Status pips
      if (f.alive && (f.poison > 0 || f.burn > 0)) {
        let sx = bx;
        if (f.poison > 0) {
          ctx.fillStyle = "#c06eff";
          ctx.fillRect(sx, by - 19, 15, 8);
          ctx.fillStyle = "#0e0814";
          ctx.font = "bold 7px monospace";
          ctx.fillText(`P${f.poison}`, sx + 7.5, by - 13);
          sx += 17;
        }
        if (f.burn > 0) {
          ctx.fillStyle = "#ff8533";
          ctx.fillRect(sx, by - 19, 15, 8);
          ctx.fillStyle = "#1a0a05";
          ctx.font = "bold 7px monospace";
          ctx.fillText(`B${f.burn}`, sx + 7.5, by - 13);
        }
      }
    }

    // Properly anchored, unclipped, zero-ghost-actor patch-gg/pixelfx VFX!
    fx.drawTo(ctx);

    // Floating damage / heal / KO numbers
    ctx.textAlign = "center";
    for (const fl of floaters) {
      ctx.font = fl.big ? "bold 12px monospace" : "bold 10px monospace";
      ctx.fillStyle = "#05060b";
      ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
    }

    // Ultimate / Victory banner
    if (bannerTimer > 0 && bannerText) {
      ctx.fillStyle = "rgba(8, 10, 20, 0.88)";
      ctx.fillRect(48, 12, W - 96, 22);
      ctx.strokeStyle = bannerColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(48.5, 12.5, W - 97, 21);
      ctx.font = "bold 10px monospace";
      ctx.fillStyle = bannerColor;
      ctx.textAlign = "center";
      ctx.fillText(bannerText, W / 2, 26);
    }

    if (!currentResult) {
      ctx.fillStyle = "rgba(180,200,240,0.5)";
      ctx.font = "10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("LANCE UN COMBAT 1v1 OU 3v3 POUR VOIR TES PIXELS EN ACTION", W / 2, 74);
    }

    ctx.restore();
    rafId = requestAnimationFrame(render);
  };

  rafId = requestAnimationFrame(render);

  return {
    play(result, onEvent, onDone) {
      currentResult = result;
      snapshots = result.initialSnapshots;
      eventIdx = 0;
      eventTimer = 0.15;
      doneNotified = false;
      onEventCb = onEvent;
      onDoneCb = onDone;
      fx.clear();
      floaters.length = 0;
      lunges.clear();
      flashes.clear();
      bannerTimer = 0;
    },
    setSpeed(mult: number) {
      speed = mult;
    },
    destroy() {
      cancelAnimationFrame(rafId);
    },
  };
}
