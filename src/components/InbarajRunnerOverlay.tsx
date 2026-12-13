import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GameEngine } from "../engine/GameEngine";
import {
  computeEaswaranZ,
  projectPoint,
  type ProjectedPoint,
} from "../engine/PerspectiveMath";
import {
  createArcadeToonMaterial,
  createInvertedHullOutlineMaterial,
  createToonGradientTexture,
  INBARAJ_SHADER_CONFIG,
} from "../shaders/inbarajToonShader";
import type { OrientationMode } from "../types/game";
import {
  InbarajModel3D,
  type Character3DId,
  type InbarajClipName,
} from "./InbarajModel3D";

const CAR_MODEL_PATH = "/models/ambassador_car.glb";
const DRACO_DECODER_PATH = "/draco/";

interface InbarajRunnerOverlayProps {
  engine: GameEngine;
  orientation: OrientationMode;
  visible: boolean;
}

class RunnerErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function AmbassadorCarProp({
  position,
  rotationY = 0,
  scale = 0.72,
  dentRef,
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  dentRef?: React.MutableRefObject<number>;
}) {
  const gltf = useGLTF(CAR_MODEL_PATH, DRACO_DECODER_PATH);
  const morphMeshesRef = useRef<{ mesh: THREE.Mesh; dentIdx: number }[]>([]);

  const { clonedCar, disposeCarAssets } = useMemo(() => {
    const cloned = skeletonClone(gltf.scene) as THREE.Group;
    const grad = createToonGradientTexture();
    const outlineMat = createInvertedHullOutlineMaterial(0.011, true);
    const createdMats: THREE.Material[] = [outlineMat];
    const morphList: { mesh: THREE.Mesh; dentIdx: number }[] = [];
    const outlines: THREE.Mesh[] = [];

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const srcMat = Array.isArray(mesh.material)
          ? mesh.material[0]
          : mesh.material;
        const { material } = createArcadeToonMaterial(srcMat ?? null, grad);
        mesh.material = material;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        createdMats.push(material);
        const idx = mesh.morphTargetDictionary?.roof_dent ?? 0;
        if (
          mesh.morphTargetInfluences &&
          idx < mesh.morphTargetInfluences.length
        ) {
          morphList.push({ mesh, dentIdx: idx });
        }
        const hull = new THREE.Mesh(mesh.geometry, outlineMat);
        hull.position.copy(mesh.position);
        hull.rotation.copy(mesh.rotation);
        hull.scale.copy(mesh.scale);
        hull.morphTargetInfluences = mesh.morphTargetInfluences;
        hull.morphTargetDictionary = mesh.morphTargetDictionary;
        outlines.push(hull);
      }
    });
    for (const hull of outlines) {
      cloned.add(hull);
    }
    morphMeshesRef.current = morphList;
    return {
      clonedCar: cloned,
      disposeCarAssets: () => {
        grad.dispose();
        for (const m of createdMats) m.dispose();
      },
    };
  }, [gltf.scene]);

  useEffect(() => {
    return () => {
      disposeCarAssets();
    };
  }, [disposeCarAssets]);

  useFrame(() => {
    const dentVal = dentRef ? dentRef.current : 0;
    for (const item of morphMeshesRef.current) {
      if (item.mesh.morphTargetInfluences) {
        item.mesh.morphTargetInfluences[item.dentIdx] = dentVal;
      }
    }
  });

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      scale={[scale, scale, scale]}
    >
      <primitive object={clonedCar} />
    </group>
  );
}

