import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Eye, EyeOff, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import type {
  SceneConnection,
  SceneGraph,
  SceneObject,
} from '../types/study';
import {
  computeLiveTelemetry,
  evaluateBooleanExpression,
  evaluateNumericExpression,
} from '../utils/mathEvaluator';

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    return () => {
      scene.environment = null;
      envTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
}

interface FrameDriverProps {
  isPlaying: boolean;
  isSoftwareGl: boolean;
  simTimeRef: React.MutableRefObject<number>;
  stepTrigger: number;
  resetTrigger: number;
  sliderSignature: string;
}

function FrameDriver({
  isPlaying,
  isSoftwareGl,
  simTimeRef,
  stepTrigger,
  resetTrigger,
  sliderSignature,
}: FrameDriverProps) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    invalidate();
  }, [sliderSignature, stepTrigger, resetTrigger, isPlaying, invalidate]);

  useEffect(() => {
    if (!isSoftwareGl || !isPlaying) return;
    let cancelled = false;
    let timerId = 0;

    const scheduleNext = () => {
      if (cancelled) return;
      const webgl = gl.getContext() as WebGL2RenderingContext | null;
      if (webgl && typeof webgl.fenceSync === 'function') {
        const sync = webgl.fenceSync(webgl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        webgl.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) webgl.deleteSync(sync);
            return;
          }
          const status = sync
            ? webgl.getSyncParameter(sync, webgl.SYNC_STATUS)
            : webgl.SIGNALED;
          if (status === webgl.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) webgl.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!cancelled) {
                simTimeRef.current += 0.08;
                invalidate();
                scheduleNext();
              }
            }, 80);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            simTimeRef.current += 0.08;
            invalidate();
            scheduleNext();
          }
        }, 100);
      }
    };

    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [gl, invalidate, isPlaying, isSoftwareGl, simTimeRef]);

  useFrame((_state, delta) => {
    if (!isSoftwareGl && isPlaying) {
      simTimeRef.current += Math.min(delta, 0.05);
    }
  });

  return null;
}

interface CompositeAtomGroupProps {
  obj: SceneObject;
  isHighlighted: boolean;
  effectiveColor: string;
  opacity: number;
}

function MoleculeUnit({
  obj,
  isHighlighted,
  effectiveColor,
  opacity,
}: CompositeAtomGroupProps) {
  const atoms = obj.moleculeAtoms;
  if (atoms && atoms.length > 0) {
    return (
      <group>
        {atoms.map((atom, idx) => (
          <mesh key={idx} position={atom.offset} castShadow receiveShadow>
            <sphereGeometry args={[atom.radius, 18, 16]} />
            <meshStandardMaterial
              color={isHighlighted ? effectiveColor : atom.color}
              emissive={isHighlighted ? effectiveColor : '#000000'}
              emissiveIntensity={isHighlighted ? 0.45 : 0}
              roughness={0.28}
              metalness={0.18}
              transparent={opacity < 1}
              opacity={opacity}
            />
          </mesh>
        ))}
        {atoms.length >= 2 &&
          atoms.slice(1).map((atom, idx) => {
            const p0 = new THREE.Vector3(...atoms[0].offset);
            const p1 = new THREE.Vector3(...atom.offset);
            const mid = p0.clone().add(p1).multiplyScalar(0.5);
            const len = p0.distanceTo(p1);
            const dir = p1.clone().sub(p0).normalize();
            const quat = new THREE.Quaternion().setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              dir
            );
            return (
              <mesh
                key={`bond-${idx}`}
                position={[mid.x, mid.y, mid.z]}
                quaternion={quat}
              >
                <cylinderGeometry args={[0.04, 0.04, len, 8]} />
                <meshStandardMaterial
                  color="#9ca3af"
                  roughness={0.45}
                  metalness={0.55}
                />
              </mesh>
            );
          })}
      </group>
    );
  }

  return (
    <mesh castShadow receiveShadow>
      <sphereGeometry args={[0.2, 18, 16]} />
      <meshStandardMaterial
        color={effectiveColor}
        emissive={isHighlighted ? effectiveColor : '#000000'}
        emissiveIntensity={isHighlighted ? 0.45 : 0}
        roughness={0.28}
        metalness={0.2}
        transparent={opacity < 1}
        opacity={opacity}
      />
    </mesh>
  );
}

