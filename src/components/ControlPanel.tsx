import {
  Magnet,
  Ruler,
  RotateCw,
  Gauge,
  Eye,
  Zap,
  Info,
  Puzzle,
  Move3D,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '@/store/useWorkspace';
import { HoleDetector, PatchGenerator } from '@/utils/PatchGenerator';
import * as THREE from 'three';

export default function ControlPanel() {
  const params = useWorkspace((s) => s.snapParams);
  const setParams = useWorkspace((s) => s.setSnapParams);
  const history = useWorkspace((s) => s.snapHistory);
  const snapInfo = useWorkspace((s) => s.currentSnapInfo);
  const fragments = useWorkspace((s) => s.fragments);
  const patches = useWorkspace((s) => s.patches);
  const patchEditMode = useWorkspace((s) => s.patchEditMode);
  const setPatchEditMode = useWorkspace((s) => s.setPatchEditMode);
  const patchBulge = useWorkspace((s) => s.patchBulge);
  const setPatchBulge = useWorkspace((s) => s.setPatchBulge);
  const patchSubdivisions = useWorkspace((s) => s.patchSubdivisions);
  const setPatchSubdivisions = useWorkspace((s) => s.setPatchSubdivisions);
  const addPatch = useWorkspace((s) => s.addPatch);
  const removePatch = useWorkspace((s) => s.removePatch);
  const selectedFragmentId = useWorkspace((s) => s.selectedFragmentId);

  const snappedCount = new Set(history.flatMap((h) => [h.sourceId, h.targetId])).size;

  const handleDetectAndFill = () => {
    const targetId = selectedFragmentId;
    if (!targetId) return;
    const frag = fragments.get(targetId);
    if (!frag || !frag.mesh || !frag.isLoaded) return;

    const meshChild = frag.mesh.children[0] as THREE.Mesh | undefined;
    if (!meshChild || !meshChild.geometry) return;

    const rings = HoleDetector.detectBoundaryRings(meshChild.geometry, frag.mesh);

    if (rings.length === 0) return;

    const ring = rings[0];
    const patchData = PatchGenerator.generatePatch(ring, patchBulge, patchSubdivisions);

    const patchId = `patch-${targetId}-${Date.now()}`;
    addPatch(patchId, {
      id: patchId,
      data: patchData,
      sourceFragmentId: targetId,
      bulge: patchBulge,
      subdivisions: patchSubdivisions,
      editMode: true,
      visible: true,
    });
    setPatchEditMode(true);
  };

  const handleDeletePatch = (patchId: string) => {
    removePatch(patchId);
    if (patches.size <= 1) {
      setPatchEditMode(false);
    }
  };

  return (
    <aside className="w-[280px] h-full flex flex-col z-20 relative"
      style={{
        background: 'linear-gradient(180deg, rgba(15,23,42,0.92) 0%, rgba(10,15,30,0.94) 100%)',
        backdropFilter: 'blur(12px)',
        borderLeft: '1px solid rgba(184,134,11,0.18)',
        boxShadow: '-4px 0 24px rgba(0,0,0,0.35)',
      }}
    >
      <div className="px-4 py-3 border-b border-slate-700/50">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg">
            <Magnet size={14} className="text-white" strokeWidth={2.5} />
          </div>
          <div>
            <h2 className="font-cinzel text-[13px] tracking-[0.15em] text-slate-300 font-semibold uppercase">
              吸附参数
            </h2>
            <p className="text-[10px] font-mono text-slate-500 tracking-wide">
              Magnetic Snap Configuration
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 scrollbar-thin">
        <ToggleCard
          icon={<Zap size={14} />}
          label="磁性吸附总开关"
          hint="关闭后仅手动拖拽"
          checked={params.snapEnabled}
          onChange={(v) => setParams({ snapEnabled: v })}
        />

        <SliderCard
          icon={<Ruler size={14} />}
          label="吸附距离阈值"
          value={params.distanceThreshold}
          min={0.2}
          max={3.0}
          step={0.05}
          unit=" 世界单位"
          format={(v) => v.toFixed(2)}
          hint="两端顶点距离低于此值时开始吸附"
          onChange={(v) => setParams({ distanceThreshold: v })}
        />

        <SliderCard
          icon={<Gauge size={14} />}
          label="吸附灵敏度"
          value={params.sensitivity}
          min={0.3}
          max={1.0}
          step={0.05}
          unit=""
          format={(v) => `${Math.round(v * 100)}%`}
          hint="百分比 × 距离阈值 = 触发阈值"
          onChange={(v) => setParams({ sensitivity: v })}
        />

        <SliderCard
          icon={<RotateCw size={14} />}
          label="角度容差"
          value={params.angleTolerance}
          min={1}
          max={45}
          step={1}
          unit="°"
          format={(v) => `${v.toFixed(0)}°`}
          hint="可接受的旋转对齐误差范围"
          onChange={(v) => setParams({ angleTolerance: v })}
        />

        <ToggleCard
          icon={<Eye size={14} />}
          label="显示断裂边缘"
          hint="选中/吸附碎片显示网格边"
          checked={params.showEdges}
          onChange={(v) => setParams({ showEdges: v })}
        />

        <div className="rounded-lg p-3.5 border border-slate-700/50 bg-slate-800/30">
          <div className="flex items-center gap-2 mb-3">
            <Info size={13} className="text-bronze" />
            <p className="text-[11px] font-cinzel tracking-wider uppercase text-slate-400">
              实时状态
            </p>
          </div>
          <div className="space-y-2">
            <StatusRow label="吸附进行中" value={
              snapInfo ? (
                <span className="flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {fragments.get(snapInfo.sourceId)?.meta.name.slice(-2)}
                  {' → '}
                  {fragments.get(snapInfo.targetId)?.meta.name.slice(-2)}
                  {' '}
                  {snapInfo.minDistance.toFixed(3)}
                </span>
              ) : (
                <span className="text-slate-500 font-mono text-[11px]">—</span>
              )
            } />
            <StatusRow label="已完成吸附" value={
              <span className="font-mono text-[11px] text-bronzeLight">
                {history.length} 次 · {snappedCount} 块碎片
              </span>
            } />
            <StatusRow label="估算触发距离" value={
              <span className="font-mono text-[11px] text-slate-300">
                {(params.distanceThreshold * params.sensitivity).toFixed(3)}
              </span>
            } />
          </div>
        </div>

        {history.length > 0 && (
          <div className="rounded-lg p-3 border border-slate-700/50 bg-slate-800/20 max-h-[150px] overflow-y-auto">
            <p className="text-[10.5px] font-cinzel tracking-wider uppercase text-slate-500 mb-2">
              吸附历史
            </p>
            <div className="space-y-1">
              {history.slice().reverse().slice(0, 10).map((h, i) => {
                const src = fragments.get(h.sourceId)?.meta.name ?? h.sourceId;
                const tgt = fragments.get(h.targetId)?.meta.name ?? h.targetId;
                return (
                  <div key={`${h.timestamp}-${i}`} className="flex items-center justify-between text-[10px] font-mono text-slate-400 py-1 border-b border-slate-700/30 last:border-0">
                    <span className="truncate">
                      <span className="text-bronzeLight">{src.slice(0, 8)}</span>
                      <span className="mx-1 text-emerald-400">↔</span>
                      <span className="text-emerald-400">{tgt.slice(0, 8)}</span>
                    </span>
                    <span className="text-slate-600 whitespace-nowrap ml-2">
                      {h.minDistance.toFixed(3)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-2 pt-4 border-t border-slate-700/50">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg">
              <Puzzle size={14} className="text-white" strokeWidth={2.5} />
            </div>
            <div>
              <h3 className="font-cinzel text-[13px] tracking-[0.15em] text-slate-300 font-semibold uppercase">
                智能填补
              </h3>
              <p className="text-[10px] font-mono text-slate-500 tracking-wide">
                Intelligent Hole Patching
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={handleDetectAndFill}
              disabled={!selectedFragmentId}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-lg text-[13px] font-semibold transition-all duration-200
                bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-lg
                hover:from-amber-500 hover:to-orange-500 hover:shadow-xl hover:-translate-y-0.5
                disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-y-0 disabled:shadow-none
                active:translate-y-0"
            >
              <Puzzle size={16} />
              <span>检测孔洞并填补</span>
            </button>

            {!selectedFragmentId && (
              <p className="text-[10px] text-amber-400/80 font-mono text-center leading-relaxed">
                请先选中一块碎片以检测其破损边缘
              </p>
            )}

            <SliderCard
              icon={<Move3D size={14} />}
              label="填补鼓起度"
              value={patchBulge}
              min={0.1}
              max={3.0}
              step={0.1}
              unit=""
              format={(v) => v.toFixed(1)}
              hint="控制填补网格的鼓起程度"
              onChange={setPatchBulge}
            />

            <SliderCard
              icon={<Gauge size={14} />}
              label="细分精度"
              value={patchSubdivisions}
              min={4}
              max={24}
              step={1}
              unit=" 层"
              format={(v) => `${v.toFixed(0)}`}
              hint="层数越多填补越平滑，计算量也越大"
              onChange={setPatchSubdivisions}
            />

            <ToggleCard
              icon={<Move3D size={14} />}
              label="控制点编辑模式"
              hint="拖拽控制点微调填补形状"
              checked={patchEditMode}
              onChange={setPatchEditMode}
            />
          </div>

          {patches.size > 0 && (
            <div className="mt-4 rounded-lg p-3 border border-amber-700/30 bg-amber-900/10">
              <div className="flex items-center gap-2 mb-2">
                <Info size={12} className="text-amber-400" />
                <p className="text-[10.5px] font-cinzel tracking-wider uppercase text-amber-300/80">
                  填补列表
                </p>
              </div>
              <div className="space-y-1.5">
                {Array.from(patches.entries()).map(([id, patch]) => (
                  <div key={id} className="flex items-center justify-between py-1.5 px-2 rounded bg-slate-800/60 border border-slate-700/40">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-amber-200 truncate">
                        {fragments.get(patch.sourceFragmentId)?.meta.name ?? patch.sourceFragmentId}
                      </p>
                      <p className="text-[9px] font-mono text-slate-500">
                        鼓起 {patch.bulge.toFixed(1)} · {patch.subdivisions} 层 · {patch.data.controlPoints.length} 控制点
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeletePatch(id)}
                      className="p-1.5 rounded hover:bg-red-900/40 text-slate-500 hover:text-red-400 transition-colors"
                      title="删除填补"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {patchEditMode && (
            <div className="mt-3 px-3 py-2 rounded-lg bg-emerald-900/20 border border-emerald-700/30">
              <p className="text-[10px] font-mono text-emerald-300/80 leading-relaxed">
                🟢 控制点编辑模式已激活<br />
                拖拽绿色球体微调填补形状
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

function ToggleCard({
  icon, label, hint, checked, onChange,
}: {
  icon: React.ReactNode; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="rounded-lg p-3 border border-slate-700/50 bg-slate-800/30 hover:border-slate-600/60 transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-start gap-2.5">
          <div className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0
            ${checked ? 'bg-bronze-gradient shadow-bronze-glow text-white' : 'bg-slate-700/60 text-slate-400'}
          `}>
            {icon}
          </div>
          <div>
            <p className={`text-[12px] font-medium ${checked ? 'text-slate-100' : 'text-slate-400'}`}>
              {label}
            </p>
            {hint && (
              <p className="text-[10px] text-slate-500 mt-0.5">{hint}</p>
            )}
          </div>
        </div>
        <button
          onClick={() => onChange(!checked)}
          className={`relative w-10 h-5.5 rounded-full transition-all duration-300 shrink-0
            ${checked ? 'bg-bronze-gradient shadow-bronze-glow' : 'bg-slate-700'}
          `}
          style={{ height: '22px' }}
        >
          <span className={`absolute top-0.5 w-[18px] h-[18px] rounded-full bg-white shadow-md transition-all duration-300
            ${checked ? 'left-[20px]' : 'left-0.5'}
          `} />
        </button>
      </div>
    </div>
  );
}

function SliderCard({
  icon, label, value, min, max, step, unit, format, hint, onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  format: (v: number) => string;
  hint?: string;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="rounded-lg p-3.5 border border-slate-700/50 bg-slate-800/30 hover:border-slate-600/60 transition-colors">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-6.5 h-6.5 rounded bg-slate-700/70 flex items-center justify-center text-bronzeLight"
            style={{ width: '26px', height: '26px' }}
          >
            {icon}
          </div>
          <span className="text-[12px] font-medium text-slate-200">{label}</span>
        </div>
        <span className="px-2 py-0.5 rounded bg-slate-900/80 border border-bronze/30 text-bronzeLight font-mono text-[11px]">
          {format(value)}{unit}
        </span>
      </div>
      <div className="relative">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="w-full h-1.5 appearance-none cursor-pointer rounded-full bg-slate-700/80"
          style={{
            background: `linear-gradient(90deg, rgba(184,134,11,0.9) 0%, rgba(212,175,55,0.9) ${pct}%, #334155 ${pct}%, #334155 100%)`,
          }}
        />
        <div className="flex justify-between mt-1.5 text-[9.5px] font-mono text-slate-600">
          <span>{format(min)}{unit}</span>
          <span>{format(max)}{unit}</span>
        </div>
      </div>
      {hint && (
        <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">{hint}</p>
      )}
    </div>
  );
}

function StatusRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[10.5px] text-slate-500">{label}</span>
      {value}
    </div>
  );
}
