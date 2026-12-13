// The core simulations: one live plot per temporal system in his material, in build-up order.
// The Plot workspace lists these by default; every other plot (readouts, sweeps, per-layer and
// per-step variants of the same scene) stays in the library under "Everything".
export const CORE_PLOTS: string[] = [
  // the Time Chamber
  "core-magnet-axes",
  "orbit-magnets-paths",
  "time-chamber-ten-parts",
  "l15-chamber-scene",
  // cube, network, planet
  "time-cube-corners",
  "six-cube-network",
  "layered-lattice-cutaway",
  // his toolkit: every level in one scene, and every field layer around it (Style, Layer)
  "toolkit-level-scene",
  "toolkit-magnetic-field-vectors",
  // wells, rings, formations
  "moving-temporal-wells",
  "binary-potential-wells",
  "time-ring-clock-spots",
  "lattice-release-scene",
  "level-7-formation",
  "l8-scene-3d",
  "i3d-natural-orbit-scene",
  "i3d-held-stasis-scene",
  // orbits
  "orb-gravity-scene",
  "orb-kerr-scene",
  "orb-driven-scene",
  "wave-lab-network",
  // lasers and crystals
  "laser-dish-assembly",
  "laser-timing-fronts",
  "hyper-time-cube-geometry",
  "hyper-time-cube-chambers",
  "crystal-a-layers",
  "eight-lasers-layout",
  "reflector-sheet-wave",
];

const LAYER_SLUGS = [
  "gravity",
  "magnetic-energy",
  "magnetic-interference",
  "temporal-field",
  "stacks-own-lag",
];
const LAYER_STYLES: Record<string, number> = { lattice: 0, "slices-3d": 3, "slice-map": 3, well: 4 };
const PRESETS = ["best", "R", "S", "P", "M"]; // his PRESET_KEYS order (tkb.ts), first five
const CALM = ["core", "wall", "crystal", "waves", "outer", "lasers"]; // CALM_PARTS order (tkb.ts)
const RECEIVER = ["chamber-top-view", "iq-plane", "phase-history", "rate-history", "count-history"];
/** Retired ids folded into one plot with a menu: id → [plot, its params]. */
const MOVED: Record<string, [string, string]> = Object.fromEntries([
  ...PRESETS.flatMap((k, i) =>
    (["scene", "clock", "spectrum"] as const).map((w) => [
      `l14-preset-${k}-${w}`,
      [`l14-stasis-${w}`, `preset:${i}`],
    ]),
  ),
  ...["reflectors", "shifted"].flatMap((k, i) =>
    ["scene", "clock"].map((w) => [`l15-charge-${k}-${w}`, [`l15-charge-${w}`, `design:${i + 1}`]]),
  ),
  ...CALM.map((k, i) => [`calm-${k}-profile`, ["calm-all-profile", `part:${i}`]]),
  ...["frequency", "count", "hand"].map((k, i) => [
    `clock-reversal-${k}`,
    ["clock-reversal-readouts", `view:${i}`],
  ]),
  // exact copies: the processor page runs the echo page's chamber and receiver code
  ...[...RECEIVER, "transmit-recover", "memory-modes"].map((k) => [
    `receiver-processor-${k}`,
    [`receiver-echo-${k}`, ""],
  ]),
]);
/** Ids folded into another plot's menu (the toolkit-layer-* ids are matched by pattern). */
export const FOLDED_IDS = Object.keys(MOVED);
/**
 * Where a retired plot id lives now. The 20 per-layer field plots became the Style and Layer
 * choices of the toolkit level scene, and per-preset copies became one plot's menu; old links and
 * recents land there with the same view picked.
 */
export function legacyPlot(id: string): { id: string; p?: string } | undefined {
  const moved = MOVED[id];
  if (moved) return moved[1] ? { id: moved[0], p: moved[1] } : { id: moved[0] };
  const m = /^toolkit-layer-(.+)-(lattice|well|slices-3d|slice-map)$/.exec(id);
  const layer = m ? LAYER_SLUGS.indexOf(m[1] as string) : -1;
  if (!m || layer < 0) return undefined;
  return { id: "toolkit-level-scene", p: `style:${LAYER_STYLES[m[2] as string]},layer:${layer}` };
}
