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
  play(result: BattleResult, onEvent?: (ev: BattleEvent, idx: number) => void, onDone?: () => void): void;
  setSpeed(mult: number): void;
  destroy(): void;
}

// Logical pixel coordinates inside 360x200 arena (scaled cleanly to 720x400!)
const LANE_COORDS: Record<"A" | "B", Record<PositionSlot, { x: number; y: number }>> = {
  A: {
    back: { x: 46, y: 122 },
    mid: { x: 96, y: 138 },
    front: { x: 144, y: 124 },
  },
  B: {
    front: { x: 216, y: 124 },
    mid: { x: 264, y: 138 },
    back: { x: 314, y: 122 },
  },
};

function drawPixelHeroBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  team: "A" | "B",
  dominantHex: string,
  alive: boolean,
  hitFlash: number
): void {
  ctx.save();
  if (!alive) ctx.globalAlpha = 0.28;

  // Ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(x - 10, y + 10, 20, 4);

  const primary = hitFlash > 0 ? "#ffffff" : team === "A" ? "#38a5f2" : "#e8452c";
  const cloak = hitFlash > 0 ? "#ffffff" : dominantHex;
  const skin = hitFlash > 0 ? "#ffffff" : "#f2cfa5";

  // Boots
  ctx.fillStyle = "#1b1d2b";
  ctx.fillRect(x - 6, y + 6, 4, 5);
  ctx.fillRect(x + 2, y + 6, 4, 5);

  // Tunic / Armor
  ctx.fillStyle = primary;
  ctx.fillRect(x - 6, y - 4, 12, 11);

  // DNA-colored cape / shoulder trim
  ctx.fillStyle = cloak;
  ctx.fillRect(x - 8, y - 4, 3, 9);
  ctx.fillRect(x + 5, y - 4, 3, 9);
  ctx.fillRect(x - 6, y - 5, 12, 2);

  // Head
  ctx.fillStyle = skin;
  ctx.fillRect(x - 5, y - 13, 10, 8);
  // Helm / hood
  ctx.fillStyle = "#262b3d";
  ctx.fillRect(x - 6, y - 15, 12, 4);
  ctx.fillStyle = cloak;
  ctx.fillRect(x - 2, y - 16, 4, 2);

  // Eyes facing opponent
  ctx.fillStyle = "#0e1018";
  const eyeOffset = team === "A" ? 1 : -3;
  ctx.fillRect(x + eyeOffset, y - 10, 2, 2);
  ctx.fillRect(x + eyeOffset + 3, y - 10, 2, 2);

  ctx.restore();
}

/**
 * Live 1v1 & 3v3 Auto-Battler Arena rendered in crisp pixel-art with
 * each fighter holding their ACTUAL unique procedural Pixel-Weapon sprite,
 * powered by real patch-gg/pixelfx dual-buffer effects, hit-stop, and screen shake!
 */
