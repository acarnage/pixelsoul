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

const FX_REGISTRY: Record<string, any> = {
  "flame-pillar": flamePillar,
  "fire-ring": fireRing,
  fireball: fireball,
  "frost-nova": frostNova,
  "ice-shatter": iceShatter,
  "ice-lance": iceLance,
  "healing-bloom": healingBloom,
  "poison-cloud": poisonCloud,
  thorns: thornsFx,
  "divine-shield": divineShield,
  heal: healFx,
  sunburst: sunburst,
  curse: curseFx,
  "dark-explosion": darkExplosion,
  "soul-drain": soulDrain,
  "void-orb": voidOrb,
  "sword-slash": swordSlash,
  "heavy-cleave": heavyCleave,
  "dagger-flurry": daggerFlurry,
  "hit-spark": hitSpark,
  "crit-hit": critHit,
  "shield-block": shieldBlock,
  parry: parryFx,
  "spark-arc": sparkArc,
  "lightning-strike": lightningStrike,
};

interface ActiveFx {
  instance: ReturnType<typeof createFx>;
  elapsed: number;
  maxLife: number;
}

/**
 * Bridges patch-gg/pixelfx dual-buffer (color + additive light) renderer
 * onto an offscreen pixel canvas that can be composited cleanly onto any scene!
 */
export class PixelFxLayer {
  readonly width: number;
  readonly height: number;
  private frame: any;
  private offscreen: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private imgData: ImageData;
  private active: ActiveFx[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.frame = createFrame(width, height);
    this.offscreen = document.createElement("canvas");
    this.offscreen.width = width;
    this.offscreen.height = height;
    this.offCtx = this.offscreen.getContext("2d")!;
    this.imgData = this.offCtx.createImageData(width, height);
  }

  spawn(
    fxKey: string,
    x: number,
    y: number,
    opts: {
      color?: ColorFamily;
      flip?: boolean;
      scale?: number;
      seed?: number;
      maxLife?: number;
    } = {}
  ): void {
    const mod = FX_REGISTRY[fxKey] ?? FX_REGISTRY["hit-spark"];
    if (!mod) return;

    const palMap = PAL as Record<string, string[]>;
    const palName = opts.color ? COLOR_META[opts.color]?.pixelfxPalette : undefined;
    const palette = palName && palMap[palName] ? palMap[palName] : undefined;

    try {
      const instance = createFx(mod, {
        x: Math.round(x),
        y: Math.round(y),
        flip: Boolean(opts.flip),
        seed: opts.seed ?? Math.floor(Math.random() * 99999),
        ...(palette ? { palette } : {}),
        light: 1.15,
      });
      this.active.push({
        instance,
        elapsed: 0,
        maxLife: opts.maxLife ?? 1.4,
      });
    } catch {
      // Fallback safely if an effect rejects a custom option
      try {
        const instance = createFx(FX_REGISTRY["hit-spark"], {
          x: Math.round(x),
          y: Math.round(y),
        });
        this.active.push({ instance, elapsed: 0, maxLife: 0.7 });
      } catch {
        // ignore
      }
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

  drawTo(targetCtx: CanvasRenderingContext2D, destW: number, destH: number): void {
    if (this.active.length === 0) return;

    clearFrame(this.frame);
    for (const item of this.active) {
      try {
        item.instance.draw(this.frame, "back");
        item.instance.draw(this.frame, "front");
      } catch {
        // ignore individual frame glitch
      }
    }

    composite(this.frame, this.imgData.data, null);
    this.offCtx.putImageData(this.imgData, 0, 0);

    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.drawImage(this.offscreen, 0, 0, destW, destH);
    targetCtx.restore();
  }
}
