import {
  PAL,
  clearFrame,
  composite,
  createFrame,
  createFx,
} from "../vendor/pixelfx/core/index.js";

import * as fireRing from "../vendor/pixelfx/fx/fire/fire-ring.js";
import * as fireball from "../vendor/pixelfx/fx/fire/fireball.js";
import * as flamePillar from "../vendor/pixelfx/fx/fire/flame-pillar.js";
import * as divineShield from "../vendor/pixelfx/fx/holy/divine-shield.js";
import * as healFx from "../vendor/pixelfx/fx/holy/heal.js";
import * as sunburst from "../vendor/pixelfx/fx/holy/sunburst.js";
import * as frostNova from "../vendor/pixelfx/fx/ice/frost-nova.js";
import * as iceLance from "../vendor/pixelfx/fx/ice/ice-lance.js";
import * as iceShatter from "../vendor/pixelfx/fx/ice/ice-shatter.js";
import * as critHit from "../vendor/pixelfx/fx/impacts/crit-hit.js";
import * as hitSpark from "../vendor/pixelfx/fx/impacts/hit-spark.js";
import * as parryFx from "../vendor/pixelfx/fx/impacts/parry.js";
import * as shieldBlock from "../vendor/pixelfx/fx/impacts/shield-block.js";
import * as lightningStrike from "../vendor/pixelfx/fx/lightning/lightning-strike.js";
import * as sparkArc from "../vendor/pixelfx/fx/lightning/spark-arc.js";
import * as daggerFlurry from "../vendor/pixelfx/fx/melee/dagger-flurry.js";
import * as heavyCleave from "../vendor/pixelfx/fx/melee/heavy-cleave.js";
import * as swordSlash from "../vendor/pixelfx/fx/melee/sword-slash.js";
import * as healingBloom from "../vendor/pixelfx/fx/nature/healing-bloom.js";
import * as poisonCloud from "../vendor/pixelfx/fx/nature/poison-cloud.js";
import * as thornsFx from "../vendor/pixelfx/fx/nature/thorns.js";
import * as curseFx from "../vendor/pixelfx/fx/shadow/curse.js";
import * as darkExplosion from "../vendor/pixelfx/fx/shadow/dark-explosion.js";
import * as soulDrain from "../vendor/pixelfx/fx/shadow/soul-drain.js";
import * as voidOrb from "../vendor/pixelfx/fx/shadow/void-orb.js";

import { COLOR_META } from "../engine/palette";
import type { ColorFamily } from "../engine/types";

export type FxAnchorMode = "feet" | "center" | "melee" | "projectile";

interface FxSpec {
  mod: any;
  anchor: FxAnchorMode;
  baseScale: number;
  offsetX?: number; // extra shift in target space along facing dir
  offsetY?: number;
}

/**
 * Transparent 0-pixel dummy actor passed into pixelfx effects that reference `o.actor`
 * (like heal, divine-shield, curse) so they NEVER paint a second ghost character
 * on top of our hero sprites, while preserving vertical height anchors (y = -36..0)!
 */
const EMPTY_ACTOR = {
  w: 1,
  h: 36,
  x: 0,
  y: -36,
  pixels: new Uint32Array(36),
  mask: { w: 1, h: 36, data: new Uint8Array(36) },
};

const FX_SPECS: Record<string, FxSpec> = {
  // Ground / Feet-anchored vertical & radial effects
  "flame-pillar": { mod: flamePillar, anchor: "feet", baseScale: 0.44 },
  "fire-ring": { mod: fireRing, anchor: "feet", baseScale: 0.45 },
  "frost-nova": { mod: frostNova, anchor: "feet", baseScale: 0.42 },
  "healing-bloom": { mod: healingBloom, anchor: "feet", baseScale: 0.56 },
  "poison-cloud": { mod: poisonCloud, anchor: "feet", baseScale: 0.36 },
  thorns: { mod: thornsFx, anchor: "melee", baseScale: 0.38, offsetX: -18 },
  "divine-shield": { mod: divineShield, anchor: "feet", baseScale: 0.64 },
  heal: { mod: healFx, anchor: "feet", baseScale: 0.62 },
  curse: { mod: curseFx, anchor: "feet", baseScale: 0.56 },
  "dark-explosion": { mod: darkExplosion, anchor: "feet", baseScale: 0.42 },
  "void-orb": { mod: voidOrb, anchor: "feet", baseScale: 0.44 },
  "lightning-strike": { mod: lightningStrike, anchor: "feet", baseScale: 0.44 },
  "ice-shatter": { mod: iceShatter, anchor: "feet", baseScale: 0.44 },

  // Chest / Center-anchored impacts & bursts
  sunburst: { mod: sunburst, anchor: "center", baseScale: 0.52 },
  "hit-spark": { mod: hitSpark, anchor: "center", baseScale: 0.48 },
  "crit-hit": { mod: critHit, anchor: "center", baseScale: 0.46 },
  parry: { mod: parryFx, anchor: "center", baseScale: 0.45 },
  "spark-arc": { mod: sparkArc, anchor: "feet", baseScale: 0.52 },

  // Melee slashes: origin sits at attacker's feet swinging forward -> place behind target impact line so arc slices THROUGH the target!
  "sword-slash": { mod: swordSlash, anchor: "melee", baseScale: 0.52, offsetX: -20 },
  "heavy-cleave": { mod: heavyCleave, anchor: "melee", baseScale: 0.45, offsetX: -22 },
  "dagger-flurry": { mod: daggerFlurry, anchor: "melee", baseScale: 0.52, offsetX: -20 },
  "shield-block": { mod: shieldBlock, anchor: "melee", baseScale: 0.52, offsetX: -8 },

  // Directional projectiles / beams landing squarely on target
  fireball: { mod: fireball, anchor: "projectile", baseScale: 0.48 },
  "ice-lance": { mod: iceLance, anchor: "projectile", baseScale: 0.44 },
  "soul-drain": { mod: soulDrain, anchor: "melee", baseScale: 0.44, offsetX: -14 },
};

