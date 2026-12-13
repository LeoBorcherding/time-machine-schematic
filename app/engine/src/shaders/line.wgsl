// Screen-space thick lines: one instanced quad per segment, shaped into a round-capped capsule
// in the fragment stage, with dashes measured along the line.
//
// p0 = width (px), dash on, dash off (0 = solid; same units as the instance distances), depth bias

struct V {
  @builtin(position) clip: vec4<f32>,
  // along, across (px from the segment start / axis), segment length (px), half width (px)
  @location(0) local: vec4<f32>,
  @location(1) dist: f32,
  @location(2) @interpolate(flat) element: u32,
  // sRGB; the series color, or the per-point colormap blended along the segment.
  @location(3) tint: vec3<f32>,
};

struct Inst {
  @location(0) p0: vec4<f32>,
  @location(1) p1: vec4<f32>,
  @location(2) element: u32,
};

@vertex
fn vs(@builtin(vertex_index) vi: u32, s: Inst) -> V {
  var a = G.view_proj * vec4<f32>(s.p0.xyz, 1.0);
  var b = G.view_proj * vec4<f32>(s.p1.xyz, 1.0);
  var da = s.p0.w;
  var db = s.p1.w;
  // Clip against the near plane so a segment through the camera does not fold over.
  let near = 1.0e-4;
  if (a.w < near && b.w < near) {
    var o: V;
    o.clip = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    return o;
  }
  if (a.w < near) {
    let t = (near - a.w) / (b.w - a.w);
    a = mix(a, b, t);
    da = mix(da, db, t);
  } else if (b.w < near) {
    let t = (near - b.w) / (a.w - b.w);
    b = mix(b, a, t);
    db = mix(db, da, t);
  }
  let half_vp = G.viewport.xy * 0.5;
  let sa = a.xy / a.w * half_vp;
  let sb = b.xy / b.w * half_vp;
  let delta = sb - sa;
  let len = length(delta);
  var dir = vec2<f32>(1.0, 0.0);
  if (len > 1.0e-5) {
    dir = delta / len;
  }
  let nrm = vec2<f32>(-dir.y, dir.x);
  let hw = D.p0.x * G.viewport.z * 0.5 + G.viewport.w;
  let ext = hw + 1.0;
  let end = f32(vi & 1u);
  let side = f32(vi >> 1u) * 2.0 - 1.0;
  let along = mix(-ext, len + ext, end);
  let pos = sa + dir * along + nrm * side * ext;
  let t = clamp(along / max(len, 1.0e-5), 0.0, 1.0);
  let w = mix(a.w, b.w, t);
  let z = mix(a.z / a.w, b.z / b.w, t);
  var o: V;
  o.clip = vec4<f32>(pos / half_vp * w, (z - D.p0.w) * w, w);
  o.local = vec4<f32>(along, side * ext, len, hw);
  o.dist = mix(da, db, along / max(len, 1.0e-5));
  o.element = s.element;
  o.tint = mix(point_tint(s.element, D.color.rgb), point_tint(s.element + 1u, D.color.rgb), t);
  return o;
}

fn coverage(v: V) -> f32 {
  let along = v.local.x;
  let off = vec2<f32>(max(max(-along, along - v.local.z), 0.0), v.local.y);
  var a = clamp(v.local.w - length(off) + 0.5, 0.0, 1.0);
  let period = D.p0.y + D.p0.z;
  if (D.p0.z > 0.0 && period > 0.0) {
    let m = v.dist - floor(v.dist / period) * period;
    let fw = max(fwidth(v.dist), 1.0e-6);
    a *= clamp((D.p0.y - m) / fw + 0.5, 0.0, 1.0) * clamp(m / fw + 0.5, 0.0, 1.0);
  }
  return a;
}

@fragment
fn fs(v: V) -> @location(0) vec4<f32> {
  let a = coverage(v) * D.color.a;
  if (a < 0.004) {
    discard;
  }
  return vec4<f32>(v.tint, a);
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  if (coverage(v) < 0.5) {
    discard;
  }
  return id_color(v.element);
}
