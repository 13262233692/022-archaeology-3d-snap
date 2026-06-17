import { create } from 'zustand';
import * as THREE from 'three';
import type { FragmentMeta, FragmentSnapParams, SnapResult } from '../../shared/types';
import type { PatchData } from '@/utils/PatchGenerator';

export interface FragmentState {
  meta: FragmentMeta;
  mesh: THREE.Group | null;
  isLoaded: boolean;
  isVisible: boolean;
  isSelected: boolean;
  isSnapped: boolean;
  snappedWithId: string | null;
  loadProgress: number;
  error?: string;
}

export interface PatchState {
  id: string;
  data: PatchData;
  sourceFragmentId: string;
  bulge: number;
  subdivisions: number;
  editMode: boolean;
  visible: boolean;
}

interface WorkspaceState {
  fragments: Map<string, FragmentState>;
  selectedFragmentId: string | null;
  snapParams: FragmentSnapParams;
  snapHistory: SnapResult[];
  loadingAll: boolean;
  loadingProgress: number;
  totalTriangles: number;
  totalVertices: number;
  fps: number;
  currentSnapInfo: { sourceId: string; targetId: string; minDistance: number } | null;
  hoveredFragmentId: string | null;
  patches: Map<string, PatchState>;
  patchEditMode: boolean;
  patchBulge: number;
  patchSubdivisions: number;
}

interface WorkspaceActions {
  initializeFragments: (metas: FragmentMeta[]) => void;
  setMeshLoaded: (id: string, mesh: THREE.Group) => void;
  setMeshLoadProgress: (id: string, progress: number) => void;
  setMeshLoadError: (id: string, error: string) => void;
  selectFragment: (id: string | null) => void;
  toggleVisibility: (id: string) => void;
  toggleSnapped: (id: string, snappedWith: string | null) => void;
  setSnapParams: (params: Partial<FragmentSnapParams>) => void;
  addSnapResult: (result: SnapResult) => void;
  setLoadingAll: (loading: boolean) => void;
  setLoadingProgress: (progress: number) => void;
  setFps: (fps: number) => void;
  setCurrentSnapInfo: (info: WorkspaceState['currentSnapInfo']) => void;
  setHoveredFragmentId: (id: string | null) => void;
  resetAllPositions: () => void;
  getAllFragmentIds: () => string[];
  addPatch: (id: string, patch: PatchState) => void;
  removePatch: (id: string) => void;
  updatePatchControlPoint: (patchId: string, cpIndex: number, position: [number, number, number]) => void;
  setPatchEditMode: (mode: boolean) => void;
  setPatchBulge: (bulge: number) => void;
  setPatchSubdivisions: (subs: number) => void;
  updatePatchData: (patchId: string, data: PatchData) => void;
  togglePatchVisibility: (patchId: string) => void;
  clearPatches: () => void;
}