interface ActiveFx {
  spec: FxSpec;
  instance: ReturnType<typeof createFx>;
  frame: any;
  offscreen: HTMLCanvasElement;
  offCtx: CanvasRenderingContext2D;
  imgData: ImageData;
  w: number;
  h: number;
  ox: number;
  oy: number;
  worldX: number;
  worldY: number;
  scale: number;
  flip: boolean;
  elapsed: number;
  maxLife: number;
}

/**
 * Renders every active patch-gg/pixelfx effect inside its OWN native `meta.size`
 * dual-buffer (color + additive light) frame with ZERO clipping and ZERO ghost actors,
 * then composites it cleanly onto the target canvas aligned to its exact `meta.origin`!
 */
export class PixelFxLayer {
  private active: ActiveFx[] = [];

  getAnchorMode(fxKey: string): FxAnchorMode {
    return (FX_SPECS[fxKey] ?? FX_SPECS["hit-spark"]).anchor;
  }

  spawn(
    fxKey: string,
    worldX: number,
    worldY: number,
    opts: {
      color?: ColorFamily;
      flip?: boolean;
      scale?: number;
      seed?: number;
      maxLife?: number;
    } = {}
  ): void {
    const spec = FX_SPECS[fxKey] ?? FX_SPECS["hit-spark"];
    const mod = spec.mod;
    if (!mod) return;

    const meta = mod.meta ?? {};
    const [w, h]: [number, number] = meta.size ?? [128, 128];
    const [ox, oy]: [number, number] = meta.origin ?? [Math.floor(w / 2), Math.floor(h / 2)];

    const palMap = PAL as Record<string, string[]>;
    const palName = opts.color ? COLOR_META[opts.color]?.pixelfxPalette : undefined;
    const palette = palName && palMap[palName] ? palMap[palName] : undefined;

    const flip = Boolean(opts.flip);
    const dir = flip ? -1 : 1;
    const finalScale = (opts.scale ?? 1) * spec.baseScale;

    try {
      // Spawn inside the effect's own native frame positioned at (ox, oy)
      const instance = createFx(mod, {
        x: flip ? w - ox : ox,
        y: oy,
        flip,
        seed: opts.seed ?? Math.floor(Math.random() * 99999),
        actor: EMPTY_ACTOR,
        ...(palette ? { palette } : {}),
        light: 1.15,
      });

      const frame = createFrame(w, h);
      const offscreen = document.createElement("canvas");
      offscreen.width = w;
      offscreen.height = h;
      const offCtx = offscreen.getContext("2d")!;
      const imgData = offCtx.createImageData(w, h);

      this.active.push({
        spec,
        instance,
        frame,
        offscreen,
        offCtx,
        imgData,
        w,
        h,
        ox: flip ? w - ox : ox,
        oy,
        worldX: worldX + (spec.offsetX ?? 0) * dir,
        worldY: worldY + (spec.offsetY ?? 0),
        scale: finalScale,
        flip,
        elapsed: 0,
        maxLife: opts.maxLife ?? Math.min(1.35, (meta.duration ?? 0.9) + 0.15),
      });
    } catch {
      // Fallback safely if an effect fails to instantiate
    }
  }

  clear(): void {
    this.active = [];
  }

  hasActive(): boolean {
    return this.active.length > 0;
  }

  update(dt: number): void {
    const clamped = Math.min(0.05, Math.max(0.001, dt));
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      item.elapsed += clamped;
      try {
        item.instance.update(clamped);
        if (item.instance.done() || item.elapsed >= item.maxLife) {
          this.active.splice(i, 1);
        }
      } catch {
        this.active.splice(i, 1);
      }
    }
  }

  drawTo(targetCtx: CanvasRenderingContext2D): void {
    if (this.active.length === 0) return;

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;

    for (const item of this.active) {
      try {
        clearFrame(item.frame);
        item.instance.draw(item.frame, "back");
        item.instance.draw(item.frame, "front");
        composite(item.frame, item.imgData.data, null);
        item.offCtx.putImageData(item.imgData, 0, 0);

        // Place exact effect origin (ox, oy) directly on (worldX, worldY)!
        const destW = Math.round(item.w * item.scale);
        const destH = Math.round(item.h * item.scale);
        const destX = Math.round(item.worldX - item.ox * item.scale);
        const destY = Math.round(item.worldY - item.oy * item.scale);

        targetCtx.drawImage(item.offscreen, destX, destY, destW, destH);
      } catch {
        // ignore individual frame glitch
      }
    }

    targetCtx.restore();
  }
}
