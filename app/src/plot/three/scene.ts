import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { Line2 } from "three/addons/lines/webgpu/Line2.js";
import { LineSegments2 } from "three/addons/lines/webgpu/LineSegments2.js";
import * as THREE from "three/webgpu";
import { colormapRGBA, sampleColormap } from "../colormap";
import type { Series } from "../contract";
import { type AxisKey, type Extent, gridRange, type Scales } from "../data";
import type { Prim } from "../draw";
import type { Theme } from "../layout2d";
import { fwd, ticks } from "../scale";
import { basis, eye, FOV, frustumHeight, type Nav, type V3 } from "./nav";

/** Half sizes of the plot box in world units (X and Y square, Z a little flatter). */
export const HALF: V3 = [1, 1, 0.72];
const LOD_CELLS = 160_000;

export interface SceneData {
  series: Series[];
  extent: Extent;
  scales: Scales;
  colors: string[];
  hidden: Set<number>;
  hovered: number | null;
  dims: 2 | 3;
}

interface Entry {
  kind: Series["kind"];
  obj: THREE.Object3D;
  key: string;
  coarse?: THREE.Object3D;
  mats: THREE.Material[];
}

export type Backend = "WebGPU" | "WebGL2";

export class PlotScene {
  renderer: THREE.WebGPURenderer;
  scene = new THREE.Scene();
  persp = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
  orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  root = new THREE.Group();
  frameGroup = new THREE.Group();
  entries: (Entry | undefined)[] = [];
  data: SceneData | null = null;
  ready: Promise<Backend>;
  backend: Backend = "WebGL2";
  coarse = false;
  private gridKey = "";
  private gridMat: THREE.LineBasicMaterial;
  private edgeMat: THREE.LineBasicMaterial;
  private w = 1;
  private h = 1;

  constructor(canvas: HTMLCanvasElement | OffscreenCanvas, opts: { forceWebGL?: boolean; theme: Theme }) {
    this.renderer = new THREE.WebGPURenderer({
      canvas: canvas as HTMLCanvasElement,
      antialias: true,
      alpha: true,
      forceWebGL: opts.forceWebGL,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.scene.add(this.root, this.frameGroup);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x3a3a40, 1.6);
    hemi.position.set(0, 0, 1);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.5, -3, 4);
    const rim = new THREE.DirectionalLight(0xffffff, 0.7);
    rim.position.set(-3, 2.5, 1.5);
    this.scene.add(hemi, key, rim);
    this.gridMat = new THREE.LineBasicMaterial({ color: opts.theme.grid, transparent: true, opacity: 0.9 });
    this.edgeMat = new THREE.LineBasicMaterial({ color: opts.theme.frame });
    this.ready = this.renderer.init().then(() => {
      const b = (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend;
      this.backend = b ? "WebGPU" : "WebGL2";
      return this.backend;
    });
  }

  setTheme(t: Theme) {
    this.gridMat.color.set(t.grid);
    this.edgeMat.color.set(t.frame);
  }

  setSize(w: number, h: number, dpr: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.w, this.h, false);
  }

  /** Working-space value on `axis` to world coordinate. */
  world(axis: AxisKey, v: number): number {
    const i = axis === "x" ? 0 : axis === "y" ? 1 : 2;
    const e = this.data!.extent[axis];
    const w = fwd(v, this.data!.scales[axis]);
    return -HALF[i] + ((w - e[0]) / (e[1] - e[0] || 1)) * 2 * HALF[i];
  }
  private worldW(axis: AxisKey, w: number): number {
    const i = axis === "x" ? 0 : axis === "y" ? 1 : 2;
    const e = this.data!.extent[axis];
    return -HALF[i] + ((w - e[0]) / (e[1] - e[0] || 1)) * 2 * HALF[i];
  }

  setData(d: SceneData) {
    const prev = this.data;
    this.data = d;
    const extentChanged =
      !prev || JSON.stringify([prev.extent, prev.scales]) !== JSON.stringify([d.extent, d.scales]);
    d.series.forEach((s, i) => {
      const e = this.entries[i];
      const key = shapeKey(s);
      if (e && e.kind === s.kind && e.key === key && (s.kind === "surface" || s.kind === "points")) {
        this.updateInPlace(e, s, d.colors[i]!);
      } else {
        if (e) this.disposeEntry(e);
        this.entries[i] = this.build(s, d.colors[i]!);
        this.root.add(this.entries[i]!.obj);
      }
    });
    for (let i = d.series.length; i < this.entries.length; i++) {
      const e = this.entries[i];
      if (e) this.disposeEntry(e);
    }
    this.entries.length = d.series.length;
    if (extentChanged) this.gridKey = "";
    this.applyStyle();
  }

