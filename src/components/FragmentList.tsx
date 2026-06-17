import { useMemo } from 'react';
import { Eye, EyeOff, Check, AlertCircle, Box } from 'lucide-react';
import { useWorkspace } from '@/store/useWorkspace';

export default function FragmentList() {
  const fragments = useWorkspace((s) => s.fragments);
  const selectFragment = useWorkspace((s) => s.selectFragment);
  const toggleVisibility = useWorkspace((s) => s.toggleVisibility);
  const selectedId = useWorkspace((s) => s.selectedFragmentId);
  const hoveredId = useWorkspace((s) => s.hoveredFragmentId);

  const items = useMemo(() => Array.from(fragments.values()), [fragments]);
  const loadedCount = items.filter((f) => f.isLoaded).length;

  return (
    <aside className="w-[260px] h-full flex flex-col z-20 relative"
      style={{
        background: 'linear-gradient(180deg, rgba(15,23,42,0.92) 0%, rgba(10,15,30,0.94) 100%)',
        backdropFilter: 'blur(12px)',
        borderRight: '1px solid rgba(184,134,11,0.18)',
        boxShadow: '4px 0 24px rgba(0,0,0,0.35)',
      }}
    >
      <div className="px-4 py-3 border-b border-slate-700/50">
        <div className="flex items-center justify-between mb-1.5">
          <h2 className="font-cinzel text-[13px] tracking-[0.15em] text-slate-300 font-semibold uppercase">
            碎片列表
          </h2>
          <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-bronzeLight">
            {loadedCount}/{items.length}
          </span>
        </div>
        <p className="text-[10.5px] text-slate-500 font-mono leading-relaxed">
          点击选中 · 拖拽拼合 · 自动吸附
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-2 scrollbar-thin">
        {items.map((f) => (
          <FragmentCard
            key={f.meta.id}
            frag={f}
            isSelected={selectedId === f.meta.id}
            isHovered={hoveredId === f.meta.id}
            onClick={() => f.isLoaded && selectFragment(f.meta.id === selectedId ? null : f.meta.id)}
            onToggleVisible={(e) => { e.stopPropagation(); toggleVisibility(f.meta.id); }}
          />
        ))}
      </div>

      <div className="px-4 py-3 border-t border-slate-700/50 bg-slate-900/60">
        <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-500">
          <span>三角面总数</span>
          <span className="text-bronzeLight">
            {(useWorkspace.getState().totalTriangles / 1000).toFixed(1)}K
          </span>
        </div>
      </div>
    </aside>
  );
}

interface FragmentCardProps {
  frag: ReturnType<typeof useWorkspace.getState>['fragments'] extends Map<string, infer V> ? V : never;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
  onToggleVisible: (e: React.MouseEvent) => void;
}

function FragmentCard({ frag, isSelected, isHovered, onClick, onToggleVisible }: FragmentCardProps) {
  const { meta, isLoaded, loadProgress, isVisible, isSnapped, error } = frag;
  const formattedSize = (meta.fileSize / 1024 / 1024).toFixed(2);

  return (
    <div
      onClick={onClick}
      className={`relative group rounded-lg p-2.5 cursor-pointer transition-all duration-200 overflow-hidden
        ${isSelected
          ? 'bg-slate-800/80 ring-1 ring-bronzeLight/60 shadow-bronze-glow'
          : isHovered
            ? 'bg-slate-800/50 ring-1 ring-bronze/30'
            : 'bg-slate-800/25 hover:bg-slate-800/40 ring-1 ring-slate-700/40'}
      `}
    >
      <div className="flex items-start gap-2.5">
        <div className={`relative w-12 h-12 rounded-md flex items-center justify-center shrink-0 transition-all
          ${isLoaded ? 'bg-gradient-to-br' : 'bg-slate-800/80 animate-pulse'}`}
          style={isLoaded ? { background: `linear-gradient(135deg, ${meta.color}, ${meta.color}99)` } : undefined}
        >
          {isLoaded ? (
            <Box size={18} className="text-white/85 drop-shadow" />
          ) : error ? (
            <AlertCircle size={18} className="text-red-400" />
          ) : (
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg viewBox="0 0 36 36" className="w-8 h-8 -rotate-90">
                <circle cx="18" cy="18" r="14" fill="none" stroke="#334155" strokeWidth="3" />
                <circle
                  cx="18" cy="18" r="14" fill="none"
                  stroke="#B8860B"
                  strokeWidth="3"
                  strokeDasharray={87.96}
                  strokeDashoffset={87.96 * (1 - loadProgress)}
                  strokeLinecap="round"
                  className="transition-all duration-200"
                />
              </svg>
              <span className="absolute text-[9px] font-mono text-bronzeLight">
                {Math.round(loadProgress * 100)}
              </span>
            </div>
          )}
          {isSnapped && (
            <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg animate-pulse-bronze">
              <Check size={10} className="text-white" strokeWidth={3} />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-1">
            <div className="min-w-0">
              <p className={`text-[12px] font-semibold truncate leading-tight
                ${isSelected ? 'text-bronzeLight' : 'text-slate-200'}`}>
                {meta.name}
              </p>
              <p className="text-[9.5px] font-mono text-slate-500 mt-0.5 tracking-wide">
                {meta.id.toUpperCase()} · {meta.format}
              </p>
            </div>
            <button
              onClick={onToggleVisible}
              className={`p-1 rounded shrink-0 transition-all
                ${isVisible
                  ? 'text-slate-400 hover:text-bronzeLight hover:bg-slate-700/60'
                  : 'text-slate-600 hover:text-slate-400 hover:bg-slate-700/60'}
              `}
              title={isVisible ? '隐藏' : '显示'}
            >
              {isVisible ? <Eye size={13} /> : <EyeOff size={13} />}
            </button>
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-700/60 text-slate-400">
              {(meta.triangleCount / 1000).toFixed(0)}K tris
            </span>
            <span className="text-[9px] font-mono text-slate-500">
              {formattedSize} MB
            </span>
          </div>
        </div>
      </div>

      {isSelected && (
        <div className="absolute left-0 top-2 bottom-2 w-0.5 bg-bronze-gradient rounded-r" />
      )}
    </div>
  );
}