export const useWorkspace = create<WorkspaceState & WorkspaceActions>((set, get) => ({
  fragments: new Map(),
  selectedFragmentId: null,
  snapParams: {
    distanceThreshold: 1.2,
    angleTolerance: 15,
    sensitivity: 0.8,
    snapEnabled: true,
    showEdges: true,
  },
  snapHistory: [],
  loadingAll: false,
  loadingProgress: 0,
  totalTriangles: 0,
  totalVertices: 0,
  fps: 0,
  currentSnapInfo: null,
  hoveredFragmentId: null,
  patches: new Map(),
  patchEditMode: false,
  patchBulge: 1.0,
  patchSubdivisions: 12,

  initializeFragments: (metas) => {
    const map = new Map<string, FragmentState>();
    let tris = 0;
    let verts = 0;
    for (const meta of metas) {
      map.set(meta.id, {
        meta,
        mesh: null,
        isLoaded: false,
        isVisible: true,
        isSelected: false,
        isSnapped: false,
        snappedWithId: null,
        loadProgress: 0,
      });
      tris += meta.triangleCount;
      verts += meta.vertexCount;
    }
    set({ fragments: map, totalTriangles: tris, totalVertices: verts });
  },

  setMeshLoaded: (id, mesh) => {
    set((state) => {
      const next = new Map(state.fragments);
      const frag = next.get(id);
      if (frag) {
        next.set(id, { ...frag, mesh, isLoaded: true, loadProgress: 1 });
      }
      return { fragments: next };
    });
  },

  setMeshLoadProgress: (id, progress) => {
    set((state) => {
      const next = new Map(state.fragments);
      const frag = next.get(id);
      if (frag) {
        next.set(id, { ...frag, loadProgress: progress });
      }
      return { fragments: next };
    });
  },

  setMeshLoadError: (id, error) => {
    set((state) => {
      const next = new Map(state.fragments);
      const frag = next.get(id);
      if (frag) {
        next.set(id, { ...frag, error });
      }
      return { fragments: next };
    });
  },

  selectFragment: (id) => {
    set((state) => {
      const next = new Map(state.fragments);
      next.forEach((frag, key) => {
        next.set(key, { ...frag, isSelected: key === id });
      });
      return { fragments: next, selectedFragmentId: id };
    });
  },

  toggleVisibility: (id) => {
    set((state) => {
      const next = new Map(state.fragments);
      const frag = next.get(id);
      if (frag) {
        next.set(id, { ...frag, isVisible: !frag.isVisible });
        if (frag.mesh) {
          frag.mesh.visible = !frag.isVisible;
        }
      }
      return { fragments: next };
    });
  },

  toggleSnapped: (id, snappedWith) => {
    set((state) => {
      const next = new Map(state.fragments);
      const frag = next.get(id);
      if (frag) {
        next.set(id, { ...frag, isSnapped: snappedWith !== null, snappedWithId: snappedWith });
      }
      if (snappedWith) {
        const target = next.get(snappedWith);
        if (target) {
          next.set(snappedWith, { ...target, isSnapped: true, snappedWithId: id });
        }
      }
      return { fragments: next };
    });
  },

  setSnapParams: (params) => {
    set((state) => ({ snapParams: { ...state.snapParams, ...params } }));
  },

  addSnapResult: (result) => {
    set((state) => ({ snapHistory: [...state.snapHistory, result] }));
  },

  setLoadingAll: (loading) => set({ loadingAll: loading }),
  setLoadingProgress: (progress) => set({ loadingProgress: progress }),
  setFps: (fps) => set({ fps }),
  setCurrentSnapInfo: (info) => set({ currentSnapInfo: info }),
  setHoveredFragmentId: (id) => set({ hoveredFragmentId: id }),

  resetAllPositions: () => {
    const { fragments } = get();
    fragments.forEach((frag) => {
      if (frag.mesh) {
        frag.mesh.position.set(...frag.meta.position);
        frag.mesh.rotation.set(...frag.meta.rotation);
        frag.mesh.quaternion.identity();
        frag.mesh.rotation.set(...frag.meta.rotation);
        frag.mesh.updateMatrixWorld(true);
      }
    });
    set((state) => {
      const next = new Map(state.fragments);
      next.forEach((f, key) => {
        next.set(key, { ...f, isSnapped: false, snappedWithId: null });
      });
      return { fragments: next, selectedFragmentId: null, snapHistory: [] };
    });
  },

  getAllFragmentIds: () => {
    return Array.from(get().fragments.keys());
  },

  addPatch: (id, patch) => {
    set((state) => {
      const next = new Map(state.patches);
      next.set(id, patch);
      return { patches: next };
    });
  },

  removePatch: (id) => {
    set((state) => {
      const next = new Map(state.patches);
      next.delete(id);
      return { patches: next };
    });
  },

  updatePatchControlPoint: (patchId, cpIndex, position) => {
    set((state) => {
      const next = new Map(state.patches);
      const patch = next.get(patchId);
      if (patch && cpIndex < patch.data.controlPoints.length) {
        const newCPs = [...patch.data.controlPoints];
        newCPs[cpIndex] = {
          ...newCPs[cpIndex],
          worldPosition: new THREE.Vector3(...position),
        };
        next.set(patchId, {
          ...patch,
          data: { ...patch.data, controlPoints: newCPs },
        });
      }
      return { patches: next };
    });
  },

  setPatchEditMode: (mode) => set({ patchEditMode: mode }),
  setPatchBulge: (bulge) => set({ patchBulge: bulge }),
  setPatchSubdivisions: (subs) => set({ patchSubdivisions: subs }),

  updatePatchData: (patchId, data) => {
    set((state) => {
      const next = new Map(state.patches);
      const patch = next.get(patchId);
      if (patch) {
        next.set(patchId, { ...patch, data });
      }
      return { patches: next };
    });
  },

  togglePatchVisibility: (patchId) => {
    set((state) => {
      const next = new Map(state.patches);
      const patch = next.get(patchId);
      if (patch) {
        next.set(patchId, { ...patch, visible: !patch.visible });
      }
      return { patches: next };
    });
  },

  clearPatches: () => set({ patches: new Map() }),
}));
