// Blender-style turntable navigation, Z up. Pure math so it can be unit tested without a GPU.

export type V3 = [number, number, number];

export interface Nav {
  target: V3;
  /** Radians around world Z; 0 looks from +X, -π/2 from -Y (Blender's Front). */
  yaw: number;
  /** Radians above the XY plane, clamped to ±π/2. */
  pitch: number;
  dist: number;
  ortho: boolean;
  /** Ortho was switched on by a numpad view, so the next orbit goes back to perspective (Auto Perspective). */
  autoOrtho: boolean;
  view: ViewName | "user";
}

export type ViewName = "front" | "back" | "right" | "left" | "top" | "bottom";
export const FOV = 35;
const HALF = Math.PI / 2;

export const VIEWS: Record<ViewName, { yaw: number; pitch: number; label: string }> = {
  front: { yaw: -HALF, pitch: 0, label: "Front" },
  back: { yaw: HALF, pitch: 0, label: "Back" },
  right: { yaw: 0, pitch: 0, label: "Right" },
  left: { yaw: Math.PI, pitch: 0, label: "Left" },
  top: { yaw: -HALF, pitch: HALF, label: "Top" },
  bottom: { yaw: -HALF, pitch: -HALF, label: "Bottom" },
};

export function defaultNav(radius = 1.6, aspect = 1): Nav {
  return {
    target: [0, 0, 0],
    yaw: -HALF + 0.65,
    pitch: 0.42,
    dist: fitDist(radius, aspect),
    ortho: false,
    autoOrtho: false,
    view: "user",
  };
}

/** Camera distance that fits a sphere of `radius`, by the narrower of the two fields of view. */
export function fitDist(radius: number, aspect = 1): number {
  const v = ((FOV / 2) * Math.PI) / 180;
  const half = aspect < 1 ? Math.atan(Math.tan(v) * aspect) : v;
  return (radius / Math.sin(half)) * 1.02;
}

/** Unit vector from the target toward the camera. */
export function eyeDir(n: Pick<Nav, "yaw" | "pitch">): V3 {
  const c = Math.cos(n.pitch);
  return [c * Math.cos(n.yaw), c * Math.sin(n.yaw), Math.sin(n.pitch)];
}

/** Camera basis: right, up, and back (toward the camera). Well defined at the poles. */
export function basis(n: Pick<Nav, "yaw" | "pitch">): { right: V3; up: V3; back: V3 } {
  const back = eyeDir(n);
  const right: V3 = [-Math.sin(n.yaw), Math.cos(n.yaw), 0];
  const up: V3 = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ];
  return { right, up, back };
}

export function eye(n: Nav): V3 {
  const d = eyeDir(n);
  return [n.target[0] + d[0] * n.dist, n.target[1] + d[1] * n.dist, n.target[2] + d[2] * n.dist];
}

/** World height visible at the target plane: perspective and ortho frame the same. */
export function frustumHeight(n: Nav): number {
  return 2 * n.dist * Math.tan(((FOV / 2) * Math.PI) / 180);
}

export function orbit(n: Nav, dx: number, dy: number): Nav {
  const pitch = Math.max(-HALF, Math.min(HALF, n.pitch + dy * 0.008));
  return {
    ...n,
    yaw: n.yaw - dx * 0.008,
    pitch,
    ortho: n.autoOrtho ? false : n.ortho,
    autoOrtho: false,
    view: "user",
  };
}

/** Pan by screen pixels (`h` = viewport height in px). */
export function pan(n: Nav, dx: number, dy: number, h: number): Nav {
  const k = frustumHeight(n) / Math.max(1, h);
  const { right, up } = basis(n);
  return {
    ...n,
    target: [
      n.target[0] - (right[0] * dx - up[0] * dy) * k,
      n.target[1] - (right[1] * dx - up[1] * dy) * k,
      n.target[2] - (right[2] * dx - up[2] * dy) * k,
    ],
  };
}

/**
 * Zoom by `factor` (<1 zooms in) about the point under the cursor on the target plane, given in
 * normalized device coords. A homothety centered there, so that point stays under the cursor.
 */
export function zoomAt(n: Nav, factor: number, ndcX: number, ndcY: number, aspect: number): Nav {
  const f = Math.max(0.05, Math.min(20, factor));
  const hh = frustumHeight(n) / 2;
  const { right, up } = basis(n);
  const ox = ndcX * hh * aspect;
  const oy = ndcY * hh;
  const p: V3 = [
    n.target[0] + right[0] * ox + up[0] * oy,
    n.target[1] + right[1] * ox + up[1] * oy,
    n.target[2] + right[2] * ox + up[2] * oy,
  ];
  const dist = Math.max(1e-4, Math.min(1e4, n.dist * f));
  const g = dist / n.dist;
  return {
    ...n,
    dist,
    target: [
      p[0] + (n.target[0] - p[0]) * g,
      p[1] + (n.target[1] - p[1]) * g,
      p[2] + (n.target[2] - p[2]) * g,
    ],
  };
}

export function snapView(n: Nav, v: ViewName, autoPerspective = true): Nav {
  const s = VIEWS[v];
  return {
    ...n,
    yaw: s.yaw,
    pitch: s.pitch,
    view: v,
    ortho: autoPerspective ? true : n.ortho,
    autoOrtho: autoPerspective && !n.ortho ? true : n.autoOrtho,
  };
}

export function toggleOrtho(n: Nav): Nav {
  return { ...n, ortho: !n.ortho, autoOrtho: false };
}

export function frame(n: Nav, center: V3, radius: number, aspect = 1): Nav {
  return { ...n, target: center, dist: fitDist(radius, aspect) };
}

export function viewLabel(n: Nav): string {
  const name = n.view === "user" ? "User" : VIEWS[n.view].label;
  return `${name} ${n.ortho ? "Orthographic" : "Perspective"}`;
}

/** Numpad (and top-row digits, Blender's Emulate Numpad) to a nav change. */
export function navKey(n: Nav, code: string, ctrl: boolean): Nav | "frame" | null {
  const k = code.replace(/^(Numpad|Digit)/, "");
  switch (k) {
    case "1":
      return snapView(n, ctrl ? "back" : "front");
    case "3":
      return snapView(n, ctrl ? "left" : "right");
    case "7":
      return snapView(n, ctrl ? "bottom" : "top");
    case "5":
      return toggleOrtho(n);
    case "4":
      return { ...orbit(n, 0, 0), yaw: n.yaw + Math.PI / 12, view: "user" };
    case "6":
      return { ...orbit(n, 0, 0), yaw: n.yaw - Math.PI / 12, view: "user" };
    case "8":
      return orbit(n, 0, Math.PI / 12 / 0.008);
    case "2":
      return orbit(n, 0, -(Math.PI / 12) / 0.008);
    case "9":
      return { ...n, yaw: n.yaw + Math.PI, view: "user" };
    case "Decimal":
    case "Period":
    case "Home":
      return "frame";
  }
  return null;
}
