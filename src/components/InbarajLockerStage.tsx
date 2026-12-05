import {
  Component,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { INBARAJ_SHADER_CONFIG } from "../shaders/inbarajToonShader";
import {
  InbarajModel3D,
  preloadCharacterModels,
  type Character3DId,
  type InbarajClipName,
} from "./InbarajModel3D";

interface InbarajLockerStageProps {
  character?: Character3DId;
  locked?: boolean;
  turntableAngle: number;
  onStepAngle: (deltaSteps: number) => void;
  onUserGesture: () => void;
  reducedMotion?: boolean;
  actionClip?: InbarajClipName;
}

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

/** Renders inside the Suspense boundary, so it fires once the GLB is ready. */
function ModelReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

interface StageRigProps {
  character: Character3DId;
  targetYawRad: number;
  dragYawOffsetRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
  actionClip: InbarajClipName;
}

function LockerSceneRig({
  character,
  targetYawRad,
  dragYawOffsetRef,
  reducedMotion,
  actionClip,
}: StageRigProps) {
  const heroGroupRef = useRef<THREE.Group | null>(null);
  const { camera } = useThree();
  const lights = INBARAJ_SHADER_CONFIG.lights;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (heroGroupRef.current) {
      const desiredYaw = targetYawRad + dragYawOffsetRef.current;
      heroGroupRef.current.rotation.y = THREE.MathUtils.damp(
        heroGroupRef.current.rotation.y,
        desiredYaw,
        9.0,
        dt,
      );
    }

    if (!reducedMotion) {
      camera.position.x = Math.sin(t * 0.72) * 0.04;
      camera.position.y = 1.03 + Math.sin(t * 1.08) * 0.014;
      camera.lookAt(0, 0.9, 0);
    } else {
      camera.position.set(0, 1.03, 3.28);
      camera.lookAt(0, 0.9, 0);
    }
  });

  return (
    <>
      <hemisphereLight
        args={[
          lights.hemiSkyColor,
          lights.hemiGroundColor,
          lights.hemiIntensity,
        ]}
      />
      {/* Warm Hero Key Light */}
      <directionalLight
        color={lights.keyColor}
        intensity={lights.keyIntensity}
        position={[
          lights.keyPosition[0],
          lights.keyPosition[1],
          lights.keyPosition[2],
        ]}
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-camera-left={-1.5}
        shadow-camera-right={1.5}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-0.4}
      />
      {/* Cool Electric Cyan Arcade Rim Light */}
      <directionalLight
        color={lights.cyanRimColor}
        intensity={lights.cyanRimIntensity}
        position={[
          lights.cyanRimPosition[0],
          lights.cyanRimPosition[1],
          lights.cyanRimPosition[2],
        ]}
      />
      {/* Subtle Hot-Magenta Counter Rim */}
      <directionalLight
        color={lights.magentaKickerColor}
        intensity={lights.magentaKickerIntensity}
        position={[
          lights.magentaKickerPosition[0],
          lights.magentaKickerPosition[1],
          lights.magentaKickerPosition[2],
        ]}
      />

      <group ref={heroGroupRef} position={[0, 0, 0]}>
        <InbarajModel3D
          character={character}
          clip={actionClip}
          outlineWidth={0.009}
        />
      </group>

      {/* Grounded contact shadow locked strictly under Suriya's soles */}
      <ContactShadows
        position={[0, 0.003, 0]}
        opacity={0.68}
        scale={2.45}
        blur={1.75}
        far={1.8}
        resolution={256}
        frames={2}
        color="#1A052B"
      />
    </>
  );
}

export function InbarajLockerStage({
  character = "INBARAJ",
  locked = false,
  turntableAngle,
  onStepAngle,
  onUserGesture,
  reducedMotion = false,
  actionClip = "idle_hero",
}: InbarajLockerStageProps) {
  const dragStartXRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);
  const dragYawOffsetRef = useRef(0);
  const [readyFor, setReadyFor] = useState<Character3DId | null>(null);

  // turntableAngle is 0..7 in 45° increments (0 faces camera +Z)
  const targetYawRad = (turntableAngle * Math.PI) / 4;

  // Reset sub-step drag offset when D-pad explicitly snaps turntableAngle
  useEffect(() => {
    dragYawOffsetRef.current = 0;
  }, [turntableAngle]);

  // The run that follows the locker needs the hero and Easwaran.
  useEffect(() => {
    preloadCharacterModels([character, "EASWARAN"]);
  }, [character]);

  return (
    <div
      data-testid="inbaraj-3d-locker-stage"
      onPointerDown={(e) => {
        dragStartXRef.current = e.clientX;
        dragMovedRef.current = false;
      }}
      onPointerMove={(e) => {
        if (dragStartXRef.current === null) return;
        const dx = e.clientX - dragStartXRef.current;
        if (Math.abs(dx) > 3) {
          dragMovedRef.current = true;
        }
        dragYawOffsetRef.current += dx * 0.012;
        dragStartXRef.current = e.clientX;
      }}
      onPointerUp={() => {
        if (dragStartXRef.current !== null && !dragMovedRef.current) {
          onUserGesture();
          onStepAngle(1);
        }
        dragStartXRef.current = null;
      }}
      onPointerCancel={() => {
        dragStartXRef.current = null;
      }}
      title="Drag to orbit 360° or tap to snap"
      style={{
        position: "relative",
        width: "min(340px, 100%)",
        height: "min(335px, 42dvh)",
        cursor: "grab",
        touchAction: "none",
        userSelect: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        filter: locked ? "brightness(0.28) contrast(1.4)" : "none",
      }}
    >
      {readyFor !== character && (
        <div
          className="stage-skeleton stage-skeleton--overlay"
          role="status"
          aria-label="Loading 3D model"
        >
          <div className="stage-skeleton__figure" />
        </div>
      )}
      <CanvasErrorBoundary fallback={null}>
        <Canvas
          shadows
          dpr={0.38}
          className="pixel-canvas"
          camera={{ position: [0, 1.03, 3.28], fov: 31, near: 0.1, far: 30 }}
          gl={{
            alpha: true,
            antialias: false,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.06,
          }}
          style={{ width: "100%", height: "100%", background: "transparent" }}
        >
          <Suspense fallback={null}>
            <LockerSceneRig
              character={character}
              targetYawRad={targetYawRad}
              dragYawOffsetRef={dragYawOffsetRef}
              reducedMotion={reducedMotion}
              actionClip={actionClip}
            />
            <ModelReadySignal
              key={character}
              onReady={() => setReadyFor(character)}
            />
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