export function mountBattleCanvas(canvas: HTMLCanvasElement): BattleCanvasController {
  const W = 360;
  const H = 200;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const fx = new PixelFxLayer(W, H);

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

  const getFighterPos = (f: FighterSnapshot) => {
    const base = LANE_COORDS[f.team][f.position];
    const lunge = lunges.get(f.id) ?? 0;
    const dir = f.team === "A" ? 1 : -1;
    return { x: base.x + lunge * dir * 16, y: base.y };
  };

  const triggerEvent = (ev: BattleEvent, idx: number) => {
    snapshots = ev.snapshots;

    const actor = snapshots.find((s) => s.id === ev.actorId);
    const target = snapshots.find((s) => s.id === ev.targetId);

    if (actor && (ev.kind === "attack" || ev.kind === "ultimate" || ev.kind === "intercept")) {
      lunges.set(actor.id, 1);
    }

    if (target) {
      const pos = getFighterPos(target);
      if (ev.fxKey) {
        fx.spawn(ev.fxKey, pos.x, pos.y - 4, {
          color: ev.color,
          flip: actor?.team === "B",
          maxLife: ev.isUltimate ? 1.35 : 0.85,
        });
      }
      if (ev.amount && (ev.kind === "attack" || ev.kind === "ultimate" || ev.kind === "intercept")) {
        flashes.set(target.id, 0.22);
        floaters.push({
          x: pos.x + (Math.random() * 10 - 5),
          y: pos.y - 22,
          text: `-${ev.amount}`,
          color: ev.isUltimate ? "#ffe066" : ev.kind === "intercept" ? "#7cd4ff" : "#ff6b57",
          life: 0,
          maxLife: 0.95,
          big: ev.isUltimate,
        });
      } else if (ev.amount && ev.kind === "heal") {
        floaters.push({
          x: pos.x,
          y: pos.y - 22,
          text: `+${ev.amount}`,
          color: "#6ef58c",
          life: 0,
          maxLife: 0.9,
        });
      } else if (ev.amount && ev.kind === "shield") {
        floaters.push({
          x: pos.x,
          y: pos.y - 24,
          text: `+${ev.amount} ⛨`,
          color: "#ffe066",
          life: 0,
          maxLife: 0.9,
        });
      } else if (ev.kind === "ko") {
        shake = 6;
        floaters.push({
          x: pos.x,
          y: pos.y - 26,
          text: "K.O.!",
          color: "#ff3cb8",
          life: 0,
          maxLife: 1.2,
          big: true,
        });
      }
    } else if (ev.kind === "sudden_death" || ev.kind === "victory") {
      fx.spawn(ev.fxKey ?? "sunburst", W / 2, H / 2 - 10, {
        color: ev.color ?? "eclat",
        maxLife: 1.4,
      });
    }

    if (ev.isUltimate) {
      hitStop = 0.09;
      shake = 5;
      bannerText = ev.text.split(":")[0].slice(0, 38);
      bannerColor = ev.color ? COLOR_META[ev.color].brightHex : "#ffe066";
      bannerTimer = 1.1;
    } else if (ev.kind === "sudden_death" || ev.kind === "victory") {
      bannerText = ev.text.slice(0, 44);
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
        floaters[i].y -= dt * 18;
        if (floaters[i].life >= floaters[i].maxLife) floaters.splice(i, 1);
      }

      // Advance combat event timeline
      if (currentResult && eventIdx < currentResult.events.length) {
        eventTimer -= dt;
        if (eventTimer <= 0) {
          const ev = currentResult.events[eventIdx];
          triggerEvent(ev, eventIdx);
          eventIdx++;
          eventTimer = ev.isUltimate ? 0.62 : ev.kind === "start" ? 0.35 : 0.38;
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

    // Sky / Dungeon wall backdrop
    ctx.fillStyle = "#0e101c";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#15192b";
    ctx.fillRect(0, 0, W, 92);

    // Subtle stone brick lines on back wall
    ctx.fillStyle = "#1c2138";
    for (let y = 14; y < 90; y += 16) {
      ctx.fillRect(0, y, W, 1);
      const off = (y / 16) % 2 === 0 ? 0 : 18;
      for (let x = off; x < W; x += 36) {
        ctx.fillRect(x, y, 1, 16);
      }
    }

    // Arena stone floor
    ctx.fillStyle = "#1c2030";
    ctx.fillRect(0, 92, W, H - 92);
    ctx.fillStyle = "#292f47";
    ctx.fillRect(0, 92, W, 3);

    // Center dividing line
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(W / 2 - 1, 95, 2, H - 95);

    // Lane labels (ARRIÈRE / MILIEU / AVANT)
    ctx.font = "7px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(180,200,240,0.32)";
    ctx.fillText("ARR", LANE_COORDS.A.back.x, 162);
    ctx.fillText("MIL", LANE_COORDS.A.mid.x, 174);
    ctx.fillText("AVT", LANE_COORDS.A.front.x, 162);
    ctx.fillText("AVT", LANE_COORDS.B.front.x, 162);
    ctx.fillText("MIL", LANE_COORDS.B.mid.x, 174);
    ctx.fillText("ARR", LANE_COORDS.B.back.x, 162);

    // Lane pads
    for (const side of ["A", "B"] as const) {
      for (const slot of ["back", "mid", "front"] as const) {
        const p = LANE_COORDS[side][slot];
        ctx.fillStyle = side === "A" ? "rgba(56,165,242,0.12)" : "rgba(232,69,44,0.12)";
        ctx.fillRect(p.x - 14, p.y + 8, 28, 7);
      }
    }

    // Draw fighters + their ACTUAL procedural Pixel-Weapons!
    for (const f of snapshots) {
      const pos = getFighterPos(f);
      const bob = f.alive ? Math.round(Math.sin(t * 4.5 + pos.x) * 1) : 0;
      const fxPosY = pos.y + bob;
      const domHex = COLOR_META[f.weapon.dominantColor].hex;

      drawPixelHeroBody(
        ctx,
        pos.x,
        fxPosY,
        f.team,
        domHex,
        f.alive,
        flashes.get(f.id) ?? 0
      );

      // Draw the fighter's exact unique Pixel-Weapon in hand!
      if (f.alive) {
        const weaponOffsetX = f.team === "A" ? pos.x + 2 : pos.x - 20;
        const weaponOffsetY = fxPosY - 16;
        drawMiniWeaponSprite(
          ctx,
          f.weapon,
          weaponOffsetX,
          weaponOffsetY,
          1.15,
          f.team === "B",
          t
        );
      }

      // Name + HP + Shield + ATB bars
      const barW = 36;
      const bx = Math.round(pos.x - barW / 2);
      const by = pos.y - 31;

      ctx.font = "7px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = f.alive ? "#e6ecff" : "#6a718a";
      ctx.fillText(f.name.slice(0, 9), pos.x, by - 3);

      // HP bar bg
      ctx.fillStyle = "#0a0c14";
      ctx.fillRect(bx - 1, by - 1, barW + 2, 6);
      const hpRatio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
      ctx.fillStyle = f.team === "A" ? "#34c759" : "#e8452c";
      ctx.fillRect(bx, by, Math.round(barW * hpRatio), 4);

      // Shield overlay
      if (f.shield > 0) {
        const shRatio = Math.min(1, f.shield / Math.max(1, f.maxHp));
        ctx.fillStyle = "#ffe066";
        ctx.fillRect(bx, by, Math.max(2, Math.round(barW * shRatio)), 2);
      }

      // ATB gauge underneath HP
      ctx.fillStyle = "#0a0c14";
      ctx.fillRect(bx - 1, by + 6, barW + 2, 3);
      ctx.fillStyle = "#38a5f2";
      ctx.fillRect(bx, by + 7, Math.round((barW * f.atb) / 100), 1);

      // Status pips (Poison violet / Burn orange)
      if (f.alive && (f.poison > 0 || f.burn > 0)) {
        let sx = bx;
        if (f.poison > 0) {
          ctx.fillStyle = "#c06eff";
          ctx.fillRect(sx, by + 10, 12, 6);
          ctx.fillStyle = "#0e0814";
          ctx.fillText(`P${f.poison}`, sx + 6, by + 15);
          sx += 14;
        }
        if (f.burn > 0) {
          ctx.fillStyle = "#ff8533";
          ctx.fillRect(sx, by + 10, 12, 6);
          ctx.fillStyle = "#1a0a05";
          ctx.fillText(`B${f.burn}`, sx + 6, by + 15);
        }
      }
    }

    // Real patch-gg/pixelfx dual-buffer VFX overlay!
    fx.drawTo(ctx, W, H);

    // Floating damage / heal / KO numbers
    ctx.textAlign = "center";
    for (const fl of floaters) {
      ctx.font = fl.big ? "bold 10px monospace" : "bold 8px monospace";
      ctx.fillStyle = "#05060b";
      ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
    }

    // Ultimate / Victory pixel banner
    if (bannerTimer > 0 && bannerText) {
      ctx.fillStyle = "rgba(8, 10, 20, 0.85)";
      ctx.fillRect(36, 10, W - 72, 18);
      ctx.strokeStyle = bannerColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(36.5, 10.5, W - 73, 17);
      ctx.font = "bold 8px monospace";
      ctx.fillStyle = bannerColor;
      ctx.textAlign = "center";
      ctx.fillText(bannerText, W / 2, 22);
    }

    // Empty idle prompt
    if (!currentResult) {
      ctx.fillStyle = "rgba(180,200,240,0.45)";
      ctx.font = "8px monospace";
      ctx.textAlign = "center";
      ctx.fillText("LANCE UN COMBAT 1v1 OU 3v3 POUR VOIR TES PIXELS EN ACTION", W / 2, 56);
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
