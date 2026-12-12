// Triangles with a normal per corner: meshes, arrow heads, hline planes.
//
// p0 = lit, roughness, emissive, 0

struct V {
  @builtin(position) clip: vec4<f32>,
  @location(0) world: vec3<f32>,
  @location(1) normal: vec3<f32>,
};

@vertex
fn vs(@location(0) pos: vec3<f32>, @location(1) normal: vec3<f32>) -> V {
  var o: V;
  o.world = pos;
  o.normal = normal;
  o.clip = G.view_proj * vec4<f32>(pos, 1.0);
  return o;
}

@fragment
fn fs(v: V) -> @location(0) vec4<f32> {
  var rgb = D.color.rgb;
  if (D.p0.x > 0.5) {
    let lin = to_linear(rgb);
    rgb = to_srgb(shade(v.normal, lin, v.world, D.p0.y) + lin * D.p0.z);
  }
  return vec4<f32>(rgb, D.color.a);
}

@fragment
fn fs_id(v: V) -> @location(0) vec4<f32> {
  return id_color(0u);
}
