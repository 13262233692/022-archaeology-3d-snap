import * as THREE from 'three';

export interface SnapCandidateInfo {
  targetId: string;
  minDistance: number;
  closestSourcePoint: THREE.Vector3;
  closestTargetPoint: THREE.Vector3;
  matchedEdgeIndex: number;
}

export interface SnapTransform {
  translation: THREE.Vector3;
  rotation: THREE.Quaternion;
}

interface BoundingSphere {
  center: THREE.Vector3;
  radius: number;
}

interface SpatialCell {
  fragmentIds: string[];
}

type LODLevel = 'idle' | 'dragging' | 'approaching';

const LOD_SAMPLE_COUNTS: Record<LODLevel, number> = {
  idle: 16,
  dragging: 32,
  approaching: 60,
};

const CELL_SIZE = 4;
const GRID_EXTENT = 30;

export class MagneticSnapEngine {
  private localEdgeCache: Map<string, Float32Array> = new Map();
  private worldEdgeCache: Map<string, Float32Array> = new Map();
  private boundingSpheres: Map<string, BoundingSphere> = new Map();
  private spatialGrid: Map<string, SpatialCell> = new Map();
  private fragmentPositions: Map<string, THREE.Vector3> = new Map();
  private currentLOD: Map<string, LODLevel> = new Map();
  private dirtyFragments: Set<string> = new Set();
  private allFragmentIds: string[] = [];

  public registerFragmentEdges(fragmentId: string, geometry: THREE.BufferGeometry, edgeIndices: number[]): void {
    const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const maxSamples = 80;
    const step = Math.max(1, Math.floor(edgeIndices.length / maxSamples));
    const sampledIndices: number[] = [];
    for (let i = 0; i < edgeIndices.length; i += step) {
      const idx = edgeIndices[i];
      if (idx >= 0 && idx < positionAttr.count) {
        sampledIndices.push(idx);
      }
    }

    const localArr = new Float32Array(sampledIndices.length * 3);
    for (let i = 0; i < sampledIndices.length; i++) {
      localArr[i * 3] = positionAttr.getX(sampledIndices[i]);
      localArr[i * 3 + 1] = positionAttr.getY(sampledIndices[i]);
      localArr[i * 3 + 2] = positionAttr.getZ(sampledIndices[i]);
    }
    this.localEdgeCache.set(fragmentId, localArr);
    this.worldEdgeCache.set(fragmentId, new Float32Array(localArr.length));
    this.currentLOD.set(fragmentId, 'idle');
    this.dirtyFragments.add(fragmentId);

    if (!this.allFragmentIds.includes(fragmentId)) {
      this.allFragmentIds.push(fragmentId);
    }

    this.computeBoundingSphere(fragmentId, localArr);
  }

