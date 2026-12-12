// A pixel-art hourglass, simulated and drawn in code at a low resolution (the canvas is scaled up
// with image-rendering: pixelated). Sand is a falling-sand automaton inside the glass; when the top
// bulb runs out the glass turns over and it starts again. Shading is ordered dithering between a
// few steps of the app's own palette. It's a time machine's hourglass: the sand runs backwards,
// rising from the bottom bulb through the neck and piling against the top (the automaton still
// falls; the glass is symmetric, so it is drawn mirrored top to bottom).
import { dither, ditherLevel } from "./dither";

export const W = 96;
export const H = 128;

const CX = W / 2;
const TOP = 14; // first row inside the glass
const BOTTOM = H - 15; // last row inside the glass
const MID = (TOP + BOTTOM) / 2;
const NECK = 1.5; // half-width at the waist
const BULB = 30; // half-width at the shoulders

/** Half-width of the glass interior at row y (0 outside the glass). */
export function halfWidth(y: number): number {
  if (y < TOP || y > BOTTOM) return 0;
  const t = Math.abs(y - MID) / (MID - TOP); // 0 at the waist, 1 at the ends
  // A round bulb that pinches to the neck: ease out from the waist, flatten near the caps.
  const s = Math.sin(Math.min(1, t * 1.08) * (Math.PI / 2));
  return NECK + (BULB - NECK) * s ** 1.35;
}

export const inside = (x: number, y: number) => Math.abs(x + 0.5 - CX) < halfWidth(y);

export interface Hourglass {
  /** 1 where a grain is, row-major W×H. */
  sand: Uint8Array;
  /** Frames since the last grain moved. */
  still: number;
  /** 0 while running; counts up through the turn-over. */
  flip: number;
  tick: number;
}

export const FLIP_FRAMES = 36;

/** A glass with the top bulb filled to `fill` (0..1) of its height. */
export function createHourglass(fill = 0.72): Hourglass {
  const sand = new Uint8Array(W * H);
  const from = Math.round(MID - 3 - (MID - 3 - TOP) * fill);
  for (let y = from; y < MID - 2; y++) for (let x = 0; x < W; x++) if (inside(x, y)) sand[y * W + x] = 1;
  return { sand, still: 0, flip: 0, tick: 0 };
}

export const countSand = (g: Hourglass) => g.sand.reduce((n, v) => n + v, 0);

/** Grains above the waist. */
export function sandAbove(g: Hourglass): number {
  let n = 0;
  for (let y = 0; y < Math.floor(MID); y++) for (let x = 0; x < W; x++) n += g.sand[y * W + x]!;
  return n;
}

/** One frame: grains fall straight down, else slide diagonally. Returns how many moved. */
export function step(g: Hourglass): number {
  g.tick++;
  if (g.flip > 0) {
    g.flip++;
    if (g.flip === FLIP_FRAMES / 2) {
      // Edge-on: the glass is now upside down.
      const next = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) next.set(g.sand.subarray(y * W, y * W + W), (H - 1 - y) * W);
      g.sand = next;
    }
    if (g.flip >= FLIP_FRAMES) {
      g.flip = 0;
      g.still = 0;
    }
    return 0;
  }
  let moved = 0;
  const s = g.sand;
  for (let y = BOTTOM - 1; y >= TOP; y--) {
    // Alternate the sweep direction so piles grow evenly.
    const ltr = (y + g.tick) % 2 === 0;
    for (let i = 0; i < W; i++) {
      const x = ltr ? i : W - 1 - i;
      if (!s[y * W + x]) continue;
      const free = (nx: number) => inside(nx, y + 1) && !s[(y + 1) * W + nx];
      const side = (x * 7 + y * 13 + g.tick) % 2 === 0 ? 1 : -1;
      const to = free(x) ? x : free(x + side) ? x + side : free(x - side) ? x - side : -1;
      if (to < 0) {
        // Resting on the glass itself (a ledge of the curved wall): slide toward the middle.
        const mid = x + 0.5 < CX ? x + 1 : x - 1;
        if (!inside(x, y + 1) && inside(mid, y) && !s[y * W + mid]) {
          s[y * W + x] = 0;
          s[y * W + mid] = 1;
          moved++;
        }
        continue;
      }
      s[y * W + x] = 0;
      s[(y + 1) * W + to] = 1;
      moved++;
    }
  }
  g.still = moved ? 0 : g.still + 1;
  // Empty and settled for a beat: turn it over.
  if (g.still > 50) g.flip = 1;
  return moved;
}

