export interface FragmentMeta {
  id: string;
  name: string;
  originalName: string;
  format: 'OBJ' | 'GLTF';
  fileUrl: string;
  fileSize: number;
  vertexCount: number;
  triangleCount: number;
  breakEdgeIndices: number[];
  description?: string;
  scannedDate?: string;
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
}

export interface FragmentSnapParams {
  distanceThreshold: number;
  angleTolerance: number;
  sensitivity: number;
  snapEnabled: boolean;
  showEdges: boolean;
}

export interface SnapResult {
  sourceId: string;
  targetId: string;
  translation: [number, number, number];
  rotation: [number, number, number, number];
  minDistance: number;
  timestamp: number;
}
