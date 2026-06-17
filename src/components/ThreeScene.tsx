import { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Grid, PerspectiveCamera, Environment, Effects } from '@react-three/drei';
import { EffectComposer, Bloom, SMAA } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useWorkspace, type FragmentState } from '@/store/useWorkspace';
import { MagneticSnapEngine } from '@/utils/MagneticSnapEngine';
import type { SnapResult } from '../../shared/types';

const SNAP_ENGINE = new MagneticSnapEngine();

interface FragmentMeshProps {
  fragState: FragmentState;
  onReady: (id: string, mesh: THREE.Group, geometry: THREE.BufferGeometry, edges: number[]) => void;
}

function FragmentMesh({ fragState, onReady }: FragmentMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const edgesRef = useRef<THREE.LineSegments>(null);
  const [ready, setReady] = useState(false);
  const { snapParams, selectedFragmentId, hoveredFragmentId } = useWorkspace();
  const initialPos = useMemo(() => new THREE.Vector3(...fragState.meta.position), [fragState.meta.id]);
  const initialRot = useMemo(() => new THREE.Euler(...fragState.meta.rotation), [fragState.meta.id]);
  const highlightColor = useMemo(() => new THREE.Color('#B8860B'), []);
  const hoverColor = useMemo(() => new THREE.Color('#D4AF37'), []);
  const origMaterial = useRef<THREE.MeshStandardMaterial | null>(null);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const group = groupRef.current;
    group.updateMatrixWorld(true);
    SNAP_ENGINE.updateWorldEdges(fragState.meta.id, group);

    const isSelected = selectedFragmentId === fragState.meta.id;
    const isHovered = hoveredFragmentId === fragState.meta.id && !isSelected;
    const mesh = meshRef.current;
    const edges = edgesRef.current;
    if (mesh) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (isSelected) {
        mat.emissive.lerp(highlightColor, Math.min(1, delta * 8));
        mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 0.45, Math.min(1, delta * 8));
      } else if (isHovered) {
        mat.emissive.lerp(hoverColor, Math.min(1, delta * 8));
        mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 0.25, Math.min(1, delta * 8));
      } else {
        mat.emissive.lerp(new THREE.Color(0, 0, 0), Math.min(1, delta * 6));
        mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 0, Math.min(1, delta * 6));
      }
    }
    if (edges) {
      edges.visible = snapParams.showEdges && (isSelected || fragState.isSnapped);
      if (edges.visible) {
        const eMat = edges.material as THREE.LineBasicMaterial;
        eMat.color.set(isSelected ? '#10B981' : '#B8860B');
        eMat.opacity = THREE.MathUtils.lerp(eMat.opacity, isSelected ? 1 : 0.6, Math.min(1, delta * 6));
      }
    }
  });

  useEffect(() => {
    if (groupRef.current && meshRef.current && !ready) {
      const mesh = meshRef.current;
      const geom = mesh.geometry;
      const edges = (groupRef.current.userData as { breakEdges: number[] }).breakEdges;
      SNAP_ENGINE.registerFragmentEdges(fragState.meta.id, geom, edges);
      setReady(true);
      requestAnimationFrame(() => onReady(fragState.meta.id, groupRef.current!, geom, edges));
    }
    if (meshRef.current && !origMaterial.current) {
      origMaterial.current = (meshRef.current.material as THREE.MeshStandardMaterial).clone();
    }
  }, [fragState.meta.id, ready, onReady]);

  const geometry = fragState.mesh?.children[0] as THREE.Mesh | undefined;
  const edgeGeom = fragState.mesh?.children[1] as THREE.LineSegments | undefined;

  return (
    <group
      ref={groupRef}
      position={initialPos}
      rotation={initialRot}
      visible={fragState.isVisible}
      userData={{ fragmentId: fragState.meta.id, breakEdges: (fragState.mesh?.userData as { breakEdges: number[] })?.breakEdges ?? [] }}
    >
      {geometry && (
        <mesh
          ref={meshRef}
          geometry={geometry.geometry}
          material={geometry.material}
          castShadow
          receiveShadow
          userData={{ fragmentId: fragState.meta.id }}
        />
      )}
      {edgeGeom && (
        <lineSegments
          ref={edgesRef}
          geometry={edgeGeom.geometry}
          material={edgeGeom.material}
          visible={false}
        />
      )}
    </group>
  );
}