interface SceneObjectNodeProps {
  obj: SceneObject;
  sliderValues: Record<string, number>;
  simTimeRef: React.MutableRefObject<number>;
  showLabels: boolean;
}

function getClusterOffset(idx: number, total: number): [number, number, number] {
  const cols = Math.max(1, Math.ceil(Math.sqrt(total)));
  const row = Math.floor(idx / cols);
  const col = idx % cols;
  const rows = Math.ceil(total / cols);
  const spacing = 0.72;
  const x = (col - (cols - 1) / 2) * spacing;
  const z = (row - (rows - 1) / 2) * spacing;
  const y = ((idx % 3) - 1) * 0.22;
  return [x, y, z];
}

function SceneObjectNode({
  obj,
  sliderValues,
  simTimeRef,
  showLabels,
}: SceneObjectNodeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const particleRefs = useRef<Array<THREE.Group | null>>([]);
  const waveMeshRef = useRef<THREE.Mesh>(null);

  const px = evaluateNumericExpression(
    obj.positionExpression?.x,
    sliderValues,
    obj.position?.[0] ?? 0
  );
  const py = evaluateNumericExpression(
    obj.positionExpression?.y,
    sliderValues,
    obj.position?.[1] ?? 0.5
  );
  const pz = evaluateNumericExpression(
    obj.positionExpression?.z,
    sliderValues,
    obj.position?.[2] ?? 0
  );

  const sx = Math.max(
    0.05,
    evaluateNumericExpression(obj.scaleExpression?.x, sliderValues, obj.scale?.[0] ?? 1)
  );
  const sy = Math.max(
    0.05,
    evaluateNumericExpression(obj.scaleExpression?.y, sliderValues, obj.scale?.[1] ?? 1)
  );
  const sz = Math.max(
    0.05,
    evaluateNumericExpression(obj.scaleExpression?.z, sliderValues, obj.scale?.[2] ?? 1)
  );

  const opacity = THREE.MathUtils.clamp(
    evaluateNumericExpression(obj.opacityExpression, sliderValues, 1),
    0.08,
    1
  );

  const isHighlighted = evaluateBooleanExpression(
    obj.highlightCondition,
    sliderValues,
    false
  );
  const effectiveColor =
    isHighlighted && obj.highlightColor ? obj.highlightColor : obj.color || '#60a5fa';

  const particleCount = useMemo(() => {
    if (obj.type !== 'particleCluster') return 1;
    const raw = evaluateNumericExpression(obj.countExpression, sliderValues, 4);
    return Math.max(0, Math.min(48, Math.round(raw)));
  }, [obj.type, obj.countExpression, sliderValues]);

  const waveGeometry = useMemo(() => {
    if (obj.type !== 'wave') return null;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i += 1) {
      const t = (i / 40) * Math.PI * 4 - Math.PI * 2;
      pts.push(new THREE.Vector3(t * 0.7, Math.sin(t) * 0.6, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 48, 0.08, 10, false);
  }, [obj.type]);

  useEffect(() => {
    return () => {
      waveGeometry?.dispose();
    };
  }, [waveGeometry]);

  useFrame(() => {
    const t = simTimeRef.current;
    if (obj.type === 'particleCluster') {
      const target = obj.targetPosition ?? [0, py, 0];
      for (let i = 0; i < particleCount; i += 1) {
        const child = particleRefs.current[i];
        if (!child) continue;
        const [ox, oy, oz] = getClusterOffset(i, particleCount);

        if (obj.animationMode === 'collideAndCombine') {
          const phase = ((t * 0.42 + i * 0.14) % 1 + 1) % 1;
          const arcY = Math.sin(phase * Math.PI) * 0.65;
          const startX = px + ox;
          const startY = py + oy;
          const startZ = pz + oz;
          const endX = target[0] + ox * 0.65;
          const endY = target[1] + oy;
          const endZ = target[2] + oz * 0.65;
          child.position.set(
            THREE.MathUtils.lerp(startX, endX, phase),
            THREE.MathUtils.lerp(startY, endY, phase) + arcY,
            THREE.MathUtils.lerp(startZ, endZ, phase)
          );
          child.rotation.set(t * 0.4 + i, t * 0.6 + i, 0);
        } else if (obj.animationMode === 'orbit') {
          const radius = 0.8 + (i % 3) * 0.45;
          const angle = t * 0.65 + (i / Math.max(1, particleCount)) * Math.PI * 2;
          child.position.set(
            px + Math.cos(angle) * radius,
            py + oy + Math.sin(t * 1.3 + i) * 0.12,
            pz + Math.sin(angle) * radius
          );
          child.rotation.y = -angle;
        } else if (obj.animationMode === 'oscillate') {
          child.position.set(
            px + ox,
            py + oy + Math.sin(t * 2.2 + i * 0.7) * 0.14,
            pz + oz
          );
          child.rotation.y = Math.sin(t * 0.8 + i) * 0.35;
        } else {
          child.position.set(px + ox, py + oy, pz + oz);
        }
      }
      return;
    }

    if (groupRef.current) {
      if (obj.animationMode === 'oscillate') {
        groupRef.current.position.set(px, py + Math.sin(t * 2.0) * 0.18, pz);
      } else if (obj.animationMode === 'orbit') {
        const radius = Math.max(1.2, Math.hypot(px, pz));
        const baseAngle = Math.atan2(pz, px);
        const angle = baseAngle + t * 0.55;
        groupRef.current.position.set(
          Math.cos(angle) * radius,
          py,
          Math.sin(angle) * radius
        );
      } else {
        groupRef.current.position.set(px, py, pz);
      }
    }

    if (waveMeshRef.current && obj.type === 'wave') {
      waveMeshRef.current.position.y = Math.sin(t * 2.4) * 0.08;
    }
  });

  const labelYOffset =
    obj.type === 'box' || obj.type === 'cylinder' ? sy * 0.5 + 0.45 : sy + 0.85;

  if (obj.type === 'particleCluster') {
    return (
      <group>
        {Array.from({ length: particleCount }).map((_, idx) => {
          const [ox, oy, oz] = getClusterOffset(idx, particleCount);
          return (
            <group
              key={idx}
              ref={(el) => {
                particleRefs.current[idx] = el;
              }}
              position={[px + ox, py + oy, pz + oz]}
            >
              <MoleculeUnit
                obj={obj}
                isHighlighted={isHighlighted}
                effectiveColor={effectiveColor}
                opacity={opacity}
              />
            </group>
          );
        })}

      </group>
    );
  }

  return (
    <group
      ref={groupRef}
      position={[px, py, pz]}
      rotation={obj.rotation ?? [0, 0, 0]}
    >
      {obj.type === 'sphere' && (
        <group scale={[sx, sy, sz]}>
          <mesh castShadow receiveShadow>
            <sphereGeometry args={[0.55, 28, 22]} />
            <meshStandardMaterial
              color={effectiveColor}
              emissive={isHighlighted ? effectiveColor : '#000000'}
              emissiveIntensity={isHighlighted ? 0.35 : 0}
              roughness={0.28}
              metalness={0.25}
              transparent={opacity < 1}
              opacity={opacity}
            />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.72, 0.025, 10, 32]} />
            <meshStandardMaterial color="#9ca3af" roughness={0.4} metalness={0.7} />
          </mesh>
        </group>
      )}

      {obj.type === 'box' && (
        <group scale={[sx, sy, sz]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial
              color={effectiveColor}
              roughness={0.65}
              metalness={0.2}
              transparent={opacity < 1}
              opacity={opacity}
            />
          </mesh>
          <mesh position={[0, 0.52, 0]}>
            <boxGeometry args={[0.96, 0.04, 0.96]} />
            <meshStandardMaterial color="#2e3440" roughness={0.35} metalness={0.6} />
          </mesh>
        </group>
      )}

      {obj.type === 'cylinder' && (
        <group scale={[sx, sy, sz]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.65, 0.68, 1, 28]} />
            <meshStandardMaterial
              color={effectiveColor}
              roughness={0.55}
              metalness={0.25}
              transparent={opacity < 1}
              opacity={opacity}
            />
          </mesh>
          <mesh position={[0, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.64, 0.03, 10, 32]} />
            <meshStandardMaterial color="#34d399" roughness={0.3} metalness={0.55} />
          </mesh>
        </group>
      )}

      {obj.type === 'cone' && (
        <mesh scale={[sx, sy, sz]} castShadow receiveShadow>
          <coneGeometry args={[0.55, 1.1, 24]} />
          <meshStandardMaterial
            color={effectiveColor}
            roughness={0.38}
            metalness={0.25}
            transparent={opacity < 1}
            opacity={opacity}
          />
        </mesh>
      )}

      {obj.type === 'torus' && (
        <mesh scale={[sx, sy, sz]} castShadow receiveShadow>
          <torusGeometry args={[0.65, 0.16, 16, 36]} />
          <meshStandardMaterial
            color={effectiveColor}
            roughness={0.3}
            metalness={0.45}
            transparent={opacity < 1}
            opacity={opacity}
          />
        </mesh>
      )}

      {obj.type === 'plane' && (
        <mesh scale={[sx, sy, sz]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[1, 1]} />
          <meshStandardMaterial
            color={effectiveColor}
            roughness={0.8}
            metalness={0.1}
            side={THREE.DoubleSide}
            transparent={opacity < 1}
            opacity={opacity}
          />
        </mesh>
      )}

      {obj.type === 'arrow' && (
        <group scale={[sx, sy, sz]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.07, 0.9, 12]} />
            <meshStandardMaterial color={effectiveColor} roughness={0.3} metalness={0.4} />
          </mesh>
          <mesh position={[0, 1.05, 0]} castShadow>
            <coneGeometry args={[0.18, 0.35, 16]} />
            <meshStandardMaterial color={effectiveColor} roughness={0.25} metalness={0.45} />
          </mesh>
        </group>
      )}

      {obj.type === 'wave' && waveGeometry && (
        <mesh ref={waveMeshRef} geometry={waveGeometry} scale={[sx, sy, sz]} castShadow>
          <meshStandardMaterial
            color={effectiveColor}
            emissive={effectiveColor}
            emissiveIntensity={0.2}
            roughness={0.3}
            metalness={0.35}
          />
        </mesh>
      )}

    </group>
  );
}

