import React from 'react';
import { ROOM_PRESETS } from '../data/catalog';
import { usePlannerStore } from '../store/usePlannerStore';
import { UnitType, ViewMode } from '../types/space';
import {
  Box,
  Columns2,
  Square,
  Undo2,
  Redo2,
  Camera,
  Users,
  Download,
  Magnet,
  PanelLeft,
  PanelRight,
  Archive,
  CheckCircle2,
  Sun,
} from 'lucide-react';

interface TopBarProps {
  onOpenScan: () => void;
  onOpenCollab: () => void;
  onOpenExport: () => void;
  onRequestConfirmRearrange: () => void;
  envOpen: boolean;
  onToggleEnv: () => void;
  collabConnected: boolean;
  peerCount: number;
  showLeft: boolean;
  showRight: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenScan,
  onOpenCollab,
  onOpenExport,
  onRequestConfirmRearrange,
  envOpen,
  onToggleEnv,
  collabConnected,
  peerCount,
  showLeft,
  showRight,
  onToggleLeft,
  onToggleRight,
}) => {
  const viewMode = usePlannerStore((s) => s.viewMode);
  const unit = usePlannerStore((s) => s.unit);
  const snapToGrid = usePlannerStore((s) => s.snapToGrid);
  const rearrangeMode = usePlannerStore((s) => s.rearrangeMode);
  const inventoryCount = usePlannerStore((s) => s.inventory.length);
  const environment = usePlannerStore((s) => s.environment);
  const envActive = environment.sunEnabled || environment.lightingEnabled || environment.windEnabled;
  const historyIndex = usePlannerStore((s) => s.historyIndex);
  const historyLen = usePlannerStore((s) => s.history.length);

  const setViewMode = usePlannerStore((s) => s.setViewMode);
  const setUnit = usePlannerStore((s) => s.setUnit);
  const toggleSnapToGrid = usePlannerStore((s) => s.toggleSnapToGrid);
  const enterRearrangeMode = usePlannerStore((s) => s.enterRearrangeMode);
  const finalizeRearrange = usePlannerStore((s) => s.finalizeRearrange);
  const loadPreset = usePlannerStore((s) => s.loadPreset);
  const undo = usePlannerStore((s) => s.undo);
  const redo = usePlannerStore((s) => s.redo);

  const viewModes: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: '2d', label: '2D 도면', icon: <Square className="h-3.5 w-3.5" /> },
    { id: 'split', label: '분할', icon: <Columns2 className="h-3.5 w-3.5" /> },
    { id: '3d', label: '3D 뷰', icon: <Box className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 text-slate-100">
      {/* Left: Brand & Sidebar toggles & Presets */}
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleLeft}
          title="가구 카탈로그 열기/닫기"
          className={`rounded-lg p-1.5 ${showLeft ? 'bg-slate-800 text-blue-400' : 'text-slate-400 hover:bg-slate-800'}`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 font-black text-white shadow">
            S
          </div>
          <div className="hidden sm:block">
            <div className="text-xs font-extrabold tracking-tight text-white">SpacePlanner</div>
            <div className="text-[10px] text-slate-400">2D/3D · AI 스캔 · CAD</div>
          </div>
        </div>

        <select
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              loadPreset(e.target.value);
              e.target.value = '';
            }
          }}
          className="ml-1 hidden rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 focus:border-blue-500 focus:outline-none md:block"
        >
          <option value="" disabled>
            공간 프리셋 불러오기...
          </option>
          {ROOM_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Center: View Switcher + Undo/Redo + Unit + Snap */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
          {viewModes.map((m) => (
            <button
              key={m.id}
              onClick={() => setViewMode(m.id)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                viewMode === m.id
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.icon}
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-0.5 lg:flex">
          <button
            onClick={undo}
            disabled={historyIndex <= 0}
            title="실행 취소 (Ctrl+Z)"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={redo}
            disabled={historyIndex >= historyLen - 1}
            title="다시 실행 (Ctrl+Y)"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            onClick={toggleSnapToGrid}
            title="격자 스냅 (5cm)"
            className={`rounded-lg p-1.5 ${
              snapToGrid ? 'bg-blue-600/20 text-blue-400' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <Magnet className="h-4 w-4" />
          </button>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as UnitType)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-1.5 py-1 text-[11px] text-slate-200"
          >
            <option value="cm">cm</option>
            <option value="m">m</option>
            <option value="mm">mm</option>
          </select>
        </div>
      </div>

      {/* Right: Environment Sim, Rearrange Mode, AI Photo Scan, Collab, Export, Right Sidebar toggle */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onToggleEnv}
          title="채광(햇빛)·실내 조명·바람 통풍 시뮬레이션"
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            envOpen || envActive
              ? 'border-amber-400/60 bg-amber-500/25 text-amber-200'
              : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden lg:inline">채광·바람</span>
        </button>

        {rearrangeMode ? (
          <button
            onClick={() => {
              if (inventoryCount > 0) onRequestConfirmRearrange();
              else finalizeRearrange();
            }}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-600/25 px-2.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-600/40"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>재배치 확정{inventoryCount > 0 ? ` (${inventoryCount})` : ''}</span>
          </button>
        ) : (
          <button
            onClick={enterRearrangeMode}
            title="현재 보유 가구를 확정하고 재배치 모드 시작"
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-600/20 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-600/35"
          >
            <Archive className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              재배치{inventoryCount > 0 ? ` (${inventoryCount})` : ''}
            </span>
          </button>
        )}

        <button
          onClick={onOpenScan}
          className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-600/20 px-2.5 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-600/35"
        >
          <Camera className="h-3.5 w-3.5" />
          <span className="hidden md:inline">AI 스캔</span>
        </button>

        <button
          onClick={onOpenCollab}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            collabConnected
              ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-300'
              : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span className="hidden md:inline">
            {collabConnected ? `공동작업 (${peerCount})` : '공유·협업'}
          </span>
        </button>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">내보내기</span>
        </button>

        <button
          onClick={onToggleRight}
          title="속성 패널 열기/닫기"
          className={`rounded-lg p-1.5 ${showRight ? 'bg-slate-800 text-blue-400' : 'text-slate-400 hover:bg-slate-800'}`}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