  applyStyle() {
    const d = this.data;
    if (!d) return;
    this.entries.forEach((e, i) => {
      if (!e) return;
      const vis = !d.hidden.has(i);
      const dim = d.hovered != null && d.hovered !== i;
      const hot = d.hovered === i;
      e.obj.visible = vis && !(this.coarse && e.coarse);
      if (e.coarse) e.coarse.visible = vis && this.coarse;
      for (const m of e.mats) {
        const base = (m.userData.baseOpacity as number | undefined) ?? 1;
        m.transparent = dim || base < 1;
        m.opacity = dim ? base * 0.22 : base;
        m.depthWrite = !dim && base >= 1;
        if ("linewidth" in m && m.userData.baseWidth)
          (m as THREE.Line2NodeMaterial).linewidth = (m.userData.baseWidth as number) * (hot ? 1.8 : 1);
        if ("emissive" in m)
          (m as THREE.MeshStandardMaterial).emissive.set(hot ? (m.userData.hotColor ?? 0x222222) : 0x000000);
        if ("emissiveIntensity" in m) (m as THREE.MeshStandardMaterial).emissiveIntensity = hot ? 0.18 : 0;
        m.needsUpdate = true;
      }
    });
  }

  setCoarse(on: boolean) {
    if (this.coarse === on) return;
    this.coarse = on;
    this.applyStyle();
  }

  private pt(x: number, y: number, z: number): V3 {
    const zz = this.data!.dims === 3 && Number.isFinite(z) ? this.world("z", z) : -HALF[2];
    return [this.world("x", x), this.world("y", y), zz];
  }

