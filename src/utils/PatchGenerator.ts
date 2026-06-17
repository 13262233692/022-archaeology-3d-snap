import * as THREE from 'three';

export interface BoundaryRing {
  vertices: THREE.Vector3[];
  normals: THREE.Vector3[];
  curvatures: number[];
  center: THREE.Vector3;
  normal: THREE.Vector3;
  radius: number;
}

export interface PatchControlPoint {
  position: THREE.Vector3;
  offset: THREE.Vector3;
  worldPosition: THREE.Vector3;
}

export interface PatchData {
  geometry: THREE.BufferGeometry;
  controlPoints: PatchControlPoint[];
  boundaryRing: BoundaryRing;
  bulge: number;
  subdivisions: number;
}

export class HoleDetector {
  public static detectBoundaryRings(geometry: THREE.BufferGeometry, fragmentGroup: THREE.Group): BoundaryRing[] {
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normalAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const indexAttr = geometry.getIndex();

    if (!indexAttr) return [];

    const edgeCount = new Map<string, number[]>();
    const edgeVertices = new Map<string, [number, number]>();

    for (let i = 0; i < indexAttr.count; i += 3) {
      const a = indexAttr.getX(i);
      const b = indexAttr.getX(i + 1);
      const c = indexAttr.getX(i + 2);

      const edges: [number, number][] = [[a, b], [b, c], [c, a]];
      for (const [v0, v1] of edges) {
        const key = `${Math.min(v0, v1)}-${Math.max(v0, v1)}`;
        if (!edgeCount.has(key)) {
          edgeCount.set(key, []);
          edgeVertices.set(key, [v0, v1]);
        }
        edgeCount.get(key)!.push(i / 3);
      }
    }

    const boundaryEdges: [number, number][] = [];
    for (const [key, faces] of edgeCount) {
      if (faces.length === 1) {
        const verts = edgeVertices.get(key)!;
        boundaryEdges.push(verts);
      }
    }

    if (boundaryEdges.length === 0) return [];

    const adjacency = new Map<number, number[]>();
    for (const [v0, v1] of boundaryEdges) {
      if (!adjacency.has(v0)) adjacency.set(v0, []);
      if (!adjacency.has(v1)) adjacency.set(v1, []);
      adjacency.get(v0)!.push(v1);
      adjacency.get(v1)!.push(v0);
    }

    const visited = new Set<number>();
    const rings: number[][] = [];

    for (const [startV] of adjacency) {
      if (visited.has(startV)) continue;

      const ring: number[] = [];
      let current = startV;
      let prev = -1;

      while (!visited.has(current) || ring.length === 0) {
        visited.add(current);
        ring.push(current);

        const neighbors = adjacency.get(current) ?? [];
        const next = neighbors.find((n) => n !== prev && !visited.has(n));
        if (next === undefined) {
          if (neighbors.includes(startV) && ring.length > 2) {
            break;
          }
          break;
        }

        prev = current;
        current = next;

        if (ring.length > 500) break;
      }

      if (ring.length >= 3) {
        rings.push(ring);
      }
    }

    const matrix = fragmentGroup.matrixWorld;

    return rings.map((ring) => {
      const vertices: THREE.Vector3[] = [];
      const normals: THREE.Vector3[] = [];
      const curvatures: number[] = [];

      const step = Math.max(1, Math.floor(ring.length / 60));
      const sampledRing: number[] = [];
      for (let i = 0; i < ring.length; i += step) {
        sampledRing.push(ring[i]);
      }

      for (const idx of sampledRing) {
        const v = new THREE.Vector3(
          posAttr.getX(idx),
          posAttr.getY(idx),
          posAttr.getZ(idx)
        ).applyMatrix4(matrix);
        vertices.push(v);

        if (normalAttr) {
          const n = new THREE.Vector3(
            normalAttr.getX(idx),
            normalAttr.getY(idx),
            normalAttr.getZ(idx)
          ).transformDirection(matrix).normalize();
          normals.push(n);
        } else {
          normals.push(new THREE.Vector3(0, 1, 0));
        }
      }

      for (let i = 0; i < sampledRing.length; i++) {
        const prev = (i - 1 + sampledRing.length) % sampledRing.length;
        const next = (i + 1) % sampledRing.length;

        const v1 = vertices[prev].clone().sub(vertices[i]).normalize();
        const v2 = vertices[next].clone().sub(vertices[i]).normalize();
        const dot = THREE.MathUtils.clamp(v1.dot(v2), -1, 1);
        curvatures.push(Math.PI - Math.acos(dot));
      }

      const center = new THREE.Vector3();
      for (const v of vertices) center.add(v);
      center.divideScalar(vertices.length);

      let radius = 0;
      for (const v of vertices) {
        radius = Math.max(radius, v.distanceTo(center));
      }

      const normal = new THREE.Vector3();
      for (const n of normals) normal.add(n);
      normal.normalize();

      return { vertices, normals, curvatures, center, normal, radius };
    });
  }
}

export class BoundaryAnalyzer {
  public static computeAverageCurvature(ring: BoundaryRing): number {
    if (ring.curvatures.length === 0) return 0;
    return ring.curvatures.reduce((s, c) => s + c, 0) / ring.curvatures.length;
  }

