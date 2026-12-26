// Mist, sun glow and leaf light, shared by every material (also Grok's stream): replaces three.js's own fog and tone chunks.
import * as THREE from 'three';
export const SUN = new THREE.Vector3(.24, .60, 1).normalize();
const v = (a) => `vec3(${a.map((x) => x.toFixed(4)).join()})`;
export const AIR = `
vec3 airColor(vec3 dir, float haze) {
  float a = acos(clamp(dot(dir, ${v(SUN.toArray())}), -1., 1.));
  float flatA = length(vec2(a * .72, max(0., .12 - dir.y) * .5));
  float glow = exp(-pow(flatA / .62, 1.6));
  return mix(${v([.27, .38, .33])}, ${v([1.15, .88, .45])}, glow) * (.68 + .34 * glow);
}
vec3 grade(vec3 c) { float l = dot(c, vec3(.2126, .7152, .0722)); return max(mix(vec3(l), c, 1.14), 0.); }
`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vAir;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvAir = mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vAir;\n${AIR}\n#endif`;
C.fog_fragment = '';
C.tonemapping_fragment = `
#ifdef USE_FOG
{ float D = length(vAir); vec3 dir = (vec4(vAir / D, 0.) * viewMatrix).xyz;
  float haze = 1. - exp(-pow(max(D - 7., 0.) / 38., 1.35));
  #ifdef ADDITIVE_AIR
  gl_FragColor.a *= 1. - haze;
  #else
  gl_FragColor.rgb = grade(mix(gl_FragColor.rgb, airColor(dir, haze), haze));
  #endif
}
#endif
#if defined( TONE_MAPPING )
gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`;

// Leaf light: sunlight broken up by the canopy above, moving very slightly in the breeze.
export const time = { value: 0 }, lap = { value: 0 }, lightMap = { value: null };
export function lit(m, { vert = '', vertPars = '', color = '', pars = '', back = 0, sway = '' , uniforms = {}, normal = '' } = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uLap: lap, uLight: lightMap }, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime, uLap; varying vec3 vW; varying vec3 vL;\n${vertPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvL = position; ${vert}`)
      .replace('#include <project_vertex>', `
        vec4 wp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        wp = modelMatrix * wp; ${sway}
        vW = wp.xyz; vW.y -= wp.z * .01; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTime, uLap; uniform sampler2D uLight; varying vec3 vW; varying vec3 vL;\n${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec2 g = vW.xz - vW.y * ${(SUN.x / SUN.y).toFixed(4)} * vec2(1., ${(SUN.z / SUN.x).toFixed(4)});
          float k = texture2D(uLight, g * .05 + vec2(sin(uTime * .5) * .004, 0.)).r;
          k = mix(k, 1., .10); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k;
          ${back ? `vec3 toEye = normalize(vViewPosition); float th = pow(max(dot(-toEye, (viewMatrix * vec4(${v(SUN.toArray())}, 0.)).xyz), 0.), 2.);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .86, .5) * (${back.toFixed(2)} * (.25 + th) * (.25 + k));` : ''}
        }`);
  };
  m.customProgramCacheKey = () => vert + color + sway + back + normal + pars;
  return m;
}