interface SnapRippleProps {
  point: THREE.Vector3;
  alive: boolean;
}

function SnapRipple({ point, alive }: SnapRippleProps) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, delta) => {
    if (!ref.current || !alive) return;
    const mat = ref.current.material as THREE.MeshBasicMaterial;
    const s = Math.min(3, ref.current.scale.x + delta * 6);
    ref.current.scale.set(s, s, s);
    mat.opacity = Math.max(0, mat.opacity - delta * 1.5);
  });
  useEffect(() => {
    if (ref.current && alive) {
      ref.current.scale.set(0.2, 0.2, 0.2);
      (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.85;
    }
  }, [alive, point.x, point.y, point.z]);
  if (!alive) return null;
  return (
    <mesh ref={ref} position={point} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.4, 0.5, 64]} />
      <meshBasicMaterial color="#10B981" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

interface SceneContextValue {
  snapEngine: MagneticSnapEngine;
  triggerSnapAnimation: (
    sourceId: string,
    targetId: string,
    transform: { translation: THREE.Vector3; rotation: THREE.Quaternion },
    contactPoint: THREE.Vector3
  ) => void;
  getMeshById: (id: string) => THREE.Group | undefined;
}

export const SceneContext = {
  current: null as SceneContextValue | null,
};

interface SceneContentProps {
  onMeshReady: (id: string, mesh: THREE.Group, geom: THREE.BufferGeometry, edges: number[]) => void;
  onSnap: (result: SnapResult, contact: THREE.Vector3) => void;
}