  public static computeBoundarySpline(ring: BoundaryRing, closed: boolean = true): THREE.CatmullRomCurve3 {
    return new THREE.CatmullRomCurve3(ring.vertices, closed, 'catmullrom', 0.5);
  }

  public static computeTangentAt(ring: BoundaryRing, index: number): THREE.Vector3 {
    const n = ring.vertices.length;
    const prev = (index - 1 + n) % n;
    const next = (index + 1) % n;
    return ring.vertices[next].clone().sub(ring.vertices[prev]).normalize();
  }
}

export class PatchGenerator {
  public static generatePatch(
    ring: BoundaryRing,
    bulge: number = 1.0,
    subdivisions: number = 12,
    controlPointOffsets?: THREE.Vector3[]
  ): PatchData {
    const n = ring.vertices.length;
    const curve = BoundaryAnalyzer.computeBoundarySpline(ring, true);

    const controlPoints: PatchControlPoint[] = [];
    const innerRingPoints: THREE.Vector3[] = [];

    for (let i = 0; i < n; i++) {
      const t = i / n;
      const boundaryPt = curve.getPointAt(t);
      const normal = ring.normals[i];
      const curvature = ring.curvatures[i];

      const tangent = BoundaryAnalyzer.computeTangentAt(ring, i);
      const inwardDir = new THREE.Vector3().crossVectors(tangent, normal).normalize();

      const innerScale = 0.4 + curvature * 0.1;
      const innerPt = boundaryPt.clone().add(
        ring.center.clone().sub(boundaryPt).normalize().multiplyScalar(ring.radius * innerScale)
      );
      innerRingPoints.push(innerPt);

      const bulgeDir = normal.clone();
      const bulgeAmount = bulge * ring.radius * 0.35 * (1 + curvature * 0.5);

      const cpOffset = new THREE.Vector3(0, 0, 0);
      if (controlPointOffsets && i < controlPointOffsets.length) {
        cpOffset.copy(controlPointOffsets[i]);
      }

      const cpPosition = innerPt.clone().add(bulgeDir.multiplyScalar(bulgeAmount)).add(cpOffset);

      controlPoints.push({
        position: cpPosition.clone(),
        offset: cpOffset.clone(),
        worldPosition: cpPosition.clone(),
      });
    }

    const centerCP = new THREE.Vector3();
    for (const cp of controlPoints) {
      centerCP.add(cp.worldPosition);
    }
    centerCP.divideScalar(controlPoints.length);

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const ringPoints = ring.vertices;
    const midRingPoints: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      midRingPoints.push(curve.getPointAt(t));
    }

    const innerSub = Math.max(3, Math.floor(subdivisions * 0.6));
    const layers: THREE.Vector3[][] = [midRingPoints];

    for (let layer = 1; layer <= innerSub; layer++) {
      const layerT = layer / innerSub;
      const layerPoints: THREE.Vector3[] = [];

      for (let i = 0; i < n; i++) {
        const t = i / n;
        const boundaryPt = curve.getPointAt(t);
        const cp = controlPoints[i].worldPosition;

        const towardCenter = centerCP.clone().sub(boundaryPt);
        const lateralDist = towardCenter.length() * layerT;
        towardCenter.normalize();

        const lateralPoint = boundaryPt.clone().add(towardCenter.multiplyScalar(lateralDist));

        const heightT = Math.sin(layerT * Math.PI * 0.5);
        const cpInfluence = cp.clone().sub(boundaryPt).multiplyScalar(heightT * bulge * 0.4);

        layerPoints.push(lateralPoint.add(cpInfluence));
      }

      layers.push(layerPoints);
    }

    const centerLayer: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) {
      centerLayer.push(centerCP.clone());
    }
    layers.push(centerLayer);

    let vertexOffset = 0;
    for (const layer of layers) {
      for (let i = 0; i < n; i++) {
        positions.push(layer[i].x, layer[i].y, layer[i].z);

        const prev = (i - 1 + n) % n;
        const next = (i + 1) % n;
        const du = layer[next].clone().sub(layer[i]);
        const dv = layer[prev].clone().sub(layer[i]);
        const normal = new THREE.Vector3().crossVectors(du, dv).normalize();
        if (normal.lengthSq() < 1e-10) normal.set(0, 1, 0);
        normals.push(normal.x, normal.y, normal.z);

        const u = i / n;
        const v = vertexOffset / (n * layers.length);
        uvs.push(u, v);
      }
      vertexOffset += n;
    }

    for (let layer = 0; layer < layers.length - 1; layer++) {
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n;
        const a = layer * n + i;
        const b = layer * n + next;
        const c = (layer + 1) * n + next;
        const d = (layer + 1) * n + i;

        indices.push(a, d, c);
        indices.push(a, c, b);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);

    return {
      geometry,
      controlPoints,
      boundaryRing: ring,
      bulge,
      subdivisions,
    };
  }

  public static regenerateWithControlPoints(patch: PatchData, newOffsets: THREE.Vector3[]): PatchData {
    return PatchGenerator.generatePatch(
      patch.boundaryRing,
      patch.bulge,
      patch.subdivisions,
      newOffsets
    );
  }
}
