import { useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import TopToolbar from '@/components/TopToolbar';
import FragmentList from '@/components/FragmentList';
import ControlPanel from '@/components/ControlPanel';
import StatusBar from '@/components/StatusBar';
import ThreeScene from '@/components/ThreeScene';
import { useWorkspace } from '@/store/useWorkspace';
import { loadAllFragments } from '@/utils/ModelLoader';
import type { FragmentMeta, SnapResult } from '../../shared/types';
import { Loader2, Database } from 'lucide-react';

export default function Home() {
  const initializeFragments = useWorkspace((s) => s.initializeFragments);
  const setMeshLoaded = useWorkspace((s) => s.setMeshLoaded);
  const setMeshLoadProgress = useWorkspace((s) => s.setMeshLoadProgress);
  const setMeshLoadError = useWorkspace((s) => s.setMeshLoadError);
  const setLoadingAll = useWorkspace((s) => s.setLoadingAll);
  const setLoadingProgress = useWorkspace((s) => s.setLoadingProgress);
  const fragments = useWorkspace((s) => s.fragments);
  const loadingAll = useWorkspace((s) => s.loadingAll);
  const loadingProgress = useWorkspace((s) => s.loadingProgress);

  const [fetchingMeta, setFetchingMeta] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [initialLoaded, setInitialLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setFetchingMeta(true);
        const res = await fetch('/api/fragments');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = await res.json();
        if (!payload.success) throw new Error(payload.message ?? '获取失败');
        if (cancelled) return;
        initializeFragments(payload.data as FragmentMeta[]);
      } catch (e) {
        console.warn('[Workspace] 使用本地 fallback 数据:', e);
        if (cancelled) return;
        let fallback: FragmentMeta[] = [];
        try {
          const mod = await import('../../shared/fragments-meta.json');
          fallback = mod.default as FragmentMeta[];
        } catch {
          fallback = [
            { id: 'frag-001', name: '陶罐口沿碎片A', format: 'GLTF', originalName: 'a.gltf', fileUrl: '', fileSize: 1000, vertexCount: 48230, triangleCount: 95812, breakEdgeIndices: [], position: [-5, 0, 0], rotation: [0, 0.3, 0], color: '#8B4513', description: '', scannedDate: '' },
          ];
        }
        setFetchError(e instanceof Error ? e.message : '未知错误');
        if (Array.isArray(fallback)) initializeFragments(fallback);
      } finally {
        if (!cancelled) setFetchingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initializeFragments]);

  const handleLoadAll = useCallback(async () => {
    const metas: FragmentMeta[] = [];
    fragments.forEach((f) => {
      if (!f.isLoaded) metas.push(f.meta);
    });
    if (metas.length === 0) return;
    setLoadingAll(true);
    setLoadingProgress(0);
    try {
      await loadAllFragments(metas, {
        onProgress: (p) => setMeshLoadProgress(p.id, p.progress),
        onTotalProgress: (pct) => setLoadingProgress(pct),
        onComplete: (id, group) => {
          setMeshLoaded(id, group);
        },
        onError: (id, err) => setMeshLoadError(id, err.message),
      });
      setInitialLoaded(true);
    } finally {
      setLoadingAll(false);
      setLoadingProgress(100);
    }
  }, [fragments, setLoadingAll, setLoadingProgress, setMeshLoaded, setMeshLoadProgress, setMeshLoadError]);

  useEffect(() => {
    if (!fetchingMeta && !initialLoaded && fragments.size > 0) {
      const t = setTimeout(() => handleLoadAll(), 500);
      return () => clearTimeout(t);
    }
  }, [fetchingMeta, initialLoaded, fragments.size, handleLoadAll]);

  const handleMeshReady = useCallback(
    (_id: string, _mesh: THREE.Group, _geom: THREE.BufferGeometry, _edges: number[]) => {},
    []
  );

  const handleSnap = useCallback((_result: SnapResult, _contact: THREE.Vector3) => {}, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-archaeo-bgDark text-slate-100 overflow-hidden select-none"
      style={{
        fontFamily: '"JetBrains Mono", "Segoe UI", system-ui, -apple-system, sans-serif',
      }}
    >
      <TopToolbar onLoadAll={handleLoadAll} loading={loadingAll} />

      <div className="flex-1 flex overflow-hidden relative">
        <FragmentList />

        <main className="flex-1 relative overflow-hidden">
          <div className="absolute inset-0">
            <ThreeScene onMeshReady={handleMeshReady} onSnap={handleSnap} />
          </div>

          {fetchingMeta && (
            <CenterOverlay>
              <div className="flex flex-col items-center gap-4 p-6 rounded-xl bg-slate-900/80 backdrop-blur-xl border border-slate-700 shadow-2xl">
                <div className="w-14 h-14 rounded-xl bg-bronze-gradient flex items-center justify-center shadow-bronze-glow-lg animate-float">
                  <Database size={26} className="text-white" />
                </div>
                <div className="text-center">
                  <h3 className="font-cinzel text-lg tracking-[0.2em] bg-bronze-gradient bg-clip-text text-transparent">
                    连接考古数据库
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 mt-1.5 tracking-wide">
                    Connecting Archaeology Repository...
                  </p>
                </div>
                <Loader2 size={18} className="text-bronzeLight animate-spin" />
              </div>
            </CenterOverlay>
          )}

          {loadingAll && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
              <div className="px-5 py-3 rounded-xl bg-slate-900/90 backdrop-blur-xl border border-bronze/30 shadow-bronze-glow min-w-[320px]">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Loader2 size={14} className="text-bronzeLight animate-spin" />
                    <span className="font-cinzel text-[12px] tracking-[0.15em] text-slate-200 uppercase">
                      加载高精度碎片模型
                    </span>
                  </div>
                  <span className="font-mono text-[12px] text-bronzeLight">
                    {Math.round(loadingProgress)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-bronze-gradient transition-all duration-200 rounded-full"
                    style={{ width: `${loadingProgress}%` }}
                  />
                </div>
                {fetchError && (
                  <p className="text-[10px] font-mono text-amber-400/80 mt-2">
                    ⚠ 回退至本地演示数据 ({fetchError})
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="absolute bottom-4 left-4 z-10 pointer-events-none max-w-xs">
            <div className="px-3.5 py-2.5 rounded-lg bg-slate-900/70 backdrop-blur-md border border-slate-700/50 text-[10.5px] font-mono leading-relaxed text-slate-400">
              <p className="text-bronzeLight mb-1">操作指南</p>
              <p>· 鼠标左键：选中并拖拽碎片</p>
              <p>· 鼠标右键/中键：旋转视角</p>
              <p>· 滚轮：缩放视角</p>
              <p>· ESC：取消当前选中</p>
              <p className="text-emerald-400 mt-1">→ 拖动碎片靠近即可自动吸附对齐</p>
            </div>
          </div>
        </main>

        <ControlPanel />
      </div>

      <StatusBar />
    </div>
  );
}

function CenterOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm">
      {children}
    </div>
  );
}