interface ConnectionNodeProps {
  conn: SceneConnection;
  objectsById: Map<string, SceneObject>;
  sliderValues: Record<string, number>;
  simTimeRef: React.MutableRefObject<number>;
  showLabels: boolean;
}

function ConnectionNode({
  conn,
  objectsById,
  sliderValues,
  simTimeRef,
  showLabels,
}: ConnectionNodeProps) {
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const fromObj = objectsById.get(conn.fromId);
  const toObj = objectsById.get(conn.toId);

  const isActive = conn.activeExpression
    ? evaluateBooleanExpression(conn.activeExpression, sliderValues, true)
    : true;

  const fromPos = useMemo(() => {
    if (!fromObj) return new THREE.Vector3();
    return new THREE.Vector3(
      evaluateNumericExpression(fromObj.positionExpression?.x, sliderValues, fromObj.position[0]),
      evaluateNumericExpression(fromObj.positionExpression?.y, sliderValues, fromObj.position[1]),
      evaluateNumericExpression(fromObj.positionExpression?.z, sliderValues, fromObj.position[2])
    );
  }, [fromObj, sliderValues]);

  const toPos = useMemo(() => {
    if (!toObj) return new THREE.Vector3();
    return new THREE.Vector3(
      evaluateNumericExpression(toObj.positionExpression?.x, sliderValues, toObj.position[0]),
      evaluateNumericExpression(toObj.positionExpression?.y, sliderValues, toObj.position[1]),
      evaluateNumericExpression(toObj.positionExpression?.z, sliderValues, toObj.position[2])
    );
  }, [toObj, sliderValues]);

  useFrame(() => {
    if (!isActive || conn.style !== 'flow') return;
    const t = simTimeRef.current;
    for (let i = 0; i < 4; i += 1) {
      const m = pulseRefs.current[i];
      if (!m) continue;
      const frac = ((t * 0.45 + i * 0.25) % 1 + 1) % 1;
      m.position.lerpVectors(fromPos, toPos, frac);
      m.position.y += Math.sin(frac * Math.PI) * 0.35;
    }
  });

  if (!fromObj || !toObj || !isActive) return null;

  const mid = fromPos.clone().add(toPos).multiplyScalar(0.5);
  const length = Math.max(0.01, fromPos.distanceTo(toPos));
  const dir = toPos.clone().sub(fromPos).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir
  );
  const color = conn.color || '#60a5fa';

  return (
    <group>
      <mesh position={[mid.x, mid.y, mid.z]} quaternion={quat}>
        <cylinderGeometry
          args={[
            conn.style === 'bond' ? 0.05 : 0.02,
            conn.style === 'bond' ? 0.05 : 0.02,
            length,
            8,
          ]}
        />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={conn.style === 'flow' ? 0.35 : 0.85}
          roughness={0.4}
          metalness={0.3}
        />
      </mesh>

      {conn.style === 'arrow' && (
        <mesh
          position={[
            toPos.x - dir.x * 0.35,
            toPos.y - dir.y * 0.35,
            toPos.z - dir.z * 0.35,
          ]}
          quaternion={quat}
        >
          <coneGeometry args={[0.12, 0.3, 12]} />
          <meshStandardMaterial color={color} roughness={0.3} metalness={0.4} />
        </mesh>
      )}

      {conn.style === 'flow' &&
        [0, 1, 2, 3].map((idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              pulseRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[0.075, 10, 10]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.65}
              roughness={0.2}
            />
          </mesh>
        ))}

    </group>
  );
}

