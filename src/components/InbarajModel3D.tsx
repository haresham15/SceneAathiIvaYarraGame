import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  createArcadeToonMaterial,
  createInvertedHullOutlineMaterial,
  createToonGradientTexture,
  type ArcadeToonUniforms,
} from "../shaders/inbarajToonShader";

export type Character3DId = "INBARAJ" | "MAYA" | "EASWARAN";

export type InbarajClipName =
  | "idle_hero"
  | "run_chase"
  | "jump"
  | "slide"
  | "punch_combo"
  | "car_roof_gesture";

const MODEL_PATHS: Record<Character3DId, string> = {
  INBARAJ: "/models/inbaraj.glb",
  MAYA: "/models/maya.glb",
  EASWARAN: "/models/easwaran.glb",
};
const DRACO_PATH = "/draco/";

interface InbarajModel3DProps {
  character?: Character3DId;
  clip: InbarajClipName;
  timeScale?: number;
  overdriveActive?: boolean;
  outlineWidth?: number;
  castShadow?: boolean;
}

export function InbarajModel3D({
  character = "INBARAJ",
  clip,
  timeScale = 1,
  overdriveActive = false,
  outlineWidth = 0.0085,
  castShadow = true,
}: InbarajModel3DProps) {
  const gltf = useGLTF(MODEL_PATHS[character], DRACO_PATH);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const currentClipRef = useRef<string | null>(null);
  const uniformsRef = useRef<ArcadeToonUniforms[]>([]);

  const { clonedScene, disposeAssets } = useMemo(() => {
    const cloned = skeletonClone(gltf.scene) as THREE.Group;
    const gradientTex = createToonGradientTexture();
    const outlineMat = createInvertedHullOutlineMaterial(outlineWidth);
    const createdMats: THREE.Material[] = [outlineMat];
    const collectedUniforms: ArcadeToonUniforms[] = [];
    const outlineMeshes: THREE.SkinnedMesh[] = [];

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const srcMat = Array.isArray(mesh.material)
          ? mesh.material[0]
          : mesh.material;
        const { material: toonMat, uniforms } = createArcadeToonMaterial(
          srcMat ?? null,
          gradientTex,
        );
        mesh.material = toonMat;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
        createdMats.push(toonMat);
        collectedUniforms.push(uniforms);

        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh && outlineWidth > 0) {
          const skinned = mesh as THREE.SkinnedMesh;
          const hull = new THREE.SkinnedMesh(skinned.geometry, outlineMat);
          hull.name = `${skinned.name}_Outline`;
          hull.bind(skinned.skeleton, skinned.bindMatrix);
          hull.castShadow = false;
          hull.receiveShadow = false;
          hull.frustumCulled = false;
          outlineMeshes.push(hull);
        }
      }
    });

    for (const hull of outlineMeshes) {
      cloned.add(hull);
    }
    uniformsRef.current = collectedUniforms;

    return {
      clonedScene: cloned,
      disposeAssets: () => {
        gradientTex.dispose();
        for (const m of createdMats) {
          m.dispose();
        }
      },
    };
  }, [gltf.scene, outlineWidth, castShadow]);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(clonedScene);
    mixerRef.current = mixer;
    const actions: Record<string, THREE.AnimationAction> = {};

    for (const animClip of gltf.animations) {
      const action = mixer.clipAction(animClip);
      if (
        animClip.name === "jump" ||
        animClip.name === "punch_combo" ||
        animClip.name === "car_roof_gesture"
      ) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      actions[animClip.name] = action;
    }
    actionsRef.current = actions;

    const initial =
      actions[clip] ?? actions.idle_hero ?? Object.values(actions)[0];
    if (initial) {
      initial.reset().play();
      currentClipRef.current = initial.getClip().name;
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
      mixerRef.current = null;
      actionsRef.current = {};
      currentClipRef.current = null;
      disposeAssets();
    };
    // Only rebuild mixer when clonedScene / animations change; clip switches handled below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clonedScene, gltf.animations, disposeAssets]);

  useEffect(() => {
    const actions = actionsRef.current;
    const next = actions[clip];
    if (!next) return;
    if (currentClipRef.current === clip) {
      next.timeScale = timeScale;
      return;
    }

    const prevName = currentClipRef.current;
    const prev = prevName ? actions[prevName] : null;
    next.reset();
    next.timeScale = timeScale;
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, 0.12, true);
    }
    currentClipRef.current = clip;
  }, [clip, timeScale]);

  useFrame((_, delta) => {
    const clamped = Math.min(delta, 0.05);
    mixerRef.current?.update(clamped);
    const targetBoost = overdriveActive ? 1.0 : 0.0;
    for (const u of uniformsRef.current) {
      u.uOverdriveBoost.value = targetBoost;
    }
  });

  return <primitive object={clonedScene} />;
}

export const CharacterModel3D = InbarajModel3D;

useGLTF.preload("/models/inbaraj.glb", DRACO_PATH);
useGLTF.preload("/models/maya.glb", DRACO_PATH);
useGLTF.preload("/models/easwaran.glb", DRACO_PATH);