  private stdMat(color: string, opts: THREE.MeshStandardMaterialParameters = {}) {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.5,
      metalness: 0.05,
      side: THREE.DoubleSide,
      ...opts,
    });
    // Vertex-colored surfaces only lift a little on hover, so the colormap still reads.
    m.userData.hotColor = opts.vertexColors
      ? new THREE.Color(0x4a4a4a)
      : new THREE.Color(color).multiplyScalar(0.6);
    return m;
  }

  private lineMat(color: string, width: number, dashed = false) {
    const m = new THREE.Line2NodeMaterial({
      color,
      linewidth: width,
      dashed,
      dashSize: 0.06,
      gapSize: 0.04,
      worldUnits: false,
    });
    m.userData.baseWidth = width;
    return m;
  }

  private build(s: Series, color: string): Entry {
    const mats: THREE.Material[] = [];
    const g = new THREE.Group();
    let coarse: THREE.Object3D | undefined;
    switch (s.kind) {
      case "line": {
        const mat = this.lineMat(color, 2.5, s.dashed);
        mats.push(mat);
        let run: number[] = [];
        const flush = () => {
          if (run.length >= 6) {
            const geo = new LineGeometry();
            geo.setPositions(run);
            const l = new Line2(geo, mat);
            if (s.dashed) l.computeLineDistances();
            g.add(l);
          }
          run = [];
        };
        for (let k = 0; k < s.x.length; k++) {
          const p = this.pt(s.x[k]!, s.y[k]!, s.z?.[k] ?? Number.NaN);
          if (p.every(Number.isFinite)) run.push(...p);
          else flush();
        }
        flush();
        break;
      }
      case "points": {
        const mat = this.stdMat(color, { roughness: 0.35 });
        mats.push(mat);
        const geo = s.measured ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 2);
        const inst = new THREE.InstancedMesh(geo, mat, s.x.length);
        g.add(inst);
        this.placePoints(inst, s);
        break;
      }
      case "surface": {
        const mat = this.stdMat("#ffffff", { vertexColors: true, roughness: 0.55 });
        mats.push(mat);
        g.add(new THREE.Mesh(this.surfaceGeometry(s, 1), mat));
        if (s.nx * s.ny > LOD_CELLS) {
          const stride = Math.ceil(Math.sqrt((s.nx * s.ny) / 40_000));
          coarse = new THREE.Mesh(this.surfaceGeometry(s, stride), mat);
          coarse.visible = false;
        }
        break;
      }
      case "heatmap": {
        const [lo, hi] = gridRange(s.v);
        const tex = new THREE.DataTexture(
          colormapRGBA(s.v, lo, hi, s.colormap),
          s.nx,
          s.ny,
          THREE.RGBAFormat,
        );
        tex.colorSpace = THREE.SRGBColorSpace;
        const small = s.nx * s.ny < 40_000;
        tex.magFilter = small ? THREE.NearestFilter : THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true });
        mats.push(mat);
        const x0 = this.world("x", s.x[0]);
        const x1 = this.world("x", s.x[1]);
        const y0 = this.world("y", s.y[0]);
        const y1 = this.world("y", s.y[1]);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0)), mat);
        plane.position.set((x0 + x1) / 2, (y0 + y1) / 2, -HALF[2] + 0.002);
        g.add(plane);
        break;
      }
      case "vectors": {
        const dims = this.data!.dims;
        const seg: number[] = [];
        const heads: { at: V3; dir: THREE.Vector3; len: number }[] = [];
        for (let k = 0; k + dims <= s.origins.length; k += dims) {
          const oz = dims === 3 ? s.origins[k + 2]! : Number.NaN;
          const dz = dims === 3 ? s.dirs[k + 2]! : 0;
          const a = this.pt(s.origins[k]!, s.origins[k + 1]!, oz);
          const b = this.pt(s.origins[k]! + s.dirs[k]!, s.origins[k + 1]! + s.dirs[k + 1]!, oz + dz);
          if (![...a, ...b].every(Number.isFinite)) continue;
          seg.push(...a, ...b);
          const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          const len = dir.length();
          if (len > 1e-9) heads.push({ at: b, dir: dir.normalize(), len });
        }
        const mat = this.lineMat(color, 2);
        mats.push(mat);
        if (seg.length) {
          const geo = new LineSegmentsGeometry();
          geo.setPositions(seg);
          g.add(new LineSegments2(geo, mat));
        }
        const cone = new THREE.ConeGeometry(0.028, 0.085, 14);
        cone.translate(0, -0.0425, 0);
        const hm = this.stdMat(color);
        mats.push(hm);
        const inst = new THREE.InstancedMesh(cone, hm, Math.max(1, heads.length));
        inst.count = heads.length;
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const up = new THREE.Vector3(0, 1, 0);
        heads.forEach((h, k) => {
          q.setFromUnitVectors(up, h.dir);
          const sc = Math.min(1, h.len / 0.12);
          m.compose(new THREE.Vector3(...h.at), q, new THREE.Vector3(sc, sc, sc));
          inst.setMatrixAt(k, m);
        });
        g.add(inst);
        break;
      }
      case "mesh": {
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(s.positions.length);
        for (let k = 0; k + 2 < s.positions.length; k += 3) {
          const p = this.pt(s.positions[k]!, s.positions[k + 1]!, s.positions[k + 2]!);
          pos.set(p, k);
        }
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        if (s.indices) geo.setIndex(new THREE.BufferAttribute(s.indices, 1));
        geo.computeVertexNormals();
        const mat = this.stdMat(color, { roughness: 0.45, flatShading: !s.normals });
        mats.push(mat);
        g.add(new THREE.Mesh(geo, mat));
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo, 25),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }),
        );
        edges.material.userData.baseOpacity = 0.55;
        mats.push(edges.material);
        g.add(edges);
        break;
      }
      case "hline": {
        const z = this.data!.dims === 3 ? this.world("z", s.y) : this.world("y", s.y);
        const fill = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        fill.userData.baseOpacity = 0.1;
        mats.push(fill);
        const border = this.lineMat(color, 1.5, true);
        mats.push(border);
        if (this.data!.dims === 3) {
          const p = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF[0], 2 * HALF[1]), fill);
          p.position.z = z;
          g.add(p);
          const geo = new LineGeometry();
          const [hx, hy] = HALF;
          geo.setPositions([-hx, -hy, z, hx, -hy, z, hx, hy, z, -hx, hy, z, -hx, -hy, z]);
          const l = new Line2(geo, border);
          l.computeLineDistances();
          g.add(l);
        } else {
          const geo = new LineGeometry();
          geo.setPositions([-HALF[0], z, -HALF[2], HALF[0], z, -HALF[2]]);
          const l = new Line2(geo, border);
          l.computeLineDistances();
          g.add(l);
        }
        break;
      }
    }
    if (coarse) this.root.add(coarse);
    return { kind: s.kind, obj: g, key: shapeKey(s), coarse, mats };
  }

  private placePoints(inst: THREE.InstancedMesh, s: Extract<Series, { kind: "points" }>) {
    const m = new THREE.Matrix4();
    const r = (s.size ?? 3.5) * 0.0075;
    let n = 0;
    for (let k = 0; k < s.x.length; k++) {
      const p = this.pt(s.x[k]!, s.y[k]!, s.z?.[k] ?? Number.NaN);
      if (!p.every(Number.isFinite)) continue;
      m.makeScale(r, r, r).setPosition(...p);
      inst.setMatrixAt(n++, m);
    }
    inst.count = n;
    inst.instanceMatrix.needsUpdate = true;
  }

  private surfaceGeometry(s: Extract<Series, { kind: "surface" }>, stride: number): THREE.BufferGeometry {
    const nx = Math.floor((s.nx - 1) / stride) + 1;
    const ny = Math.floor((s.ny - 1) / stride) + 1;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nx * ny * 3), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(nx * ny * 3), 3));
    geo.userData = { stride, nx, ny };
    this.fillSurface(geo, s);
    return geo;
  }

  private fillSurface(geo: THREE.BufferGeometry, s: Extract<Series, { kind: "surface" }>) {
    const { stride, nx, ny } = geo.userData as { stride: number; nx: number; ny: number };
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const col = geo.getAttribute("color") as THREE.BufferAttribute;
    const [lo, hi] = gridRange(s.z);
    const span = hi - lo || 1;
    const lin = new THREE.Color();
    const ok = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const sj = Math.min(s.ny - 1, j * stride);
      const yv = s.y[0] + ((s.y[1] - s.y[0]) * sj) / Math.max(1, s.ny - 1);
      const wy = this.world("y", yv);
      for (let i = 0; i < nx; i++) {
        const si = Math.min(s.nx - 1, i * stride);
        const xv = s.x[0] + ((s.x[1] - s.x[0]) * si) / Math.max(1, s.nx - 1);
        const zv = s.z[sj * s.nx + si]!;
        const k = j * nx + i;
        const wz = this.world("z", zv);
        ok[k] = Number.isFinite(wz) ? 1 : 0;
        pos.setXYZ(k, this.world("x", xv), wy, ok[k] ? wz : 0);
        const [r, g, b] = sampleColormap(s.colormap, (zv - lo) / span);
        lin.setRGB(r, g, b, THREE.SRGBColorSpace);
        col.setXYZ(k, lin.r, lin.g, lin.b);
      }
    }
    const idx: number[] = [];
    for (let j = 0; j + 1 < ny; j++)
      for (let i = 0; i + 1 < nx; i++) {
        const a = j * nx + i;
        const b = a + 1;
        const c = a + nx;
        const d = c + 1;
        if (ok[a] && ok[b] && ok[d]) idx.push(a, b, d);
        if (ok[a] && ok[d] && ok[c]) idx.push(a, d, c);
      }
    const prevLen = geo.index?.count ?? -1;
    if (prevLen === idx.length && geo.index) {
      (geo.index.array as Uint32Array).set(idx);
      geo.index.needsUpdate = true;
    } else geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  private updateInPlace(e: Entry, s: Series, color: string) {
    if (s.kind === "surface") {
      for (const o of [e.obj.children[0], e.coarse])
        if (o instanceof THREE.Mesh) this.fillSurface(o.geometry, s);
    } else if (s.kind === "points") {
      const inst = e.obj.children[0] as THREE.InstancedMesh;
      this.placePoints(inst, s);
      (inst.material as THREE.MeshStandardMaterial).color.set(color);
    }
  }

  private disposeEntry(e: Entry) {
    const kill = (o: THREE.Object3D) => {
      o.removeFromParent();
      o.traverse((c) => {
        const g = (c as THREE.Mesh).geometry;
        if (g) g.dispose();
        const m = (c as THREE.Mesh).material as THREE.Material | undefined;
        if (m && "map" in m && (m as THREE.MeshBasicMaterial).map)
          (m as THREE.MeshBasicMaterial).map?.dispose();
      });
    };
    kill(e.obj);
    if (e.coarse) kill(e.coarse);
    for (const m of e.mats) m.dispose();
  }

  /** Box edges plus grid lines on the three faces facing away from the camera. */
  private updateFrame(n: Nav) {
    const d = this.data;
    if (!d) return;
    const ev = eye(n);
    const back = ([0, 1, 2] as const).map((i) => (ev[i] > 0 ? -1 : 1));
    const key = `${back.join()}|${d.dims}`;
    if (key === this.gridKey) return;
    this.gridKey = key;
    for (const c of [...this.frameGroup.children]) {
      c.removeFromParent();
      (c as THREE.LineSegments).geometry.dispose();
    }
    const [hx, hy, hz] = HALF;
    const t = (a: AxisKey) => ticks(d.extent[a][0], d.extent[a][1], d.scales[a], 6).filter((k) => !k.minor);
    const tx = t("x").map((k) => this.worldW("x", k.w));
    const ty = t("y").map((k) => this.worldW("y", k.w));
    const tz = d.dims === 3 ? t("z").map((k) => this.worldW("z", k.w)) : [];
    const g: number[] = [];
    const seg = (a: V3, b: V3) => g.push(...a, ...b);
    const [bx, by, bz] = [back[0]! * hx, back[1]! * hy, d.dims === 3 ? back[2]! * hz : -hz];
    // Floor (or ceiling) pane: z = bz.
    for (const x of tx) seg([x, -hy, bz], [x, hy, bz]);
    for (const y of ty) seg([-hx, y, bz], [hx, y, bz]);
    if (d.dims === 3) {
      // Wall x = bx and wall y = by.
      for (const y of ty) seg([bx, y, -hz], [bx, y, hz]);
      for (const z of tz) seg([bx, -hy, z], [bx, hy, z]);
      for (const x of tx) seg([x, by, -hz], [x, by, hz]);
      for (const z of tz) seg([-hx, by, z], [hx, by, z]);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(g, 3));
    this.frameGroup.add(new THREE.LineSegments(gg, this.gridMat));
    const box = new THREE.BoxGeometry(2 * hx, 2 * hy, d.dims === 3 ? 2 * hz : 0.0001);
    if (d.dims !== 3) box.translate(0, 0, -hz);
    this.frameGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(box), this.edgeMat));
    box.dispose();
  }

  camera(n: Nav): THREE.Camera {
    const { right, up, back } = basis(n);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...right),
      new THREE.Vector3(...up),
      new THREE.Vector3(...back),
    );
    const cam = n.ortho ? this.orthoCam : this.persp;
    cam.quaternion.setFromRotationMatrix(m);
    cam.position.set(...eye(n));
    const aspect = this.w / this.h;
    if (n.ortho) {
      const hh = frustumHeight(n) / 2;
      Object.assign(this.orthoCam, {
        left: -hh * aspect,
        right: hh * aspect,
        top: hh,
        bottom: -hh,
        near: -n.dist * 4 - 20,
        far: n.dist * 4 + 20,
      });
    } else {
      this.persp.aspect = aspect;
      this.persp.near = Math.max(0.001, n.dist * 0.01);
      this.persp.far = n.dist * 20 + 20;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return cam;
  }

  render(n: Nav) {
    if (!this.data) return;
    this.updateFrame(n);
    this.renderer.render(this.scene, this.camera(n));
  }

  /** Tick labels and axis titles as 2D prims for the overlay canvas and for export. */
  labels(
    n: Nav,
    axisColor: Partial<Record<AxisKey, string>>,
    titles: Partial<Record<AxisKey, string>>,
    th: Theme,
  ): Prim[] {
    const d = this.data;
    if (!d) return [];
    const cam = this.camera(n);
    const v = new THREE.Vector3();
    const proj = (p: V3): [number, number, number] => {
      v.set(...p).project(cam);
      return [(v.x * 0.5 + 0.5) * this.w, (-v.y * 0.5 + 0.5) * this.h, v.z];
    };
    const ev = eye(n);
    const [hx, hy, hz] = HALF;
    const front = ([0, 1, 2] as const).map((i) => (ev[i] > 0 ? 1 : -1));
    const center = proj([0, 0, 0]);
    const out: Prim[] = [];
    const zb = d.dims === 3 ? -hz : -hz;
    // Each axis: the box edge to label, and an outward direction in world space.
    const edges: Record<AxisKey, { a: (t: number) => V3; out: V3 } | null> = {
      x: { a: (t) => [t, front[1]! * hy, zb], out: [0, front[1]!, 0] },
      y: { a: (t) => [front[0]! * hx, t, zb], out: [front[0]!, 0, 0] },
      z: null,
    };
    if (d.dims === 3) {
      // The vertical edge furthest left on screen among the four.
      let best: V3 = [hx, hy, 0];
      let bx = Number.POSITIVE_INFINITY;
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) {
          const p = proj([sx * hx, sy * hy, 0]);
          if (p[0] < bx) {
            bx = p[0];
            best = [sx * hx, sy * hy, 0];
          }
        }
      const bb = best;
      edges.z = { a: (t) => [bb[0], bb[1], t], out: [Math.sign(bb[0]), Math.sign(bb[1]), 0] };
    }
    for (const ax of ["x", "y", "z"] as AxisKey[]) {
      const e = edges[ax];
      if (!e) continue;
      const i = ax === "x" ? 0 : ax === "y" ? 1 : 2;
      const p0 = proj(e.a(-HALF[i]));
      const p1 = proj(e.a(HALF[i]));
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len < 40) continue;
      const [e0, e1] = d.extent[ax];
      const tk = ticks(e0, e1, d.scales[ax], Math.max(3, Math.min(7, Math.round(len / 70)))).filter(
        // The bottom z tick sits on the corner the x and y labels share.
        (k) => !k.minor && !(ax === "z" && k.w - e0 < (e1 - e0) * 0.06),
      );
      const off = 0.09;
      let mx = 0;
      for (const k of tk) {
        const wv = this.worldW(ax, k.w);
        const base = e.a(wv);
        const p = proj([base[0] + e.out[0] * off, base[1] + e.out[1] * off, base[2] + e.out[2] * off]);
        mx += p[0];
        const dx = p[0] - center[0];
        const anchor = Math.abs(dx) < 12 ? "middle" : dx < 0 ? "end" : "start";
        out.push({
          t: "text",
          x: p[0],
          y: p[1],
          s: k.sup ? "10" : k.label,
          sup: k.sup,
          size: 11,
          color: th.muted,
          anchor,
          baseline: "middle",
        });
      }
      if (titles[ax] && tk.length) {
        const mid = e.a(0);
        const far = 0.32;
        const p = proj([mid[0] + e.out[0] * far, mid[1] + e.out[1] * far, mid[2] + e.out[2] * far]);
        const dx = p[0] - center[0];
        const ang = (Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180) / Math.PI;
        const rot = ax === "z" ? -90 : ang > 90 ? ang - 180 : ang < -90 ? ang + 180 : ang;
        out.push({
          t: "text",
          x: ax === "z" ? Math.max(14, Math.min(p[0], mx / tk.length - 30)) : p[0],
          y: p[1],
          s: titles[ax]!,
          size: 12,
          weight: 600,
          color: axisColor[ax] ?? th.ink,
          anchor:
            ax === "z"
              ? "middle"
              : Math.abs(dx) < 30 || Math.abs(rot) > 8
                ? "middle"
                : dx < 0
                  ? "end"
                  : "start",
          baseline: "middle",
          rot: ax === "z" ? -90 : Math.abs(rot) > 8 ? rot : 0,
        });
      }
    }
    return out;
  }

  /** Renders one frame into a render target and returns it as top-down RGBA bytes. */
  async snapshot(n: Nav, w: number, h: number): Promise<Uint8ClampedArray> {
    this.setSize(w, h, 1);
    const rt = new THREE.RenderTarget(w, h, {
      samples: 4,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
    });
    this.updateFrame(n);
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, this.camera(n));
    const px = (await this.renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h)) as Uint8Array;
    this.renderer.setRenderTarget(null);
    rt.dispose();
    const out = new Uint8ClampedArray(w * h * 4);
    const row = w * 4;
    // WebGL reads bottom-up; WebGPU top-down.
    const flip = this.backend === "WebGL2";
    for (let j = 0; j < h; j++) out.set(px.subarray(j * row, (j + 1) * row), (flip ? h - 1 - j : j) * row);
    return out;
  }

  dispose() {
    for (const e of this.entries) if (e) this.disposeEntry(e);
    this.renderer.dispose();
  }
}

function shapeKey(s: Series): string {
  switch (s.kind) {
    case "surface":
      return `${s.nx}x${s.ny}`;
    case "points":
      return `${s.x.length}:${s.measured ? 1 : 0}`;
    default:
      return "";
  }
}

export const unitBoxRadius = Math.hypot(...HALF);
