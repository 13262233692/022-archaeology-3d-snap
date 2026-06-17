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

export class MagneticSnapEngine {
  private edgeVertexCache: Map<string, THREE.Vector3[]> = new Map();
  private worldEdgeCache: Map<string, THREE.Vector3[]> = new Map();

  public registerFragmentEdges(fragmentId: string, geometry: THREE.BufferGeometry, edgeIndices: number[]): void {
    const positionAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const vertices: THREE.Vector3[] = [];
    const step = Math.max(1, Math.floor(edgeIndices.length / 80));
    for (let i = 0; i < edgeIndices.length; i += step) {
      const idx = edgeIndices[i];
      if (idx >= 0 && idx < positionAttr.count) {
        vertices.push(
          new THREE.Vector3(
            positionAttr.getX(idx),
            positionAttr.getY(idx),
            positionAttr.getZ(idx)
          )
        );
      }
    }
    this.edgeVertexCache.set(fragmentId, vertices);
    this.worldEdgeCache.set(fragmentId, []);
  }

  public updateWorldEdges(fragmentId: string, object: THREE.Object3D): void {
    const local = this.edgeVertexCache.get(fragmentId);
    if (!local) return;
    const world: THREE.Vector3[] = [];
    const matrix = object.matrixWorld;
    for (const v of local) {
      world.push(v.clone().applyMatrix4(matrix));
    }
    this.worldEdgeCache.set(fragmentId, world);
  }

  public findClosestCandidate(
    sourceId: string,
    allFragmentIds: string[],
    threshold: number
  ): SnapCandidateInfo | null {
    const sourceEdges = this.worldEdgeCache.get(sourceId);
    if (!sourceEdges || sourceEdges.length === 0) return null;

    let best: SnapCandidateInfo | null = null;
    let bestDist = Infinity;

    for (const targetId of allFragmentIds) {
      if (targetId === sourceId) continue;
      const targetEdges = this.worldEdgeCache.get(targetId);
      if (!targetEdges || targetEdges.length === 0) continue;

      let closestSrc = sourceEdges[0];
      let closestTgt = targetEdges[0];
      let minD = Infinity;

      for (let i = 0; i < sourceEdges.length; i++) {
        const sv = sourceEdges[i];
        for (let j = 0; j < targetEdges.length; j++) {
          const d = sv.distanceToSquared(targetEdges[j]);
          if (d < minD) {
            minD = d;
            closestSrc = sv;
            closestTgt = targetEdges[j];
          }
        }
      }

      const realDist = Math.sqrt(minD);
      if (realDist < threshold && realDist < bestDist) {
        bestDist = realDist;
        best = {
          targetId,
          minDistance: realDist,
          closestSourcePoint: closestSrc.clone(),
          closestTargetPoint: closestTgt.clone(),
          matchedEdgeIndex: 0,
        };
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
    const sourceEdges = this.worldEdgeCache.get(sourceId);
    const targetEdges = this.worldEdgeCache.get(info.targetId);
    if (!sourceEdges || !targetEdges) {
      return {
        translation: info.closestTargetPoint.clone().sub(info.closestSourcePoint),
        rotation: targetMesh.quaternion.clone().multiply(sourceMesh.quaternion.clone().invert()),
      };
    }

    const srcCenter = this.averageOfClosest(sourceEdges, info.closestSourcePoint, 5);
    const tgtCenter = this.averageOfClosest(targetEdges, info.closestTargetPoint, 5);

    const srcNormal = this.estimateEdgeNormal(sourceEdges, info.closestSourcePoint);
    const tgtNormal = this.estimateEdgeNormal(targetEdges, info.closestTargetPoint);

    const translation = tgtCenter.clone().sub(srcCenter);

    const qAlign = new THREE.Quaternion().setFromUnitVectors(srcNormal, tgtNormal.negate());

    let extraRot = new THREE.Quaternion();
    try {
      const srcTangent = this.estimateEdgeTangent(sourceEdges, info.closestSourcePoint);
      const tgtTangent = this.estimateEdgeTangent(targetEdges, info.closestTargetPoint).negate();
      const rotatedSrcTangent = srcTangent.clone().applyQuaternion(qAlign);
      extraRot.setFromUnitVectors(rotatedSrcTangent.normalize(), tgtTangent.normalize());
    } catch {
      // ignore
    }

    const finalRot = extraRot.multiply(qAlign);

    return { translation, rotation: finalRot };
  }

  private averageOfClosest(points: THREE.Vector3[], pivot: THREE.Vector3, k: number): THREE.Vector3 {
    const sorted = points
      .map((p) => ({ p, d: p.distanceToSquared(pivot) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.min(k, points.length));
    const avg = new THREE.Vector3();
    for (const item of sorted) avg.add(item.p);
    return avg.divideScalar(sorted.length);
  }

  private estimateEdgeNormal(points: THREE.Vector3[], pivot: THREE.Vector3): THREE.Vector3 {
    const sorted = points
      .map((p) => ({ p, d: p.distanceToSquared(pivot) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.min(15, points.length))
      .map((o) => o.p);
    if (sorted.length < 3) return new THREE.Vector3(0, 1, 0);
    const centroid = new THREE.Vector3();
    for (const p of sorted) centroid.add(p);
    centroid.divideScalar(sorted.length);
    const p = sorted[0].clone().sub(centroid);
    const q = sorted[sorted.length - 1].clone().sub(centroid);
    const normal = new THREE.Vector3().crossVectors(p, q);
    if (normal.lengthSq() < 1e-10) return new THREE.Vector3(0, 1, 0);
    return normal.normalize();
  }

  private estimateEdgeTangent(points: THREE.Vector3[], pivot: THREE.Vector3): THREE.Vector3 {
    const sorted = points
      .map((p) => ({ p, d: p.distanceToSquared(pivot) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.min(20, points.length))
      .map((o) => o.p);
    if (sorted.length < 2) return new THREE.Vector3(1, 0, 0);
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    return last.clone().sub(first).normalize();
  }

  public clearCache(): void {
    this.edgeVertexCache.clear();
    this.worldEdgeCache.clear();
  }
}
