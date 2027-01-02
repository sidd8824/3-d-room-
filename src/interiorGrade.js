// Both suites grade linear HDR before ACES. Anchor black at zero so the
// upholstery retains its folds even when the bedside lamps are the only fill.
export function interiorGrade({ detail, vignette, shadowLift }) {
  return {
    uniforms: {
      tDiffuse: { value: null },
      detailGain: { value: detail },
      vignette: { value: vignette },
      shadowLift: { value: shadowLift },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float detailGain, vignette, shadowLift;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(tDiffuse, vUv);
        vec2 stepUV = 1.0 / vec2(textureSize(tDiffuse, 0));
        vec2 dx = vec2(stepUV.x, 0.);
        vec2 dy = vec2(0., stepUV.y);
        vec3 mean = .25 * (texture2D(tDiffuse,vUv+dx).rgb + texture2D(tDiffuse,vUv-dx).rgb
                         + texture2D(tDiffuse,vUv+dy).rgb + texture2D(tDiffuse,vUv-dy).rgb);
        vec3 detail = tex.rgb - mean;
        float edge = length(detail) / (.08 + length(tex.rgb));
        vec3 c = max(vec3(0.), tex.rgb + detailGain * detail * (1. - smoothstep(.04,.21,edge)));

        // Leave grazing metal highlights and lit diffusers out of the
        // shadow correction. Keep a hint of cool sky in indirect light.
        float y = dot(c, vec3(.2126,.7152,.0722));
        float shade = 1. - smoothstep(.01,.18,y);
        float sun = smoothstep(.14,.65,y);
        c = mix(vec3(y),c,.94 - .07 * shade);
        c *= 1. + shade * (vec3(shadowLift) + vec3(-.038,.005,.085))
                + sun * vec3(.014,.002,-.014);
        vec2 d = (vUv - .5) * vec2(1.25,1.);
        c *= 1. - vignette * smoothstep(.21,.84,dot(d,d));
        gl_FragColor = vec4(c,tex.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };
}
