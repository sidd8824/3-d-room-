// More yarn lies along the sightline at a fold than through a flat panel.
// Keep the effect bounded at the silhouette to avoid opaque stripes.
export function finishVoile(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float slant = 1.0 - abs(dot(normalize(vViewPosition), normal));
      diffuseColor.a += (1.0 - diffuseColor.a) * 0.25 * slant * slant;
      #include <opaque_fragment>
    `);
  };
}
