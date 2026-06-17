import {
  Layers,
  Maximize2,
  RotateCcw,
  Link2,
  Unlink2,
  FileDown,
  PlayCircle,
  Loader2,
  Puzzle,
} from 'lucide-react';
import { useWorkspace } from '@/store/useWorkspace';

interface TopToolbarProps {
  onLoadAll: () => void;
  loading: boolean;
}

export default function TopToolbar({ onLoadAll, loading }: TopToolbarProps) {
  const fragments = useWorkspace((s) => s.fragments);
  const resetAll = useWorkspace((s) => s.resetAllPositions);
  const selectedId = useWorkspace((s) => s.selectedFragmentId);
  const history = useWorkspace((s) => s.snapHistory);
  const patches = useWorkspace((s) => s.patches);
  const patchEditMode = useWorkspace((s) => s.patchEditMode);
  const setPatchEditMode = useWorkspace((s) => s.setPatchEditMode);

  const loadedCount = Array.from(fragments.values()).filter((f) => f.isLoaded).length;
  const totalCount = fragments.size;
  const allLoaded = loadedCount === totalCount && totalCount > 0;

  const exportReport = () => {
    const report = {
      exportedAt: new Date().toISOString(),
      totalFragments: totalCount,
      loadedFragments: loadedCount,
      snapOperations: history,
      summary: {
        snapCount: history.length,
        uniqueFragmentsSnapped: new Set(history.flatMap((h) => [h.sourceId, h.targetId])).size,
      },
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `archaeo-snap-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <header className="h-14 w-full flex items-center justify-between px-5 z-30 relative"
      style={{
        background: 'linear-gradient(180deg, rgba(15,23,42,0.98) 0%, rgba(10,15,30,0.92) 100%)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid rgba(184,134,11,0.25)',
        boxShadow: '0 2px 24px rgba(0,0,0,0.45)',
      }}
    >
      <div className="flex items-center gap-3">
        <div className="relative w-9 h-9 rounded-lg flex items-center justify-center bg-bronze-gradient shadow-bronze-glow">
          <Layers size={18} className="text-white" strokeWidth={2.5} />
        </div>
        <div className="flex flex-col leading-tight">
          <h1 className="font-cinzel text-[17px] tracking-[0.08em] bg-bronze-gradient bg-clip-text text-transparent font-semibold">
            考古修复实验室
          </h1>
          <p className="text-[11px] text-slate-500 font-mono tracking-wider uppercase">
            Archaeology 3D Snap Workbench · v1.0
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onLoadAll}
          disabled={loading || allLoaded}
          className="group flex items-center gap-2 h-9 px-4 rounded-md text-[13px] font-medium transition-all duration-200
            bg-bronze-gradient text-white shadow-bronze-glow
            hover:shadow-bronze-glow-lg hover:-translate-y-0.5
            disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-y-0 disabled:shadow-none
            active:translate-y-0"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <PlayCircle size={16} className={allLoaded ? 'opacity-50' : ''} />
          )}
          <span className="font-mono tracking-wide">
            {allLoaded ? '全部加载完成' : loading ? '加载中...' : `加载全部 ${loadedCount}/${totalCount}`}
          </span>
        </button>

        <div className="w-px h-6 bg-slate-700 mx-1" />

        <ToolbarButton icon={<RotateCcw size={15} />} label="重置位置" onClick={resetAll} />
        <ToolbarButton icon={<Maximize2 size={15} />} label="重置视角" onClick={() => window.dispatchEvent(new CustomEvent('reset-camera'))} />

        <div className="w-px h-6 bg-slate-700 mx-1" />

        <ToolbarButton
          icon={selectedId ? <Unlink2 size={15} /> : <Link2 size={15} />}
          label={selectedId ? '解锁当前' : '锁定拼合'}
          onClick={() => {}}
          disabled={!selectedId}
        />
        <ToolbarButton
          icon={<FileDown size={15} />}
          label="导出报告"
          onClick={exportReport}
          disabled={history.length === 0}
        />

        <div className="w-px h-6 bg-slate-700 mx-1" />

        <ToolbarButton
          icon={<Puzzle size={15} />}
          label={patchEditMode ? '退出填补' : '智能填补'}
          onClick={() => setPatchEditMode(!patchEditMode)}
          highlight={patchEditMode}
        />

        {patches.size > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-mono text-amber-300">
            {patches.size} 填补
          </span>
        )}
      </div>
    </header>
  );
}

function ToolbarButton({
  icon,
  label,
  onClick,
  disabled,
  highlight,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  highlight?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`group flex items-center gap-1.5 h-9 px-3 rounded-md text-[12.5px] font-medium transition-all duration-200
        ${highlight
          ? 'bg-amber-700/60 text-amber-200 border border-amber-500/50 shadow-bronze-glow'
          : 'bg-slate-800/60 text-slate-300 border border-slate-700/50 hover:bg-slate-700/70 hover:text-bronzeLight hover:border-archaeo-bronze/40 hover:shadow-bronze-glow'}
        disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none
        disabled:hover:bg-slate-800/60 disabled:hover:text-slate-300 disabled:hover:border-slate-700/50
        active:translate-y-0.5`
      }
    >
      <span className="transition-transform group-hover:scale-110">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