  private computeBoundingSphere(id: string, localArr: Float32Array): void {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < localArr.length; i += 3) {
      const x = localArr[i], y = localArr[i + 1], z = localArr[i + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
    const dx = (maxX - minX) / 2, dy = (maxY - minY) / 2, dz = (maxZ - minZ) / 2;
    const radius = Math.sqrt(dx * dx + dy * dy + dz * dz);
    this.boundingSpheres.set(id, {
      center: new THREE.Vector3(cx, cy, cz),
      radius,
    });
  }

  public markDirty(fragmentId: string): void {
    this.dirtyFragments.add(fragmentId);
  }

  public markAllDirty(): void {
    for (const id of this.allFragmentIds) {
      this.dirtyFragments.add(id);
    }
  }

  public setLOD(fragmentId: string, level: LODLevel): void {
    this.currentLOD.set(fragmentId, level);
  }

  public flushDirtyTransforms(objects: Map<string, THREE.Object3D>): void {
    if (this.dirtyFragments.size === 0) return;

    const tempVec = new THREE.Vector3();
    const tempMat = new THREE.Matrix4();

    for (const id of this.dirtyFragments) {
      const localArr = this.localEdgeCache.get(id);
      const worldArr = this.worldEdgeCache.get(id);
      const obj = objects.get(id);
      if (!localArr || !worldArr || !obj) continue;

      obj.updateMatrixWorld(true);
      tempMat.copy(obj.matrixWorld);

      const lod = this.currentLOD.get(id) ?? 'idle';
      const maxVerts = LOD_SAMPLE_COUNTS[lod];
      const totalVerts = localArr.length / 3;
      const step = Math.max(1, Math.floor(totalVerts / maxVerts));
      const vertCount = Math.min(maxVerts, totalVerts);

      for (let i = 0; i < vertCount; i++) {
        const srcIdx = i * step;
        if (srcIdx * 3 + 2 >= localArr.length) break;
        const lx = localArr[srcIdx * 3];
        const ly = localArr[srcIdx * 3 + 1];
        const lz = localArr[srcIdx * 3 + 2];
        tempVec.set(lx, ly, lz).applyMatrix4(tempMat);
        worldArr[i * 3] = tempVec.x;
        worldArr[i * 3 + 1] = tempVec.y;
        worldArr[i * 3 + 2] = tempVec.z;
      }

      worldArr.fill(0, vertCount * 3);

      this.fragmentPositions.set(id, obj.position.clone());

      const bs = this.boundingSpheres.get(id);
      if (bs) {
        tempVec.copy(bs.center).applyMatrix4(tempMat);
        this.updateSpatialGrid(id, tempVec, bs.radius);
      }
    }

    this.dirtyFragments.clear();
  }

  private getCellKey(x: number, y: number, z: number): string {
    const cx = Math.floor(x / CELL_SIZE);
    const cy = Math.floor(y / CELL_SIZE);
    const cz = Math.floor(z / CELL_SIZE);
    return `${cx},${cy},${cz}`;
  }

  private updateSpatialGrid(id: string, worldCenter: THREE.Vector3, radius: number): void {
    for (const [key, cell] of this.spatialGrid) {
      const idx = cell.fragmentIds.indexOf(id);
      if (idx !== -1) {
        cell.fragmentIds.splice(idx, 1);
        if (cell.fragmentIds.length === 0) {
          this.spatialGrid.delete(key);
        }
      }
    }

    const minCx = Math.floor((worldCenter.x - radius) / CELL_SIZE);
    const maxCx = Math.floor((worldCenter.x + radius) / CELL_SIZE);
    const minCy = Math.floor((worldCenter.y - radius) / CELL_SIZE);
    const maxCy = Math.floor((worldCenter.y + radius) / CELL_SIZE);
    const minCz = Math.floor((worldCenter.z - radius) / CELL_SIZE);
    const maxCz = Math.floor((worldCenter.z + radius) / CELL_SIZE);

    if (maxCx - minCx > 4 || maxCy - minCy > 4 || maxCz - minCz > 4) {
      const key = this.getCellKey(worldCenter.x, worldCenter.y, worldCenter.z);
      let cell = this.spatialGrid.get(key);
      if (!cell) {
        cell = { fragmentIds: [] };
        this.spatialGrid.set(key, cell);
      }
      if (!cell.fragmentIds.includes(id)) {
        cell.fragmentIds.push(id);
      }
      return;
    }

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = `${cx},${cy},${cz}`;
          let cell = this.spatialGrid.get(key);
          if (!cell) {
            cell = { fragmentIds: [] };
            this.spatialGrid.set(key, cell);
          }
          if (!cell.fragmentIds.includes(id)) {
            cell.fragmentIds.push(id);
          }
        }
      }
    }
  }

  public getNearbyFragmentIds(fragmentId: string, threshold: number): string[] {
    const pos = this.fragmentPositions.get(fragmentId);
    if (!pos) return [];

    const nearby = new Set<string>();
    const bs = this.boundingSpheres.get(fragmentId);
    const searchRadius = threshold + (bs?.radius ?? 5);

    const minCx = Math.floor((pos.x - searchRadius) / CELL_SIZE);
    const maxCx = Math.floor((pos.x + searchRadius) / CELL_SIZE);
    const minCz = Math.floor((pos.z - searchRadius) / CELL_SIZE);
    const maxCz = Math.floor((pos.z + searchRadius) / CELL_SIZE);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        for (let cy = -2; cy <= 2; cy++) {
          const key = `${cx},${cy},${cz}`;
          const cell = this.spatialGrid.get(key);
          if (cell) {
            for (const id of cell.fragmentIds) {
              if (id !== fragmentId) nearby.add(id);
            }
          }
        }
      }
    }

    const filtered: string[] = [];
    for (const targetId of nearby) {
      const targetPos = this.fragmentPositions.get(targetId);
      if (!targetPos) continue;
      const dist = pos.distanceTo(targetPos);
      const targetBs = this.boundingSpheres.get(targetId);
      const maxPossible = searchRadius + (targetBs?.radius ?? 5);
      if (dist < maxPossible) {
        filtered.push(targetId);
      }
    }

    return filtered;
  }

  public findClosestCandidate(
    sourceId: string,
    candidateIds: string[],
    threshold: number
  ): SnapCandidateInfo | null {
    const sourceArr = this.worldEdgeCache.get(sourceId);
    if (!sourceArr) return null;

    const sourceLOD = this.currentLOD.get(sourceId) ?? 'idle';
    const srcMaxVerts = LOD_SAMPLE_COUNTS[sourceLOD];
    const srcVertCount = Math.min(srcMaxVerts, sourceArr.length / 3);
    const srcStep = Math.max(1, Math.floor((sourceArr.length / 3) / srcVertCount));

    let best: SnapCandidateInfo | null = null;
    let bestDist = threshold * threshold;

    const srcX = 0, srcY = 0, srcZ = 0;

    for (const targetId of candidateIds) {
      const targetBs = this.boundingSpheres.get(targetId);
      const sourceBs = this.boundingSpheres.get(sourceId);
      if (targetBs && sourceBs) {
        const srcWorldCenter = new THREE.Vector3();
        const tgtWorldCenter = new THREE.Vector3();
        const srcObj = this.fragmentPositions.get(sourceId);
        const tgtObj = this.fragmentPositions.get(targetId);
        if (srcObj) srcWorldCenter.copy(sourceBs.center).add(srcObj);
        if (tgtObj) tgtWorldCenter.copy(targetBs.center).add(tgtObj);
        const centerDist = srcWorldCenter.distanceTo(tgtWorldCenter);
        const minPossible = centerDist - sourceBs.radius - targetBs.radius;
        if (minPossible > threshold) continue;
      }

      const targetArr = this.worldEdgeCache.get(targetId);
      if (!targetArr) continue;

      const targetLOD = this.currentLOD.get(targetId) ?? 'idle';
      const tgtMaxVerts = LOD_SAMPLE_COUNTS[targetLOD];
      const tgtVertCount = Math.min(tgtMaxVerts, targetArr.length / 3);
      const tgtStep = Math.max(1, Math.floor((targetArr.length / 3) / tgtVertCount));

      let localMinD = bestDist;
      let localSrcIdx = 0;
      let localTgtIdx = 0;

      outer:
      for (let si = 0; si < srcVertCount; si++) {
        const sIdx = si * srcStep * 3;
        if (sIdx + 2 >= sourceArr.length) break;
        const sx = sourceArr[sIdx], sy = sourceArr[sIdx + 1], sz = sourceArr[sIdx + 2];

        for (let ti = 0; ti < tgtVertCount; ti++) {
          const tIdx = ti * tgtStep * 3;
          if (tIdx + 2 >= targetArr.length) break;
          const dx = sx - targetArr[tIdx];
          const dy = sy - targetArr[tIdx + 1];
          const dz = sz - targetArr[tIdx + 2];
          const d = dx * dx + dy * dy + dz * dz;
          if (d < localMinD) {
            localMinD = d;
            localSrcIdx = si * srcStep;
            localTgtIdx = ti * tgtStep;
            if (d < 0.01) break outer;
          }
        }
      }

      if (localMinD < bestDist) {
        const realDist = Math.sqrt(localMinD);
        if (realDist < threshold) {
          bestDist = localMinD;
          const sBase = localSrcIdx * 3;
          const tBase = localTgtIdx * 3;
          best = {
            targetId,
            minDistance: realDist,
            closestSourcePoint: new THREE.Vector3(sourceArr[sBase], sourceArr[sBase + 1], sourceArr[sBase + 2]),
            closestTargetPoint: new THREE.Vector3(targetArr[tBase], targetArr[tBase + 1], targetArr[tBase + 2]),
            matchedEdgeIndex: 0,
          };
        }
      }
    }
    return best;
  }

  public computeSnapTransform(
    sourceMesh: THREE.Object3D,
    targetMesh: THREE.Object3D,
    info: SnapCandidateInfo,
    sourceId: string
  ): SnapTransform {
    const sourceArr = this.worldEdgeCache.get(sourceId);
    const targetArr = this.worldEdgeCache.get(info.targetId);
    if (!sourceArr || !targetArr) {
      return {
        translation: info.closestTargetPoint.clone().sub(info.closestSourcePoint),
        rotation: targetMesh.quaternion.clone().multiply(sourceMesh.quaternion.clone().invert()),
      };
    }

    const srcCenter = this.averageOfClosestFromArray(sourceArr, info.closestSourcePoint, 5);
    const tgtCenter = this.averageOfClosestFromArray(targetArr, info.closestTargetPoint, 5);

    const srcNormal = this.estimateNormalFromArray(sourceArr, info.closestSourcePoint);
    const tgtNormal = this.estimateNormalFromArray(targetArr, info.closestTargetPoint);

    const translation = tgtCenter.clone().sub(srcCenter);

    const qAlign = new THREE.Quaternion().setFromUnitVectors(srcNormal, tgtNormal.negate());

    let extraRot = new THREE.Quaternion();
    try {
      const srcTangent = this.estimateTangentFromArray(sourceArr, info.closestSourcePoint);
      const tgtTangent = this.estimateTangentFromArray(targetArr, info.closestTargetPoint).negate();
      const rotatedSrcTangent = srcTangent.clone().applyQuaternion(qAlign);
      extraRot.setFromUnitVectors(rotatedSrcTangent.normalize(), tgtTangent.normalize());
    } catch {
      // ignore
    }

    const finalRot = extraRot.multiply(qAlign);
    return { translation, rotation: finalRot };
  }

  private averageOfClosestFromArray(arr: Float32Array, pivot: THREE.Vector3, k: number): THREE.Vector3 {
    const vertCount = arr.length / 3;
    const dists: { idx: number; d: number }[] = [];
    for (let i = 0; i < vertCount; i++) {
      if (arr[i * 3] === 0 && arr[i * 3 + 1] === 0 && arr[i * 3 + 2] === 0) break;
      const dx = arr[i * 3] - pivot.x;
      const dy = arr[i * 3 + 1] - pivot.y;
      const dz = arr[i * 3 + 2] - pivot.z;
      dists.push({ idx: i, d: dx * dx + dy * dy + dz * dz });
    }
    dists.sort((a, b) => a.d - b.d);
    const avg = new THREE.Vector3();
    const count = Math.min(k, dists.length);
    for (let i = 0; i < count; i++) {
      const base = dists[i].idx * 3;
      avg.x += arr[base]; avg.y += arr[base + 1]; avg.z += arr[base + 2];
    }
    return avg.divideScalar(count);
  }

  private estimateNormalFromArray(arr: Float32Array, pivot: THREE.Vector3): THREE.Vector3 {
    const vertCount = arr.length / 3;
    const dists: { idx: number; d: number }[] = [];
    for (let i = 0; i < vertCount; i++) {
      if (arr[i * 3] === 0 && arr[i * 3 + 1] === 0 && arr[i * 3 + 2] === 0) break;
      const dx = arr[i * 3] - pivot.x;
      const dy = arr[i * 3 + 1] - pivot.y;
      const dz = arr[i * 3 + 2] - pivot.z;
      dists.push({ idx: i, d: dx * dx + dy * dy + dz * dz });
    }
    dists.sort((a, b) => a.d - b.d);
    const pts: THREE.Vector3[] = [];
    const count = Math.min(15, dists.length);
    for (let i = 0; i < count; i++) {
      const base = dists[i].idx * 3;
      pts.push(new THREE.Vector3(arr[base], arr[base + 1], arr[base + 2]));
    }
    if (pts.length < 3) return new THREE.Vector3(0, 1, 0);
    const centroid = new THREE.Vector3();
    for (const p of pts) centroid.add(p);
    centroid.divideScalar(pts.length);
    const p = pts[0].clone().sub(centroid);
    const q = pts[pts.length - 1].clone().sub(centroid);
    const normal = new THREE.Vector3().crossVectors(p, q);
    if (normal.lengthSq() < 1e-10) return new THREE.Vector3(0, 1, 0);
    return normal.normalize();
  }

  private estimateTangentFromArray(arr: Float32Array, pivot: THREE.Vector3): THREE.Vector3 {
    const vertCount = arr.length / 3;
    const dists: { idx: number; d: number }[] = [];
    for (let i = 0; i < vertCount; i++) {
      if (arr[i * 3] === 0 && arr[i * 3 + 1] === 0 && arr[i * 3 + 2] === 0) break;
      const dx = arr[i * 3] - pivot.x;
      const dy = arr[i * 3 + 1] - pivot.y;
      const dz = arr[i * 3 + 2] - pivot.z;
      dists.push({ idx: i, d: dx * dx + dy * dy + dz * dz });
    }
    dists.sort((a, b) => a.d - b.d);
    const count = Math.min(20, dists.length);
    if (count < 2) return new THREE.Vector3(1, 0, 0);
    const firstBase = dists[0].idx * 3;
    const lastBase = dists[count - 1].idx * 3;
    return new THREE.Vector3(
      arr[lastBase] - arr[firstBase],
      arr[lastBase + 1] - arr[firstBase + 1],
      arr[lastBase + 2] - arr[firstBase + 2]
    ).normalize();
  }

  public clearCache(): void {
    this.localEdgeCache.clear();
    this.worldEdgeCache.clear();
    this.boundingSpheres.clear();
    this.spatialGrid.clear();
    this.fragmentPositions.clear();
    this.currentLOD.clear();
    this.dirtyFragments.clear();
    this.allFragmentIds = [];
  }

  public getWorldEdgeData(id: string): Float32Array | undefined {
    return this.worldEdgeCache.get(id);
  }
}
