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
  // his toolkit: every level in one scene, and the fields around it
  "toolkit-level-scene",
  "toolkit-magnetic-field-vectors",
  "toolkit-layer-gravity-well",
  "toolkit-layer-magnetic-energy-well",
  "toolkit-layer-magnetic-interference-well",
  "toolkit-layer-temporal-field-lattice",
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