function RunnerSceneSync({ engine }: { engine: GameEngine }) {
  const heroGroupRef = useRef<THREE.Group | null>(null);
  const shadowMeshRef = useRef<THREE.Mesh | null>(null);
  const easwaranGroupRef = useRef<THREE.Group | null>(null);
  const easwaranShadowRef = useRef<THREE.Mesh | null>(null);
  const blockadeGroupRef = useRef<THREE.Group | null>(null);
  const centerRoofDentRef = useRef<number>(0);
  const clipRef = useRef<InbarajClipName>("run_chase");
  const prevLaneXRef = useRef<number>(0);
  const { camera } = useThree();

  // Reuse single projection buffers inside useFrame (zero GC allocations)
  const projBodyRef = useRef<ProjectedPoint>({
    screenX: 0,
    screenY: 0,
    scale: 1,
  });
  const projGroundRef = useRef<ProjectedPoint>({
    screenX: 0,
    screenY: 0,
    scale: 1,
  });
  const projEaswaranRef = useRef<ProjectedPoint>({
    screenX: 0,
    screenY: 0,
    scale: 1,
  });

  // Local imperative handle that switches clip/character via re-rendered child state only when changed
  const mixerStateRef = useRef<{
    character: Character3DId;
    clip: InbarajClipName;
    easwaranClip: InbarajClipName;
    overdrive: boolean;
    glitch: number;
    negFlash: number;
    setter?: (
      character: Character3DId,
      clip: InbarajClipName,
      easwaranClip: InbarajClipName,
      od: boolean,
      glitch: number,
      negFlash: number,
    ) => void;
  }>({
    character: "INBARAJ",
    clip: "run_chase",
    easwaranClip: "run_chase",
    overdrive: false,
    glitch: 0,
    negFlash: 0,
  });

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const world = engine.getWorldSnapshot();
    const hero = heroGroupRef.current;
    const shadow = shadowMeshRef.current;
    const easwaran = easwaranGroupRef.current;
    const easwaranShadow = easwaranShadowRef.current;
    const blockade = blockadeGroupRef.current;
    if (!hero || !shadow) return;

    const isClimaxEarly =
      world.phase === "AATHIRAM_CLIMAX" &&
      Boolean(world.aathiram) &&
      (world.aathiram?.elapsedMs ?? 0) < 1800;

    const isChasePhase =
      world.phase === "CHASE_3D" ||
      world.phase === "PAUSED" ||
      world.phase === "RESUME_COUNTDOWN";

    const activeCharacter: Character3DId =
      world.player.character === "MAYA" ? "MAYA" : "INBARAJ";

    const blinkHidden =
      isChasePhase &&
      world.player.invulnTimerMs > 0 &&
      Math.floor(world.animTimeMs / 70) % 2 === 0;

    if ((!isChasePhase && !isClimaxEarly) || blinkHidden) {
      hero.visible = false;
      shadow.visible = isChasePhase;
      if (easwaran) easwaran.visible = false;
      if (easwaranShadow) easwaranShadow.visible = false;
      if (blockade) blockade.visible = false;
      centerRoofDentRef.current = 0;
      return;
    }

    if (isClimaxEarly && world.aathiram) {
      const elapsed = world.aathiram.elapsedMs;
      shadow.visible = false;
      if (easwaranShadow) easwaranShadow.visible = false;
      if (blockade) {
        blockade.visible = true;
        const enterT = Math.min(1, elapsed / 420);
        blockade.position.set(0, -1.05, -2.5 + (1 - enterT) * -4.0);
        blockade.scale.setScalar(0.75 + 0.25 * enterT);
      }

      // Roof dent morph compresses down at t=1400ms landing!
      centerRoofDentRef.current =
        elapsed >= 1360 ? THREE.MathUtils.smoothstep(elapsed, 1360, 1450) : 0;

      hero.visible = true;
      let heroY = -0.92;
      let heroZ = -0.2;
      let climaxHeroClip: InbarajClipName = "run_chase";
      if (elapsed >= 500 && elapsed < 1400) {
        const u = (elapsed - 500) / 900;
        heroY = -0.92 + u * 0.88 + Math.sin(u * Math.PI) * 1.1;
        heroZ = -0.2 - u * 1.85;
        climaxHeroClip = "jump";
      } else if (elapsed >= 1400) {
        const compress = centerRoofDentRef.current * 0.1;
        heroY = -0.02 - compress;
        heroZ = -2.05;
        climaxHeroClip = "car_roof_gesture";
      }
      hero.position.set(0, heroY, heroZ);
      hero.scale.setScalar(0.76);
      hero.rotation.set(0, Math.PI * 0.94, 0);

      if (easwaran) {
        easwaran.visible = true;
        easwaran.position.set(1.45, -0.86, -6.6);
        easwaran.scale.setScalar(0.62);
        easwaran.rotation.set(0, -0.35, 0);
      }

      const nextGlitch =
        world.aathiram.chromaticSliceMs > 0 || world.rgbSliceMs > 0 ? 1.0 : 0.0;
      const nextNeg =
        world.aathiram.negativeFlashMs > 0 || world.negativeFlashMs > 0
          ? 1.0
          : 0.0;
      const nextEClip: InbarajClipName = "taunt_toss";
      if (
        activeCharacter !== mixerStateRef.current.character ||
        climaxHeroClip !== clipRef.current ||
        nextEClip !== mixerStateRef.current.easwaranClip ||
        nextGlitch !== mixerStateRef.current.glitch ||
        nextNeg !== mixerStateRef.current.negFlash
      ) {
        clipRef.current = climaxHeroClip;
        mixerStateRef.current.character = activeCharacter;
        mixerStateRef.current.clip = climaxHeroClip;
        mixerStateRef.current.easwaranClip = nextEClip;
        mixerStateRef.current.overdrive = true;
        mixerStateRef.current.glitch = nextGlitch;
        mixerStateRef.current.negFlash = nextNeg;
        mixerStateRef.current.setter?.(
          activeCharacter,
          climaxHeroClip,
          nextEClip,
          true,
          nextGlitch,
          nextNeg,
        );
      }
      return;
    }

    if (blockade) blockade.visible = false;
    centerRoofDentRef.current = 0;

    hero.visible = true;
    shadow.visible = true;

    const cfg = engine.getPerspectiveConfig();
    const focalScale = world.player.overdriveTimerMs > 0 ? 0.88 : 1.0;

    const groundP = projectPoint(
      world.player.laneVisualX,
      0,
      2.0,
      cfg,
      projGroundRef.current,
      0,
      0,
      focalScale,
    );
    const bodyP = projectPoint(
      world.player.laneVisualX,
      world.player.y,
      2.0,
      cfg,
      projBodyRef.current,
      0,
      0,
      focalScale,
    );

    // Map 2D canvas projection onto Three.js camera view frustum at z = 0
    const perspCam = camera as THREE.PerspectiveCamera;
    const camZ = perspCam.position.z;
    const visibleH =
      2 * camZ * Math.tan(THREE.MathUtils.degToRad(perspCam.fov * 0.5));
    const visibleW = visibleH * (cfg.width / cfg.height);

    const normX = bodyP.screenX / cfg.width - 0.5;
    const normFeetY = 0.5 - bodyP.screenY / cfg.height;
    const normGroundY = 0.5 - groundP.screenY / cfg.height;

    const dhLogical = ((96 * bodyP.scale) / 66) * 1.24;
    const targetWorldH = (dhLogical / cfg.height) * visibleH;
    const modelScale = targetWorldH / 1.8;

    const sx = world.juice?.scaleX ?? 1;
    const sy = world.juice?.scaleY ?? 1;

    hero.position.set(normX * visibleW, normFeetY * visibleH, 0);
    hero.scale.set(modelScale * sx, modelScale * sy, modelScale * sx);

    // Facing away down the bazaar street (-Z) with subtle heroic 3/4 turn & lane bank
    const laneVel =
      (world.player.laneVisualX - prevLaneXRef.current) / Math.max(dt, 0.008);
    prevLaneXRef.current = world.player.laneVisualX;
    const targetBank = THREE.MathUtils.clamp(-laneVel * 0.035, -0.35, 0.35);
    const tiltDeg = world.juice?.spriteTiltDeg ?? 0;

    hero.rotation.y = Math.PI + 0.14 + targetBank * 0.45;
    hero.rotation.z = THREE.MathUtils.damp(
      hero.rotation.z,
      targetBank - THREE.MathUtils.degToRad(tiltDeg * 0.5),
      12,
      dt,
    );

    // Grounded contact shadow locked directly to groundP
    const shadowScale = Math.max(0.45, 1.0 - world.player.y * 0.22);
    shadow.position.set(normX * visibleW, normGroundY * visibleH + 0.01, -0.02);
    shadow.scale.set(
      modelScale * 0.48 * shadowScale,
      modelScale * 0.14 * shadowScale,
      1,
    );

    const mat = shadow.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0.22, 0.58 - world.player.y * 0.15);

    // Position Easwaran downrange in 3D
    if (easwaran && easwaranShadow) {
      const easwaranZ = computeEaswaranZ(world.distanceRemainingM);
      const weaveX =
        Math.sin(world.animTimeMs * 0.0028) * (cfg.lanes[2] * 0.65);
      const ep = projectPoint(
        weaveX,
        0,
        easwaranZ,
        cfg,
        projEaswaranRef.current,
        0,
        0,
        focalScale,
      );
      const eNormX = ep.screenX / cfg.width - 0.5;
      const eNormY = 0.5 - ep.screenY / cfg.height;
      const eDhLogical = ((96 * ep.scale) / 68) * 1.18;
      const eWorldH = (eDhLogical / cfg.height) * visibleH;
      const eScale = eWorldH / 1.8;
      const depthOrder = Math.max(-3.5, -easwaranZ * 0.05);

      easwaran.visible = true;
      easwaran.position.set(eNormX * visibleW, eNormY * visibleH, depthOrder);
      easwaran.scale.set(eScale, eScale, eScale);
      easwaran.rotation.y =
        Math.PI + Math.cos(world.animTimeMs * 0.0028) * 0.16;

      easwaranShadow.visible = true;
      easwaranShadow.position.set(
        eNormX * visibleW,
        eNormY * visibleH + 0.005,
        depthOrder - 0.02,
      );
      easwaranShadow.scale.set(eScale * 0.45, eScale * 0.13, 1);
    }

    // Clip & character selection synced cleanly without React churn
    const nextClip: InbarajClipName =
      world.player.slideTimerMs > 0
        ? "slide"
        : world.player.y > 0.05
          ? "jump"
          : "run_chase";
    const nextOd = world.player.overdriveTimerMs > 0;
    const nextEClip: InbarajClipName =
      world.distanceRemainingM < 45 &&
      Math.floor(world.animTimeMs / 480) % 4 === 0
        ? "taunt_toss"
        : nextOd && world.distanceRemainingM < 25
          ? "stumble"
          : "run_chase";
    const nextGlitch = world.rgbSliceMs > 0 ? 0.85 : 0.0;
    const nextNeg = world.negativeFlashMs > 0 ? 0.85 : 0.0;
    if (
      activeCharacter !== mixerStateRef.current.character ||
      nextClip !== clipRef.current ||
      nextEClip !== mixerStateRef.current.easwaranClip ||
      nextOd !== mixerStateRef.current.overdrive ||
      nextGlitch !== mixerStateRef.current.glitch ||
      nextNeg !== mixerStateRef.current.negFlash
    ) {
      clipRef.current = nextClip;
      mixerStateRef.current.character = activeCharacter;
      mixerStateRef.current.clip = nextClip;
      mixerStateRef.current.easwaranClip = nextEClip;
      mixerStateRef.current.overdrive = nextOd;
      mixerStateRef.current.glitch = nextGlitch;
      mixerStateRef.current.negFlash = nextNeg;
      mixerStateRef.current.setter?.(
        activeCharacter,
        nextClip,
        nextEClip,
        nextOd,
        nextGlitch,
        nextNeg,
      );
    }
  });

  return (
    <RunnerModelBridge
      mixerStateRef={mixerStateRef}
      heroGroupRef={heroGroupRef}
      shadowMeshRef={shadowMeshRef}
      easwaranGroupRef={easwaranGroupRef}
      easwaranShadowRef={easwaranShadowRef}
      blockadeGroupRef={blockadeGroupRef}
      centerRoofDentRef={centerRoofDentRef}
    />
  );
}

