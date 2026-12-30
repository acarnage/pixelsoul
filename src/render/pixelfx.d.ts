declare module "../vendor/pixelfx/core/index.js" {
  export const PAL: Record<string, string[]>;
  export function createFrame(w: number, h: number): any;
  export function clearFrame(frame: any): void;
  export function createFx(fxMod: any, opts?: Record<string, any>): {
    update(dt: number): void;
    draw(frame: any, layer?: string): void;
    done(): boolean;
    stop(): void;
  };
  export function composite(frame: any, out: Uint8ClampedArray, bg: any): void;
}

declare module "../vendor/pixelfx/fx/*" {
  const mod: any;
  export default mod;
  export const meta: any;
  export const draw: any;
  export const create: any;
}
