import { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PatchGenerator, type PatchData, type BoundaryRing, type PatchControlPoint } from '@/utils/PatchGenerator';
import { useWorkspace } from '@/store/useWorkspace';

interface PatchMeshProps {
  patchData: PatchData;
  patchId: string;
  onControlPointMove: (patchId: string, cpIndex: number, newPos: THREE.Vector3) => void;
  editMode: boolean;
}

function ControlPointHandle({
  position,
  index,
  onMove,
  editMode,
}: {
  position: THREE.Vector3;
  index: number;
  onMove: (idx: number, pos: THREE.Vector3) => void;
  editMode: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const { camera, gl, raycaster } = useThree();
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragPlane = useMemo(() => new THREE.Plane(), []);
  const dragOffset = useMemo(() => new THREE.Vector3(), []);
  const hitPoint = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    const scale = hovered ? 1.3 : 1.0;
    meshRef.current.scale.lerp(new THREE.Vector3(scale, scale, scale), Math.min(1, delta * 10));
    const mat = meshRef.current.material as THREE.MeshStandardMaterial;
    if (hovered || dragging) {
      mat.emissive.lerp(new THREE.Color('#D4AF37'), Math.min(1, delta * 8));
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 0.8, Math.min(1, delta * 8));
    } else {
      mat.emissive.lerp(new THREE.Color('#10B981'), Math.min(1, delta * 6));
      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, 0.4, Math.min(1, delta * 6));
    }
  });

  useEffect(() => {
    if (!editMode) return;
    const dom = gl.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (!meshRef.current) return;
      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObject(meshRef.current, false);
      if (hits.length > 0) {
        e.stopPropagation();
        dom.setPointerCapture(e.pointerId);
        setDragging(true);

        const viewDir = camera.position.clone().sub(position).normalize();
        dragPlane.setFromNormalAndCoplanarPoint(viewDir, position);
        if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
          dragOffset.copy(position).sub(hitPoint);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      e.stopPropagation();
      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const newPos = hitPoint.clone().add(dragOffset);
        onMove(index, newPos);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragging) {
        try { dom.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
        setDragging(false);
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
    };
  }, [editMode, dragging, camera, gl, raycaster, position, index, onMove, dragPlane, dragOffset, hitPoint]);

  if (!editMode) return null;

  return (
    <mesh
      ref={meshRef}
      position={position}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'grab'; }}
      onPointerOut={(e) => { e.stopPropagation(); setHovered(false); document.body.style.cursor = 'default'; }}
    >
      <sphereGeometry args={[0.15, 16, 16]} />
      <meshStandardMaterial
        color="#10B981"
        emissive="#10B981"
        emissiveIntensity={0.4}
        roughness={0.3}
        metalness={0.6}
        transparent
        opacity={0.9}
      />
    </mesh>
  );
}

function PatchMesh({ patchData, patchId, onControlPointMove, editMode }: PatchMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [currentPatch, setCurrentPatch] = useState<PatchData>(patchData);
  const [cpOffsets, setCpOffsets] = useState<THREE.Vector3[]>(
    patchData.controlPoints.map(() => new THREE.Vector3(0, 0, 0))
  );

  const handleCPMove = useCallback((cpIndex: number, newPos: THREE.Vector3) => {
    const cp = currentPatch.controlPoints[cpIndex];
    const newOffset = newPos.clone().sub(cp.position);
    const newOffsets = [...cpOffsets];
    newOffsets[cpIndex] = newOffset;
    setCpOffsets(newOffsets);

    const newPatch = PatchGenerator.regenerateWithControlPoints(currentPatch, newOffsets);
    setCurrentPatch(newPatch);

    onControlPointMove(patchId, cpIndex, newPos);
  }, [currentPatch, cpOffsets, onControlPointMove, patchId]);

  useEffect(() => {
    if (meshRef.current && currentPatch.geometry) {
      meshRef.current.geometry.dispose();
      meshRef.current.geometry = currentPatch.geometry;
      currentPatch.geometry.computeVertexNormals();
    }
  }, [currentPatch]);

  const boundaryLine = useMemo(() => {
    const ring = currentPatch.boundaryRing;
    const pts = ring.vertices.map((v) => v.clone());
    pts.push(pts[0].clone());
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [currentPatch.boundaryRing]);

  const cpPositions = useMemo(
    () => currentPatch.controlPoints.map((cp) => cp.worldPosition.clone()),
    [currentPatch.controlPoints]
  );

  return (
    <group>
      <mesh ref={meshRef} geometry={currentPatch.geometry} castShadow receiveShadow>
        <meshStandardMaterial
          color="#CB6D4F"
          roughness={0.85}
          metalness={0.05}
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
          emissive="#B8860B"
          emissiveIntensity={0.08}
        />
      </mesh>

      <lineSegments geometry={boundaryLine}>
        <lineBasicMaterial color="#D4AF37" linewidth={2} transparent opacity={0.8} />
      </lineSegments>

      {editMode && cpPositions.map((pos, i) => (
        <ControlPointHandle
          key={`cp-${patchId}-${i}`}
          position={pos}
          index={i}
          onMove={handleCPMove}
          editMode={editMode}
        />
      ))}
    </group>
  );
}

interface PatchSystemProps {
  editMode: boolean;
}

export default function PatchSystem({ editMode }: PatchSystemProps) {
  const patches = useWorkspace((s) => s.patches);
  const updatePatchCP = useWorkspace((s) => s.updatePatchControlPoint);

  const handleCPMove = useCallback((patchId: string, cpIndex: number, newPos: THREE.Vector3) => {
    updatePatchCP(patchId, cpIndex, [newPos.x, newPos.y, newPos.z]);
  }, [updatePatchCP]);

  return (
    <group>
      {Array.from(patches.entries()).map(([id, patchState]) => (
        <PatchMesh
          key={id}
          patchData={patchState.data}
          patchId={id}
          onControlPointMove={handleCPMove}
          editMode={editMode}
        />
      ))}
    </group>
  );
}
