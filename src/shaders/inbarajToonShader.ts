import * as THREE from "three";

export const INBARAJ_SHADER_CONFIG = {
  toonBands: [96, 178, 232, 255] as const,
  shadowTintHex: "#8D79BA",
  shadowFloorFactor: 0.42,
  cyanRimHex: "#00F0FF",
  magentaRimHex: "#FF2A85",
  rimPower: 3.1,
  rimStrength: 0.78,
  outlineColorHex: "#12071E",
  outlineWidth: 0.009,
  normalScale: 0.65,
  lights: {
    keyColor: "#FFF2D8",
    keyIntensity: 2.35,
    keyPosition: [2.8, 3.6, 3.2] as const,
    cyanRimColor: "#00F0FF",
    cyanRimIntensity: 2.1,
    cyanRimPosition: [-2.6, 2.3, -2.8] as const,
    magentaKickerColor: "#FF2A85",
    magentaKickerIntensity: 1.05,
    magentaKickerPosition: [2.4, 1.5, -2.6] as const,
    hemiSkyColor: "#DCEBFF",
    hemiGroundColor: "#421D5E",
    hemiIntensity: 0.72,
  },
} as const;

export interface ArcadeToonUniforms {
  uShadowTint: { value: THREE.Color };
  uShadowFloor: { value: number };
  uCyanRimColor: { value: THREE.Color };
  uMagentaRimColor: { value: THREE.Color };
  uRimPower: { value: number };
  uRimStrength: { value: number };
  uOverdriveBoost: { value: number };
}

export function createToonGradientTexture(): THREE.DataTexture {
  const bands = INBARAJ_SHADER_CONFIG.toonBands;
  const data = new Uint8Array(bands.length * 4);
  for (let i = 0; i < bands.length; i++) {
    const v = bands[i];
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createArcadeToonMaterial(
  sourceMat: THREE.Material | null,
  gradientMap: THREE.DataTexture,
): { material: THREE.MeshToonMaterial; uniforms: ArcadeToonUniforms } {
  const std = sourceMat as THREE.MeshStandardMaterial | null;
  const uniforms: ArcadeToonUniforms = {
    uShadowTint: {
      value: new THREE.Color(INBARAJ_SHADER_CONFIG.shadowTintHex),
    },
    uShadowFloor: { value: INBARAJ_SHADER_CONFIG.shadowFloorFactor },
    uCyanRimColor: { value: new THREE.Color(INBARAJ_SHADER_CONFIG.cyanRimHex) },
    uMagentaRimColor: {
      value: new THREE.Color(INBARAJ_SHADER_CONFIG.magentaRimHex),
    },
    uRimPower: { value: INBARAJ_SHADER_CONFIG.rimPower },
    uRimStrength: { value: INBARAJ_SHADER_CONFIG.rimStrength },
    uOverdriveBoost: { value: 0.0 },
  };

  const toon = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: std?.map ?? null,
    normalMap: std?.normalMap ?? null,
    normalScale: new THREE.Vector2(
      INBARAJ_SHADER_CONFIG.normalScale,
      INBARAJ_SHADER_CONFIG.normalScale,
    ),
    gradientMap,
  });

  if (toon.map) {
    toon.map.colorSpace = THREE.SRGBColorSpace;
    toon.map.minFilter = THREE.NearestFilter;
    toon.map.magFilter = THREE.NearestFilter;
    toon.map.generateMipmaps = false;
    toon.map.needsUpdate = true;
  }

  toon.customProgramCacheKey = () => "inbaraj-arcade-toon-v1";
  toon.onBeforeCompile = (shader) => {
    shader.uniforms.uShadowTint = uniforms.uShadowTint;
    shader.uniforms.uShadowFloor = uniforms.uShadowFloor;
    shader.uniforms.uCyanRimColor = uniforms.uCyanRimColor;
    shader.uniforms.uMagentaRimColor = uniforms.uMagentaRimColor;
    shader.uniforms.uRimPower = uniforms.uRimPower;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;
    shader.uniforms.uOverdriveBoost = uniforms.uOverdriveBoost;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uShadowTint;
uniform float uShadowFloor;
uniform vec3 uCyanRimColor;
uniform vec3 uMagentaRimColor;
uniform float uRimPower;
uniform float uRimStrength;
uniform float uOverdriveBoost;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `vec3 viewDir = normalize( vViewPosition );
vec3 nrm = normalize( normal );
float fresnel = pow( clamp( 1.0 - max( dot( nrm, viewDir ), 0.0 ), 0.0, 1.0 ), uRimPower );
float rimMask = smoothstep( 0.25, 0.72, fresnel );
float cyanWeight = smoothstep( -0.35, 0.55, -nrm.x + 0.2 );
float magentaWeight = smoothstep( -0.25, 0.65, nrm.x ) * 0.3;
vec3 rimGlow = ( uCyanRimColor * cyanWeight + uMagentaRimColor * magentaWeight ) * rimMask * ( uRimStrength + uOverdriveBoost * 0.9 );
vec3 tintedFloor = diffuseColor.rgb * uShadowTint * uShadowFloor;
outgoingLight = max( outgoingLight, tintedFloor ) + rimGlow;
#include <opaque_fragment>`,
      );
  };

  return { material: toon, uniforms };
}

export function createInvertedHullOutlineMaterial(
  width: number = INBARAJ_SHADER_CONFIG.outlineWidth,
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: INBARAJ_SHADER_CONFIG.outlineColorHex,
    side: THREE.BackSide,
  });

  mat.customProgramCacheKey = () => `inbaraj-outline-${width}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uOutlineWidth;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
transformed += normalize( normal ) * uOutlineWidth;`,
      );
  };

  return mat;
}
