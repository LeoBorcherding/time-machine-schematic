// Shared by every pipeline. Colors are sRGB-encoded in and out; lighting happens in linear.
struct Globals {
  view_proj: mat4x4<f32>,
  cam_right: vec4<f32>,
  cam_up: vec4<f32>,
  // xyz toward the camera; w = 1 for an orthographic view.
  cam_back: vec4<f32>,
  eye: vec4<f32>,
  // width, height (px), device pixel ratio, extra pick radius (px).
  viewport: vec4<f32>,
  // x = colormap rows in the LUT, y = wireframe, z = contour count, w = 1 when drawing ids.
  misc: vec4<f32>,
};

struct Draw {
  // sRGB rgb, alpha.
  color: vec4<f32>,
  p0: vec4<f32>,
  p1: vec4<f32>,
  p2: vec4<f32>,
  p3: vec4<f32>,
  p4: vec4<f32>,
  p5: vec4<f32>,
  p6: vec4<f32>,
  // x = series index + 1.
  ids: vec4<u32>,
};

@group(0) @binding(0) var<uniform> G: Globals;
@group(0) @binding(1) var lut: texture_2d<f32>;
@group(0) @binding(2) var lut_samp: sampler;
@group(1) @binding(0) var<uniform> D: Draw;
@group(1) @binding(1) var grid: texture_2d<f32>;

const BAD_BELOW: f32 = -1.0e38;
const BAD_COLOR: vec3<f32> = vec3<f32>(0.886, 0.294, 0.290);

fn to_linear(c: vec3<f32>) -> vec3<f32> {
  return pow(max(c, vec3<f32>(0.0)), vec3<f32>(2.2));
}
fn to_srgb(c: vec3<f32>) -> vec3<f32> {
  return pow(clamp(c, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(1.0 / 2.2));
}

// Series index and element index packed into an RGBA8 id texel.
fn id_color(element: u32) -> vec4<f32> {
  let e = element & 0xffffffu;
  return vec4<f32>(
    f32(D.ids.x & 0xffu),
    f32(e & 0xffu),
    f32((e >> 8u) & 0xffu),
    f32((e >> 16u) & 0xffu),
  ) / 255.0;
}

fn view_dir(pos: vec3<f32>) -> vec3<f32> {
  if (G.cam_back.w > 0.5) {
    return G.cam_back.xyz;
  }
  return normalize(G.eye.xyz - pos);
}

// Two-sided studio lighting: a sky/ground hemisphere, a key from the front left, a rim.
fn shade(n_in: vec3<f32>, base: vec3<f32>, pos: vec3<f32>, rough: f32) -> vec3<f32> {
  let v = view_dir(pos);
  var n = normalize(n_in);
  if (dot(n, v) < 0.0) {
    n = -n;
  }
  let key = normalize(vec3<f32>(2.5, -3.0, 4.0));
  let rim = normalize(vec3<f32>(-3.0, 2.5, 1.5));
  let hemi = mix(vec3<f32>(0.20, 0.20, 0.23), vec3<f32>(0.62), n.z * 0.5 + 0.5);
  let diffuse = hemi + vec3<f32>(0.62) * max(dot(n, key), 0.0) + vec3<f32>(0.2) * max(dot(n, rim), 0.0);
  let h = normalize(key + v);
  let spec = pow(max(dot(n, h), 0.0), mix(64.0, 12.0, rough)) * mix(0.25, 0.05, rough);
  return base * diffuse + vec3<f32>(spec);
}

// Data value to world along one axis; a = (extent lo, 1 / extent span, log flag, box half size).
fn axis_world(v: f32, a: vec4<f32>) -> f32 {
  var w = v;
  if (a.z > 0.5) {
    w = log(max(v, 1.0e-38)) * 0.4342944819;
  }
  return ((w - a.x) * a.y * 2.0 - 1.0) * a.w;
}

fn colormap(t: f32, row: f32) -> vec3<f32> {
  let u = clamp(t, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0;
  return textureSampleLevel(lut, lut_samp, vec2<f32>(u, (row + 0.5) / G.misc.x), 0.0).rgb;
}