export type RGB = [number, number, number];
export interface HourglassPalette {
  bg: RGB;
  glow: RGB;
  sand: RGB;
  sandDark: RGB;
  glass: RGB;
  frame: RGB;
  frameDark: RGB;
}

const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Draws the glass into RGBA `out` (W×H×4). Pure: same state and palette, same pixels. */
export function render(g: Hourglass, p: HourglassPalette, out: Uint8ClampedArray): Uint8ClampedArray {
  // Mirrored read of the simulation, so grains travel upwards on screen.
  const grain = (x: number, sy: number) => g.sand[(H - 1 - sy) * W + x];
  // Turning over: the glass is squashed toward its waist and back, like a coin seen edge-on.
  const turn = g.flip > 0 ? Math.abs(Math.cos((g.flip / FLIP_FRAMES) * Math.PI)) : 1;
  const squash = Math.max(0.08, turn);
  const glowSteps = [p.bg, mix(p.bg, p.glow, 0.35), mix(p.bg, p.glow, 0.7)];
  const sandSteps = [p.sandDark, mix(p.sandDark, p.sand, 0.5), p.sand];
  const put = (i: number, c: RGB) => {
    out[i] = c[0];
    out[i + 1] = c[1];
    out[i + 2] = c[2];
    out[i + 3] = 255;
  };
  for (let y = 0; y < H; y++) {
    // The source row this screen row shows.
    const sy = Math.round(MID + (y - MID) / squash);
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      // Background: a soft dithered glow behind the glass.
      const d = Math.hypot((x - CX) / (W * 0.62), (y - MID) / (H * 0.56));
      put(i, glowSteps[ditherLevel(Math.max(0, 1 - d) ** 1.6, x, y, 3)]!);
      if (sy < 0 || sy >= H) continue;
      const hw = halfWidth(sy);
      const dx = Math.abs(x + 0.5 - CX);
      // Caps: two bars with a lit top edge and a dithered underside.
      const cap = (sy >= TOP - 7 && sy < TOP - 1) || (sy > BOTTOM + 1 && sy <= BOTTOM + 7);
      if (cap && dx < BULB + 7) {
        const edge = sy === TOP - 7 || sy === BOTTOM + 2;
        const shade = (sy < MID ? sy - (TOP - 7) : sy - (BOTTOM + 2)) / 5;
        put(i, edge ? p.glass : dither(0.25 + shade * 0.55, x, y) ? p.frameDark : p.frame);
        continue;
      }
      // Posts between the caps.
      if (sy >= TOP - 1 && sy <= BOTTOM + 1 && dx > BULB + 3 && dx < BULB + 6) {
        put(i, dither(0.5, x, y) ? p.frameDark : p.frame);
        continue;
      }
      if (hw === 0) continue;
      if (dx < hw) {
        if (grain(x, sy)) {
          // Sand: lit from the upper left, darker toward the right wall.
          const light = 0.85 - ((x - (CX - hw)) / (hw * 2 + 1)) * 0.7 + (sy % 3 === 0 ? 0.08 : 0);
          put(i, sandSteps[ditherLevel(light, x, sy, 3)]!);
        } else if (dither(0.1 + (dx / hw) ** 3 * 0.25, x, y)) {
          // Empty glass: a faint tint that thickens toward the wall.
          put(i, mix(p.bg, p.glass, 0.45));
        }
        // A highlight streak down the left of each bulb.
        if (!grain(x, sy) && Math.abs(dx - hw * 0.72) < 0.8 && x < CX && dither(0.6, x, y))
          put(i, mix(p.bg, p.glass, 0.9));
      } else if (dx < hw + 1.2) {
        put(i, p.glass);
      }
    }
  }
  return out;
}
