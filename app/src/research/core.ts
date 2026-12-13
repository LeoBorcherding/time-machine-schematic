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
/**
 * Where a retired plot id lives now. The 20 per-layer field plots became the Style and Layer
 * choices of the toolkit level scene; old links and recents land there with the same view picked.
 */
export function legacyPlot(id: string): { id: string; p: string } | undefined {
  const m = /^toolkit-layer-(.+)-(lattice|well|slices-3d|slice-map)$/.exec(id);
  const layer = m ? LAYER_SLUGS.indexOf(m[1] as string) : -1;
  if (!m || layer < 0) return undefined;
  return { id: "toolkit-level-scene", p: `style:${LAYER_STYLES[m[2] as string]},layer:${layer}` };
}
