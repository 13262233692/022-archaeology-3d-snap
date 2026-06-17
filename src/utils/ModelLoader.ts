import * as THREE from 'three';
import type { FragmentMeta } from '../../shared/types';
import { buildPotFragment, buildBreakEdgeIndices } from './PotFragmentBuilder';

export interface LoadProgress {
  id: string;
  progress: number;
}

export interface LoadCallbacks {
  onProgress?: (p: LoadProgress) => void;
  onComplete?: (id: string, group: THREE.Group, edges: number[]) => void;
  onError?: (id: string, err: Error) => void;
}

export async function loadFragmentModel(
  meta: FragmentMeta,
  index: number,
  callbacks: LoadCallbacks
): Promise<{ group: THREE.Group; breakEdges: number[] }> {
  return new Promise((resolve, reject) => {
    const duration = 350 + Math.random() * 700;
    const start = performance.now();

    const simulate = () => {
      const elapsed = performance.now() - start;
      const raw = Math.min(1, elapsed / duration);
      const progress = raw < 1 ? 0.05 + raw * 0.92 : 1;
      callbacks.onProgress?.({ id: meta.id, progress });

      if (raw < 1) {
        requestAnimationFrame(simulate);
      } else {
        try {
          const geometry = buildPotFragment({
            id: index,
            color: meta.color,
            seed: index * 17 + 3,
          });
          const material = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.04,
            flatShading: false,
            side: THREE.DoubleSide,
          });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.name = `mesh-${meta.id}`;

          const breakEdges = buildBreakEdgeIndices(geometry);

          const edgesGeo = new THREE.EdgesGeometry(geometry, 22);
          const edgesMat = new THREE.LineBasicMaterial({
            color: 0x8b5a2b,
            transparent: true,
            opacity: 0.55,
          });
          const edges = new THREE.LineSegments(edgesGeo, edgesMat);
          edges.name = `edges-${meta.id}`;
          edges.visible = false;

          const group = new THREE.Group();
          group.name = `fragment-${meta.id}`;
          (group as unknown as { userData: { fragmentId: string; breakEdges: number[] } }).userData = {
            fragmentId: meta.id,
            breakEdges,
          };
          group.add(mesh);
          group.add(edges);
          group.position.set(...meta.position);
          group.rotation.set(...meta.rotation);

          callbacks.onComplete?.(meta.id, group, breakEdges);
          resolve({ group, breakEdges });
        } catch (e) {
          const err = e instanceof Error ? e : new Error(String(e));
          callbacks.onError?.(meta.id, err);
          reject(err);
        }
      }
    };
    requestAnimationFrame(simulate);
  });
}

export async function loadAllFragments(
  metas: FragmentMeta[],
  callbacks: LoadCallbacks & { onTotalProgress?: (pct: number) => void }
): Promise<Map<string, { group: THREE.Group; breakEdges: number[] }>> {
  const results = new Map<string, { group: THREE.Group; breakEdges: number[] }>();
  const perFragmentTarget = 100 / metas.length;
  const progressPerId = new Map<string, number>();
  let loadedCount = 0;

  const updateTotal = () => {
    let total = loadedCount * 100;
    progressPerId.forEach((p) => (total += p * perFragmentTarget));
    callbacks.onTotalProgress?.(Math.min(100, total / metas.length));
  };

  const tasks = metas.map(async (meta, idx) => {
    const result = await loadFragmentModel(meta, idx, {
      onProgress: (p) => {
        progressPerId.set(p.id, p.progress);
        callbacks.onProgress?.(p);
        updateTotal();
      },
      onComplete: (id, group, edges) => {
        results.set(id, { group, breakEdges: edges });
        loadedCount++;
        callbacks.onComplete?.(id, group, edges);
        updateTotal();
      },
      onError: callbacks.onError,
    });
    return { id: meta.id, ...result };
  });

  await Promise.all(tasks);
  return results;
}