function RunnerModelBridge({
  mixerStateRef,
  heroGroupRef,
  shadowMeshRef,
  easwaranGroupRef,
  easwaranShadowRef,
  blockadeGroupRef,
  centerRoofDentRef,
}: {
  mixerStateRef: React.MutableRefObject<{
    character: Character3DId;
    clip: InbarajClipName;
    easwaranClip: InbarajClipName;
    overdrive: boolean;
    glitch: number;
    negFlash: number;
    setter?: (
      character: Character3DId,
      clip: InbarajClipName,
      easwaranClip: InbarajClipName,
      od: boolean,
      glitch: number,
      negFlash: number,
    ) => void;
  }>;
  heroGroupRef: React.MutableRefObject<THREE.Group | null>;
  shadowMeshRef: React.MutableRefObject<THREE.Mesh | null>;
  easwaranGroupRef: React.MutableRefObject<THREE.Group | null>;
  easwaranShadowRef: React.MutableRefObject<THREE.Mesh | null>;
  blockadeGroupRef: React.MutableRefObject<THREE.Group | null>;
  centerRoofDentRef: React.MutableRefObject<number>;
}) {
  const [character, setCharacter] = useState<Character3DId>("INBARAJ");
  const [clip, setClip] = useState<InbarajClipName>("run_chase");
  const [easwaranClip, setEaswaranClip] =
    useState<InbarajClipName>("run_chase");
  const [overdrive, setOverdrive] = useState(false);
  const [glitchSlice, setGlitchSlice] = useState(0);
  const [negativeFlash, setNegativeFlash] = useState(0);

  useEffect(() => {
    mixerStateRef.current.setter = (ch, c, ec, od, g, nf) => {
      setCharacter(ch);
      setClip(c);
      setEaswaranClip(ec);
      setOverdrive(od);
      setGlitchSlice(g);
      setNegativeFlash(nf);
    };
    return () => {
      mixerStateRef.current.setter = undefined;
    };
  }, [mixerStateRef]);

  const lights = INBARAJ_SHADER_CONFIG.lights;

  return (
    <>
      <hemisphereLight
        args={[lights.hemiSkyColor, lights.hemiGroundColor, 0.85]}
      />
      <directionalLight
        color={lights.keyColor}
        intensity={2.45}
        position={[2.5, 4.0, 2.2]}
      />
      <directionalLight
        color={lights.cyanRimColor}
        intensity={2.35}
        position={[-2.8, 2.2, 1.5]}
      />
      <directionalLight
        color={lights.magentaKickerColor}
        intensity={1.15}
        position={[2.4, 1.6, 1.8]}
      />

      <mesh ref={easwaranShadowRef} visible={false}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial
          color="#12061E"
          transparent
          opacity={0.48}
          depthWrite={false}
        />
      </mesh>

      <group ref={blockadeGroupRef} visible={false}>
        <AmbassadorCarProp position={[-2.05, 0, -0.3]} rotationY={0.22} />
        <AmbassadorCarProp
          position={[0, 0.04, 0.25]}
          rotationY={0.05}
          dentRef={centerRoofDentRef}
        />
        <AmbassadorCarProp position={[2.05, 0, -0.3]} rotationY={-0.22} />
      </group>

      <group ref={easwaranGroupRef} visible={false}>
        <InbarajModel3D
          character="EASWARAN"
          clip={easwaranClip}
          timeScale={1.18}
          outlineWidth={0.008}
          castShadow={false}
        />
      </group>

      <mesh ref={shadowMeshRef} visible={false}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial
          color="#12061E"
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>

      <group ref={heroGroupRef} visible={false}>
        <InbarajModel3D
          character={character}
          clip={clip}
          timeScale={
            clip === "jump"
              ? 1.85
              : clip === "slide"
                ? 1.35
                : overdrive
                  ? 1.32
                  : 1.12
          }
          overdriveActive={overdrive}
          glitchSlice={glitchSlice}
          negativeFlash={negativeFlash}
          outlineWidth={0.008}
          castShadow={false}
        />
      </group>
    </>
  );
}

/**
 * Mounted inside the Suspense boundary, so it only runs once GLBs have
 * loaded. Until then (or if the 3D canvas fails) the 2D renderer keeps
 * drawing the sprites, so the runner is never invisible.
 */
function External3DPlayerClaim({ engine }: { engine: GameEngine }) {
  useEffect(() => {
    engine.setExternal3DPlayer(true);
    return () => engine.setExternal3DPlayer(false);
  }, [engine]);
  return null;
}

export function InbarajRunnerOverlay({
  engine,
  visible,
}: InbarajRunnerOverlayProps) {
  if (!visible) return null;

  return (
    <div
      data-testid="inbaraj-3d-runner-overlay"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        width: "100%",
        height: "100%",
      }}
    >
      <RunnerErrorBoundary>
        <Canvas
          dpr={[0.55, 1.0]}
          camera={{ position: [0, 0, 10], fov: 32, near: 0.1, far: 50 }}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          style={{ width: "100%", height: "100%", background: "transparent" }}
        >
          <Suspense fallback={null}>
            <RunnerSceneSync engine={engine} />
            <External3DPlayerClaim engine={engine} />
          </Suspense>
        </Canvas>
      </RunnerErrorBoundary>
    </div>
  );
}
