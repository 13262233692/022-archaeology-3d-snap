import { Activity, Triangle, Hexagon, Cpu, Magnet, Link2, AlertTriangle } from 'lucide-react';
import { useWorkspace } from '@/store/useWorkspace';

export default function StatusBar() {
  const fps = useWorkspace((s) => s.fps);
  const fragments = useWorkspace((s) => s.fragments);
  const selectedId = useWorkspace((s) => s.selectedFragmentId);
  const history = useWorkspace((s) => s.snapHistory);
  const totalTri = useWorkspace((s) => s.totalTriangles);
  const totalVert = useWorkspace((s) => s.totalVertices);
  const snapInfo = useWorkspace((s) => s.currentSnapInfo);
  const snapParams = useWorkspace((s) => s.snapParams);

  const selectedFrag = selectedId ? fragments.get(selectedId) : null;
  const avgDistance = history.length > 0
    ? (history.reduce((s, h) => s + h.minDistance, 0) / history.length).toFixed(4)
    : null;

  return (
    <footer className="h-9 w-full flex items-center justify-between px-5 z-30 relative"
      style={{
        background: 'linear-gradient(0deg, rgba(15,23,42,0.98) 0%, rgba(10,15,30,0.92) 100%)',
        backdropFilter: 'blur(10px)',
        borderTop: '1px solid rgba(184,134,11,0.22)',
        boxShadow: '0 -2px 20px rgba(0,0,0,0.4)',
      }}
    >
      <div className="flex items-center gap-5">
        <StatusItem
          icon={<Activity size={12} />}
          label="FPS"
          value={`${fps}`}
          valueColor={fps >= 55 ? 'text-emerald-400' : fps >= 30 ? 'text-amber-400' : 'text-red-400'}
        />
        <Divider />
        <StatusItem
          icon={<Triangle size={12} />}
          label="三角面"
          value={`${(totalTri / 1000).toFixed(0)}K`}
          valueColor="text-bronzeLight"
        />
        <StatusItem
          icon={<Hexagon size={12} />}
          label="顶点"
          value={`${(totalVert / 1000).toFixed(0)}K`}
          valueColor="text-bronzeLight"
        />
        <StatusItem
          icon={<Cpu size={12} />}
          label="碎片"
          value={`${fragments.size}`}
        />
      </div>

      <div className="flex items-center gap-3">
        {snapParams.snapEnabled ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30">
            <Magnet size={11} className="text-emerald-400" />
            <span className="text-[10.5px] font-mono text-emerald-300 tracking-wider">
              磁性吸附已启用
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/30">
            <AlertTriangle size={11} className="text-red-400" />
            <span className="text-[10.5px] font-mono text-red-300 tracking-wider">
              磁性吸附已关闭
            </span>
          </div>
        )}

        {snapInfo && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-bronze/10 border border-bronze/40 animate-pulse">
            <Magnet size={11} className="text-bronzeLight" />
            <span className="text-[10.5px] font-mono text-bronzeLight tracking-wider">
              接近目标 · {snapInfo.minDistance.toFixed(3)} / {snapParams.distanceThreshold.toFixed(2)}
            </span>
          </div>
        )}

        {selectedFrag && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-700/50 border border-slate-600/50">
            <span className="w-1.5 h-1.5 rounded-full bg-bronzeLight animate-pulse" />
            <span className="text-[10.5px] font-mono text-slate-300">
              选中: <span className="text-bronzeLight">{selectedFrag.meta.name}</span>
            </span>
            {selectedFrag.isSnapped && (
              <Link2 size={10} className="text-emerald-400 ml-1" />
            )}
          </div>
        )}

        {avgDistance && (
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/60 border border-slate-700/50">
            <span className="text-[10.5px] font-mono text-slate-400">
              吸附 {history.length} 次 · 均距 <span className="text-emerald-400">{avgDistance}</span>
            </span>
          </div>
        )}
      </div>
    </footer>
  );
}

function Divider() {
  return <div className="w-px h-4 bg-slate-700/80" />;
}

function StatusItem({
  icon, label, value, valueColor = 'text-slate-300',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-slate-500">{icon}</span>
      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">{label}</span>
      <span className={`font-mono text-[11.5px] font-semibold ${valueColor}`}>{value}</span>
    </div>
  );
}