interface ProjectedLabelSpec {
  id: string;
  text: string;
  count?: number;
  color?: string;
  position: [number, number, number];
  isConnection?: boolean;
}

const _projVec = new THREE.Vector3();

function LabelProjector({
  specs,
  showLabels,
  viewportRef,
  domRefs,
}: {
  specs: ProjectedLabelSpec[];
  showLabels: boolean;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  domRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
}) {
  const { camera, size } = useThree();

  useFrame(() => {
    if (!showLabels) return;
    const width = viewportRef.current?.clientWidth || size.width;
    const height = viewportRef.current?.clientHeight || size.height;

    for (const spec of specs) {
      const el = domRefs.current[spec.id];
      if (!el) continue;

      _projVec.set(spec.position[0], spec.position[1], spec.position[2]);
      _projVec.project(camera);

      if (_projVec.z > 1) {
        el.style.opacity = '0';
        continue;
      }

      const rawX = (_projVec.x * 0.5 + 0.5) * width;
      const rawY = (-_projVec.y * 0.5 + 0.5) * height;
      const clampedX = Math.min(Math.max(rawX, 72), Math.max(72, width - 72));
      const clampedY = Math.min(Math.max(rawY, 22), Math.max(22, height - 22));

      el.style.opacity = '1';
      el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -50%)`;
    }
  });

  return null;
}

interface SceneLab3DProps {
  sceneGraph: SceneGraph;
  sliderValues: Record<string, number>;
  onSliderChange: (paramId: string, value: number) => void;
  onResetAll: () => void;
}

export const SceneLab3D: React.FC<SceneLab3DProps> = ({
  sceneGraph,
  sliderValues,
  onSliderChange,
  onResetAll,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const [isPlaying, setIsPlaying] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [stepTrigger, setStepTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [webglLost, setWebglLost] = useState(false);

  const simTimeRef = useRef(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const labelDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const controlsRef = useRef<any>(null);

  const objectsById = useMemo(() => {
    const map = new Map<string, SceneObject>();
    for (const o of sceneGraph.objects) {
      map.set(o.id, o);
    }
    return map;
  }, [sceneGraph.objects]);

  const liveTelemetry = useMemo(
    () => computeLiveTelemetry(sceneGraph, sliderValues),
    [sceneGraph, sliderValues]
  );

  const sliderSignature = useMemo(
    () => JSON.stringify(sliderValues),
    [sliderValues]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleStep = () => {
    setIsPlaying(false);
    simTimeRef.current += 0.35;
    setStepTrigger((n) => n + 1);
  };

  const handleReset = () => {
    simTimeRef.current = 0;
    onResetAll();
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
    setResetTrigger((n) => n + 1);
  };

  const labelSpecs = useMemo<ProjectedLabelSpec[]>(() => {
    const specs: ProjectedLabelSpec[] = [];
    for (const obj of sceneGraph.objects) {
      const px = evaluateNumericExpression(obj.positionExpression?.x, sliderValues, obj.position?.[0] ?? 0);
      const py = evaluateNumericExpression(obj.positionExpression?.y, sliderValues, obj.position?.[1] ?? 0.5);
      const pz = evaluateNumericExpression(obj.positionExpression?.z, sliderValues, obj.position?.[2] ?? 0);
      const sy = Math.max(0.05, evaluateNumericExpression(obj.scaleExpression?.y, sliderValues, obj.scale?.[1] ?? 1));

      if (obj.type === 'particleCluster') {
        const count = Math.max(0, Math.min(48, Math.round(evaluateNumericExpression(obj.countExpression, sliderValues, 4))));
        if (count === 0) continue;
        const isHighlighted = evaluateBooleanExpression(obj.highlightCondition, sliderValues, false);
        const color = isHighlighted && obj.highlightColor ? obj.highlightColor : obj.color || '#60a5fa';
        specs.push({
          id: `obj-${obj.id}`,
          text: obj.label,
          count,
          color,
          position: [px, py + 1.05, pz],
        });
      } else {
        const yOff = obj.type === 'box' || obj.type === 'cylinder' ? sy * 0.5 + 0.45 : sy + 0.75;
        specs.push({
          id: `obj-${obj.id}`,
          text: obj.label,
          position: [px, py + yOff, pz],
        });
      }
    }

    for (const conn of sceneGraph.connections) {
      if (!conn.label) continue;
      const isActive = conn.activeExpression
        ? evaluateBooleanExpression(conn.activeExpression, sliderValues, true)
        : true;
      if (!isActive) continue;
      const fromObj = objectsById.get(conn.fromId);
      const toObj = objectsById.get(conn.toId);
      if (!fromObj || !toObj) continue;
      const fx = evaluateNumericExpression(fromObj.positionExpression?.x, sliderValues, fromObj.position[0]);
      const fy = evaluateNumericExpression(fromObj.positionExpression?.y, sliderValues, fromObj.position[1]);
      const fz = evaluateNumericExpression(fromObj.positionExpression?.z, sliderValues, fromObj.position[2]);
      const tx = evaluateNumericExpression(toObj.positionExpression?.x, sliderValues, toObj.position[0]);
      const ty = evaluateNumericExpression(toObj.positionExpression?.y, sliderValues, toObj.position[1]);
      const tz = evaluateNumericExpression(toObj.positionExpression?.z, sliderValues, toObj.position[2]);
      specs.push({
        id: `conn-${conn.id}`,
        text: conn.label,
        position: [(fx + tx) * 0.5, (fy + ty) * 0.5 + 0.4, (fz + tz) * 0.5],
        isConnection: true,
      });
    }

    return specs;
  }, [sceneGraph.objects, sceneGraph.connections, objectsById, sliderValues]);

  const camPos = sceneGraph.cameraPosition ?? [0, 5.6, 12.2];

  return (
    <div
      className="relative flex flex-col w-full h-full bg-[#0d0e11] overflow-hidden select-none"
      data-testid="scene-lab-container"
      data-sim-playing={isPlaying ? 'true' : 'false'}
    >
      {/* Top Header Strip Inside 3D Lab */}
      <div className="flex items-center justify-between gap-4 px-4 py-2 bg-[#14161b] border-b border-[#1f232b] z-10 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-[#e5e7eb] truncate font-display">
            {sceneGraph.conceptTitle}
          </h2>
          <p className="text-[11px] text-[#9ca3af] truncate">
            {sceneGraph.visualMetaphor}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-[#1f232b] bg-[#0d0e11] text-[#e5e7eb] hover:border-[#60a5fa]/60 hover:text-[#60a5fa] transition-colors whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={handleStep}
            aria-label="Step forward simulation"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-[#1f232b] bg-[#0d0e11] text-[#9ca3af] hover:text-[#e5e7eb] hover:border-[#2e3440] transition-colors whitespace-nowrap"
          >
            <StepForward className="w-3.5 h-3.5" />
            <span>Step</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset simulation"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-[#1f232b] bg-[#0d0e11] text-[#9ca3af] hover:text-[#e5e7eb] hover:border-[#2e3440] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            aria-label={showLabels ? 'Hide 3D labels' : 'Show 3D labels'}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              showLabels
                ? 'border-[#60a5fa]/50 bg-[#60a5fa]/10 text-[#60a5fa]'
                : 'border-[#1f232b] bg-[#0d0e11] text-[#9ca3af] hover:text-[#e5e7eb]'
            }`}
          >
            {showLabels ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Labels</span>
          </button>
        </div>
      </div>

      {/* Main WebGL Viewport */}
      <div
        ref={viewportRef}
        className="relative flex-1 min-h-[240px]"
        data-testid="scene-lab-canvas"
      >
        {webglLost ? (
          <div className="flex items-center justify-center w-full h-full bg-[#0d0e11] text-xs text-[#f87171]">
            WebGL context paused or unavailable. Reload or reset viewport to restore 3D rendering.
          </div>
        ) : (
          <Canvas
            dpr={isSoftwareGl ? 1 : [1, 2]}
            shadows={!isSoftwareGl}
            frameloop={isSoftwareGl ? 'demand' : 'always'}
            camera={{ position: camPos, fov: 42, near: 0.1, far: 100 }}
            gl={{
              antialias: !isSoftwareGl,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.1,
            }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener('webglcontextlost', (e) => {
                e.preventDefault();
                setWebglLost(true);
              });
              gl.domElement.addEventListener('webglcontextrestored', () => {
                setWebglLost(false);
              });
            }}
          >
            <color attach="background" args={['#0d0e11']} />
            <fog attach="fog" args={['#0d0e11', 18, 42]} />

            <StudioEnvironment />
            <FrameDriver
              isPlaying={isPlaying}
              isSoftwareGl={isSoftwareGl}
              simTimeRef={simTimeRef}
              stepTrigger={stepTrigger}
              resetTrigger={resetTrigger}
              sliderSignature={sliderSignature}
            />
            <LabelProjector
              specs={labelSpecs}
              showLabels={showLabels}
              viewportRef={viewportRef}
              domRefs={labelDomRefs}
            />

            <hemisphereLight args={['#93c5fd', '#111827', 0.85]} />
            <directionalLight
              position={[7, 11, 7]}
              intensity={2.0}
              color="#fff4e6"
              castShadow={!isSoftwareGl}
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
              shadow-camera-left={-10}
              shadow-camera-right={10}
              shadow-camera-top={10}
              shadow-camera-bottom={-10}
              shadow-bias={-0.0005}
              shadow-normalBias={0.02}
            />
            <directionalLight
              position={[-8, 6, -8]}
              intensity={0.9}
              color="#60a5fa"
            />

            <Grid
              position={[0, 0, 0]}
              args={[26, 26]}
              cellSize={1}
              cellThickness={0.5}
              cellColor="#1f232b"
              sectionSize={5}
              sectionThickness={1}
              sectionColor="#2a313d"
              fadeDistance={24}
              fadeStrength={1.2}
              infiniteGrid
            />

            {sceneGraph.objects.map((obj) => (
              <SceneObjectNode
                key={obj.id}
                obj={obj}
                sliderValues={sliderValues}
                simTimeRef={simTimeRef}
                showLabels={showLabels}
              />
            ))}

            {sceneGraph.connections.map((conn) => (
              <ConnectionNode
                key={conn.id}
                conn={conn}
                objectsById={objectsById}
                sliderValues={sliderValues}
                simTimeRef={simTimeRef}
                showLabels={showLabels}
              />
            ))}

            <OrbitControls
              ref={controlsRef}
              makeDefault
              enableDamping={!isSoftwareGl}
              dampingFactor={0.07}
              minDistance={4}
              maxDistance={24}
              maxPolarAngle={Math.PI / 2 - 0.05}
            />
          </Canvas>
        )}

        {/* Clamped Floating 3D Labels (never clip outside viewport) */}
        {showLabels && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden z-[5]">
            {labelSpecs.map((spec) => (
              <div
                key={spec.id}
                ref={(el) => {
                  labelDomRefs.current[spec.id] = el;
                }}
                style={{ opacity: 0, position: 'absolute', left: 0, top: 0 }}
                className={
                  spec.isConnection
                    ? 'bg-[#0d0e11]/95 border border-[#1f232b] px-1.5 py-0.5 rounded text-[10px] font-mono text-[#9ca3af] whitespace-nowrap'
                    : 'bg-[#14161b]/95 border border-[#1f232b] px-2 py-0.5 rounded text-[11px] text-[#e5e7eb] whitespace-nowrap'
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  {spec.color && (
                    <span
                      className="inline-block w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: spec.color }}
                    />
                  )}
                  <span>{spec.text}</span>
                  {typeof spec.count === 'number' && (
                    <span className="font-mono text-[#9ca3af] tabular-nums">
                      ({spec.count})
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Solid/High-Opacity Live Telemetry HUD (no backdrop-blur over WebGL) */}
        {liveTelemetry.length > 0 && (
          <div
            data-testid="live-telemetry-hud"
            className="absolute top-2.5 right-2.5 z-10 w-[248px] bg-[#14161b]/95 border border-[#1f232b] rounded-md p-2.5 pointer-events-auto"
          >
            <div className="text-[10px] font-medium tracking-wide text-[#9ca3af] mb-1.5">
              Live Telemetry
            </div>
            <div className="space-y-1.5">
              {liveTelemetry.map((item) => {
                const valueColor =
                  item.status === 'target'
                    ? 'text-[#34d399]'
                    : item.status === 'trap'
                    ? 'text-[#f87171]'
                    : 'text-[#e5e7eb]';
                return (
                  <div
                    key={item.id}
                    className="flex items-baseline justify-between gap-2 text-xs border-t border-[#1f232b]/70 pt-1 first:border-t-0 first:pt-0"
                  >
                    <span className="text-[#9ca3af] truncate">{item.label}</span>
                    <span className={`font-mono font-medium tabular-nums shrink-0 ${valueColor}`}>
                      {item.value}
                      {item.unit ? (
                        <span className="text-[10px] text-[#6b7280] ml-1">{item.unit}</span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Parameter Controls Bar */}
      {sceneGraph.parameters.length > 0 && (
        <div className="bg-[#14161b] border-t border-[#1f232b] px-4 py-2.5 z-10 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-2">
            {sceneGraph.parameters.map((param) => {
              const val = sliderValues[param.id] ?? param.defaultValue;
              return (
                <div key={param.id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor={`param-${param.id}`}
                      className="text-[#e5e7eb] font-medium truncate"
                    >
                      {param.label}
                    </label>
                    <span className="font-mono text-[#60a5fa] tabular-nums shrink-0">
                      {val}
                      {param.unit ? ` ${param.unit}` : ''}
                    </span>
                  </div>
                  <input
                    id={`param-${param.id}`}
                    type="range"
                    min={param.min}
                    max={param.max}
                    step={param.step}
                    value={val}
                    onChange={(e) => onSliderChange(param.id, Number(e.target.value))}
                    className="axiom-slider w-full"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
