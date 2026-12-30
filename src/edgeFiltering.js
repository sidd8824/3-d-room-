// Keep narrow metal highlights broad enough to survive small camera rotations.
// Leave glass, mirrors and nonmetal finishes alone.
export function filterMetalTrim(scene) {
  scene.traverse(({material}) => {
    if (!material) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      if (!m?.isMeshStandardMaterial || m.metalness < 0.5 || m.transparent ||
          m.roughness === 0 || /mirror/i.test(m.name)) continue;
      m.roughness = Math.max(m.roughness, 0.27);
      if (m.clearcoat > 0) m.clearcoatRoughness = Math.max(m.clearcoatRoughness, 0.22);
    }
  });
}