function SceneContent({ onMeshReady, onSnap }: SceneContentProps) {
  const fragments = useWorkspace((s) => s.fragments);
  const snapParams = useWorkspace((s) => s.snapParams);
  const selectFragment = useWorkspace((s) => s.selectFragment);
  const setHovered = useWorkspace((s) => s.setHoveredFragmentId);
  const toggleSnapped = useWorkspace((s) => s.toggleSnapped);
  const addSnapResult = useWorkspace((s) => s.addSnapResult);
  const setCurrentSnapInfo = useWorkspace((s) => s.setCurrentSnapInfo);
  const setFps = useWorkspace((s) => s.setFps);
  const { camera, scene, gl } = useThree();

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const pointerNDC = useMemo(() => new THREE.Vector2(), []);
  const dragPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const dragOffset = useMemo(() => new THREE.Vector3(), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);
  const dragState = useRef<{ id: string; button: number } | null>(null);
  const snapAnimState = useRef<{ id: string; targetPos: THREE.Vector3; targetQuat: THREE.Quaternion; progress: number } | null>(null);
  const meshRegistry = useRef(new Map<string, THREE.Group>());
  const [rippleData, setRippleData] = useState<{ point: THREE.Vector3; alive: boolean; time: number }>({
    point: new THREE.Vector3(),
    alive: false,
    time: 0,
  });

  const handleMeshReady: SceneContentProps['onMeshReady'] = (id, mesh, _geom, _edges) => {
    meshRegistry.current.set(id, mesh);
    onMeshReady(id, mesh, _geom, _edges);
  };

  const getFragmentMeshes = () => {
    const meshes: THREE.Mesh[] = [];
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && (obj as THREE.Mesh).userData?.fragmentId) {
        meshes.push(obj as THREE.Mesh);
      }
    });
    return meshes;
  };

  const triggerSnapAnimation = (
    sourceId: string,
    _targetId: string,
    transform: { translation: THREE.Vector3; rotation: THREE.Quaternion },
    contactPoint: THREE.Vector3
  ) => {
    const mesh = meshRegistry.current.get(sourceId);
    if (!mesh) return;
    const targetPos = mesh.position.clone().add(transform.translation);
    const targetQuat = transform.rotation.clone().premultiply(mesh.quaternion.clone());
    snapAnimState.current = { id: sourceId, targetPos, targetQuat, progress: 0 };
    setRippleData({ point: contactPoint.clone(), alive: true, time: performance.now() });
    setTimeout(() => setRippleData((d) => ({ ...d, alive: false })), 900);
  };

  useEffect(() => {
    SceneContext.current = {
      snapEngine: SNAP_ENGINE,
      triggerSnapAnimation,
      getMeshById: (id) => meshRegistry.current.get(id),
    };
  }, []);

  useFrame((state, delta) => {
    const fps = 1 / Math.max(0.0001, delta);
    setFps(Math.round(fps * 0.1 + (useWorkspace.getState().fps) * 0.9));

    if (snapAnimState.current) {
      const a = snapAnimState.current;
      const mesh = meshRegistry.current.get(a.id);
      if (mesh) {
        a.progress = Math.min(1, a.progress + delta * 5);
        const t = 1 - Math.pow(1 - a.progress, 3);
        mesh.position.lerpVectors(mesh.position.clone().set(...mesh.position.toArray()), a.targetPos, t);
        mesh.quaternion.slerp(a.targetQuat, t);
        mesh.updateMatrixWorld(true);
      }
      if (a.progress >= 1) {
        snapAnimState.current = null;
      }
    }

    if (dragState.current && snapParams.snapEnabled && !snapAnimState.current) {
      const id = dragState.current.id;
      const candidate = SNAP_ENGINE.findClosestCandidate(id, Array.from(meshRegistry.current.keys()), snapParams.distanceThreshold);
      if (candidate) {
        setCurrentSnapInfo({ sourceId: id, targetId: candidate.targetId, minDistance: candidate.minDistance });
        if (candidate.minDistance < snapParams.distanceThreshold * snapParams.sensitivity) {
          const sourceMesh = meshRegistry.current.get(id);
          const targetMesh = meshRegistry.current.get(candidate.targetId);
          if (sourceMesh && targetMesh) {
            const transform = SNAP_ENGINE.computeSnapTransform(sourceMesh, targetMesh, candidate, id);
            const contactPoint = candidate.closestTargetPoint.clone().add(candidate.closestSourcePoint).multiplyScalar(0.5);
            triggerSnapAnimation(id, candidate.targetId, transform, contactPoint);
            const result: SnapResult = {
              sourceId: id,
              targetId: candidate.targetId,
              translation: [transform.translation.x, transform.translation.y, transform.translation.z],
              rotation: [transform.rotation.x, transform.rotation.y, transform.rotation.z, transform.rotation.w],
              minDistance: candidate.minDistance,
              timestamp: Date.now(),
            };
            addSnapResult(result);
            toggleSnapped(id, candidate.targetId);
            onSnap(result, contactPoint);
            dragState.current = null;
            setCurrentSnapInfo(null);
          }
        }
      } else {
        setCurrentSnapInfo(null);
      }
    } else if (!dragState.current) {
      setCurrentSnapInfo(null);
    }
  });

  useEffect(() => {
    const dom = gl.domElement;

    const updateNDC = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      updateNDC(e);
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(getFragmentMeshes(), false);
      if (hits.length > 0) {
        const mesh = hits[0].object as THREE.Mesh;
        const id = (mesh.userData as { fragmentId: string }).fragmentId;
        if (!id) return;
        selectFragment(id);
        dom.setPointerCapture(e.pointerId);

        const group = meshRegistry.current.get(id);
        if (!group) return;

        const planeUp = camera.up.clone();
        dragPlane.normal.copy(planeUp).negate();
        const camToObj = group.position.clone().sub(camera.position);
        const viewDir = camToObj.clone().normalize();
        dragPlane.normal.copy(viewDir).negate();
        dragPlane.constant = -group.position.dot(dragPlane.normal);

        if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
          dragOffset.copy(group.position).sub(hitPoint);
        }
        dragState.current = { id, button: e.button };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNDC(e);

      if (dragState.current) {
        const { id } = dragState.current;
        const group = meshRegistry.current.get(id);
        if (!group) return;
        raycaster.setFromCamera(pointerNDC, camera);
        if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
          const newPos = hitPoint.clone().add(dragOffset);
          group.position.copy(newPos);
          group.updateMatrixWorld(true);
        }
      } else {
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(getFragmentMeshes(), false);
        if (hits.length > 0) {
          const id = ((hits[0].object as THREE.Mesh).userData as { fragmentId: string }).fragmentId;
          setHovered(id ?? null);
          dom.style.cursor = 'grab';
        } else {
          setHovered(null);
          dom.style.cursor = 'default';
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      try { dom.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      dragState.current = null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        selectFragment(null);
        dragState.current = null;
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [camera, gl, raycaster, pointerNDC, dragPlane, dragOffset, hitPoint, selectFragment, setHovered]);

  const fragStates = Array.from(fragments.values());

  return (
    <>
      <PerspectiveCamera makeDefault position={[12, 9, 16]} fov={50} near={0.1} far={500} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={3}
        maxDistance={60}
        maxPolarAngle={Math.PI / 2 + 0.1}
        mouseButtons={{
          LEFT: undefined,
          MIDDLE: THREE.MOUSE.ROTATE,
          RIGHT: THREE.MOUSE.ROTATE,
        }}
        touches={{ ONE: undefined, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      />

      <color attach="background" args={['#0A0F1E']} />
      <fog attach="fog" args={['#0A0F1E', 20, 60]} />

      <ambientLight intensity={0.38} color="#88a4ff" />
      <directionalLight
        position={[10, 15, 8]}
        intensity={1.35}
        color="#fff6e0"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <pointLight position={[-10, 6, -6]} intensity={0.55} color="#a0c4ff" distance={40} />
      <pointLight position={[6, 4, -10]} intensity={0.35} color="#ffd4a0" distance={35} />
      <rectAreaLight position={[0, 15, 0]} width={14} height={14} intensity={1.2} color="#ffffff" rotation={[-Math.PI / 2, 0, 0]} />

      <Grid
        position={[0, -0.01, 0]}
        args={[40, 40]}
        cellSize={1}
        cellThickness={0.4}
        cellColor="#1e2a44"
        sectionSize={5}
        sectionThickness={0.9}
        sectionColor="#394a6d"
        fadeDistance={45}
        fadeStrength={1.2}
        infiniteGrid
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[30, 64]} />
        <meshStandardMaterial color="#0B1225" roughness={1} metalness={0} />
      </mesh>

      {fragStates
        .filter((f) => f.isLoaded && f.mesh)
        .map((f) => (
          <FragmentMesh key={f.meta.id} fragState={f} onReady={handleMeshReady} />
        ))}

      <SnapRipple point={rippleData.point} alive={rippleData.alive} />

      <Effects>
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <Bloom
            intensity={0.55}
            luminanceThreshold={0.4}
            luminanceSmoothing={0.9}
            mipmapBlur
            radius={0.55}
          />
          <SMAA />
        </EffectComposer>
      </Effects>

      <Environment preset="night" />
    </>
  );
}

interface ThreeSceneProps {
  onMeshReady: (id: string, mesh: THREE.Group, geom: THREE.BufferGeometry, edges: number[]) => void;
  onSnap: (result: SnapResult, contact: THREE.Vector3) => void;
}

export default function ThreeScene({ onMeshReady, onSnap }: ThreeSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
    >
      <SceneContent onMeshReady={onMeshReady} onSnap={onSnap} />
    </Canvas>
  );
}
