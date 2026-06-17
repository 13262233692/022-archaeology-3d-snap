import * as THREE from 'three';

const POT_HEIGHT = 7;
const POT_RADIUS_TOP = 2.8;
const POT_RADIUS_SHOULDER = 3.2;
const POT_RADIUS_BODY = 2.6;
const POT_RADIUS_BASE = 1.8;

function potRadiusAtY(t: number): number {
  if (t < 0.15) {
    const k = t / 0.15;
    return POT_RADIUS_BASE + (POT_RADIUS_BODY - POT_RADIUS_BASE) * (1 - Math.cos(k * Math.PI / 2));
  } else if (t < 0.75) {
    const k = (t - 0.15) / 0.6;
    const bulge = Math.sin(k * Math.PI);
    return POT_RADIUS_BODY + (POT_RADIUS_SHOULDER - POT_RADIUS_BODY) * bulge;
  } else {
    const k = (t - 0.75) / 0.25;
    return POT_RADIUS_SHOULDER + (POT_RADIUS_TOP - POT_RADIUS_SHOULDER) * k;
  }
}

interface BuildFragmentOpts {
  id: number;
  color: string;
  seed: number;
}

function seededNoise(seed: number, x: number, y: number, z: number): number {
  const n = Math.sin(seed * 12.9898 + x * 78.233 + y * 45.164 + z * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

export function buildPotFragment(opts: BuildFragmentOpts): THREE.BufferGeometry {
  const { id, seed } = opts;
  const segH = 64;
  const segV = 48;
  const thickness = 0.08;

  const yRanges = [
    [0.82, 1.0],
    [0.82, 1.0],
    [0.25, 0.75],
    [0.25, 0.75],
    [0.0, 0.22],
    [0.25, 0.75],
    [0.7, 0.9],
    [0.0, 0.18],
  ];
  const thetaRanges = [
    [0.05, 0.55],
    [0.55, 1.05],
    [0.1, 0.6],
    [0.6, 1.0],
    [0.2, 0.8],
    [0.0, 0.18],
    [0.15, 0.7],
    [0.3, 0.7],
  ];

  const yRange = yRanges[id % yRanges.length];
  const thetaRange = thetaRanges[id % thetaRanges.length];

  const ySteps = Math.max(8, Math.floor(segV * (yRange[1] - yRange[0])));
  const thSteps = Math.max(8, Math.floor(segH * (thetaRange[1] - thetaRange[0])));

  const outerVerts: number[] = [];
  const innerVerts: number[] = [];

  for (let j = 0; j <= ySteps; j++) {
    const tY = yRange[0] + (j / ySteps) * (yRange[1] - yRange[0]);
    const y = (tY - 0.5) * POT_HEIGHT;
    const r = potRadiusAtY(tY);
    for (let i = 0; i <= thSteps; i++) {
      const tTh = thetaRange[0] + (i / thSteps) * (thetaRange[1] - thetaRange[0]);
      const theta = tTh * Math.PI * 2;
      const jitter = (seededNoise(seed, i * 0.1, j * 0.1, id) - 0.5) * 0.04;
      const jr = r + jitter;
      outerVerts.push(Math.cos(theta) * jr, y, Math.sin(theta) * jr);
      innerVerts.push(Math.cos(theta) * (jr - thickness), y, Math.sin(theta) * (jr - thickness));
    }
  }

  const Nth = thSteps + 1;
  const positions: number[] = [];
  const indices: number[] = [];
  const addQuad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };

  const outerStart = 0;
  for (const v of outerVerts) positions.push(v);
  const innerStart = positions.length / 3;
  for (let k = 0; k < innerVerts.length; k += 3) {
    positions.push(innerVerts[k], innerVerts[k + 1], innerVerts[k + 2]);
  }
  const edgeStart = positions.length / 3;

  for (let j = 0; j < ySteps; j++) {
    for (let i = 0; i < thSteps; i++) {
      const a = outerStart + j * Nth + i;
      const b = a + 1;
      const c = a + Nth + 1;
      const d = a + Nth;
      addQuad(a, d, c, b);
    }
  }
  for (let j = 0; j < ySteps; j++) {
    for (let i = 0; i < thSteps; i++) {
      const a = innerStart + j * Nth + i;
      const b = a + 1;
      const c = a + Nth + 1;
      const d = a + Nth;
      addQuad(a, b, c, d);
    }
  }

  const topEdge: number[] = [];
  const bottomEdge: number[] = [];
  const leftEdge: number[] = [];
  const rightEdge: number[] = [];
  for (let i = 0; i <= thSteps; i++) {
    topEdge.push(outerStart + ySteps * Nth + i);
    bottomEdge.push(outerStart + i);
  }
  for (let j = 0; j <= ySteps; j++) {
    leftEdge.push(outerStart + j * Nth);
    rightEdge.push(outerStart + j * Nth + thSteps);
  }
  const topInner: number[] = [];
  const bottomInner: number[] = [];
  const leftInner: number[] = [];
  const rightInner: number[] = [];
  for (let i = 0; i <= thSteps; i++) {
    topInner.push(innerStart + ySteps * Nth + i);
    bottomInner.push(innerStart + i);
  }
  for (let j = 0; j <= ySteps; j++) {
    leftInner.push(innerStart + j * Nth);
    rightInner.push(innerStart + j * Nth + thSteps);
  }

  const addEdgeStrip = (outerArr: number[], innerArr: number[]) => {
    const edgeStartIdx = positions.length / 3;
    for (let k = 0; k < outerArr.length; k++) {
      const oi = outerArr[k];
      const ii = innerArr[k];
      positions.push(positions[oi * 3], positions[oi * 3 + 1], positions[oi * 3 + 2]);
      positions.push(positions[ii * 3], positions[ii * 3 + 1], positions[ii * 3 + 2]);
    }
    for (let k = 0; k < outerArr.length - 1; k++) {
      const a = edgeStartIdx + k * 2;
      const b = a + 1;
      const c = a + 3;
      const d = a + 2;
      addQuad(a, b, c, d);
    }
  };

  addEdgeStrip(topEdge, topInner);
  addEdgeStrip(bottomEdge.reverse(), bottomInner.reverse());
  addEdgeStrip(leftEdge.reverse(), leftInner.reverse());
  addEdgeStrip(rightEdge, rightInner);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const colors: number[] = [];
  const baseColor = new THREE.Color(opts.color);
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const tempN = new THREE.Vector3();
  for (let k = 0; k < posAttr.count; k++) {
    tempN.set(normAttr.getX(k), normAttr.getY(k), normAttr.getZ(k));
    const upness = Math.max(0, tempN.y);
    const shade = 0.78 + upness * 0.25 + seededNoise(seed + 3, posAttr.getX(k), posAttr.getY(k), posAttr.getZ(k)) * 0.18;
    const c = baseColor.clone().multiplyScalar(Math.min(1.1, shade));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  return geometry;
}

export function buildBreakEdgeIndices(geometry: THREE.BufferGeometry): number[] {
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const norm = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.set(norm.getX(i), norm.getY(i), norm.getZ(i));
    const upDot = Math.abs(n.dot(up));
    const radial = Math.sqrt(pos.getX(i) ** 2 + pos.getZ(i) ** 2);
    const y = pos.getY(i);
    const nearEdge =
      y > POT_HEIGHT * 0.32 ||
      y < -POT_HEIGHT * 0.32 ||
      radial > POT_RADIUS_SHOULDER - 0.2 ||
      radial < POT_RADIUS_BASE + 0.25;
    if (nearEdge || upDot < 0.42) {
      indices.push(i);
    }
  }
  return Array.from(new Set(indices)).sort((a, b) => a - b);
}
