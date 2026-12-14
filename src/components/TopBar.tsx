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
  Share2,
  Download,
  Magnet,
  PanelLeft,
  PanelRight,
  Archive,
  CheckCircle2,
  Sun,
  Sparkles,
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
    { id: 'split', label: '함께 보기', icon: <Columns2 className="h-3.5 w-3.5" /> },
    { id: '3d', label: '3D 룸', icon: <Box className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#e6dccf] bg-[#fffdf9] px-3 text-[#3d352e] shadow-2xs">
      {/* Left: Brand & Sidebar toggle & Room Presets */}
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleLeft}
          title="꾸미기 카탈로그 열기/닫기"
          className={`rounded-xl p-2 transition ${
            showLeft
              ? 'bg-[#ffe5ec] text-[#e05780]'
              : 'text-[#8c7d6e] hover:bg-[#f3ece2] hover:text-[#3d352e]'
          }`}
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff8fab] to-[#ffb5a7] text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="hidden sm:block">
            <div className="text-xs font-extrabold tracking-tight text-[#3d352e]">
              SpacePlanner
            </div>
            <div className="text-[10px] font-medium text-[#9c8c7c]">My Dream Room & CAD</div>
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
          className="ml-1 hidden rounded-xl border border-[#e6dccf] bg-[#faf6f0] px-2.5 py-1.5 text-[11px] font-semibold text-[#5c5046] transition hover:border-[#ff8fab] focus:border-[#ff8fab] focus:outline-none md:block"
        >
          <option value="" disabled>
            🏠 방 테마 불러오기...
          </option>
          {ROOM_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Center: View Switcher + Undo/Redo + Snap + Unit */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center rounded-2xl border border-[#e6dccf] bg-[#f5efe6] p-1">
          {viewModes.map((m) => (
            <button
              key={m.id}
              onClick={() => setViewMode(m.id)}
              className={`flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold transition ${
                viewMode === m.id
                  ? 'bg-white text-[#e05780] shadow-xs'
                  : 'text-[#7a6d60] hover:text-[#3d352e]'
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
            className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#f3ece2] disabled:opacity-30"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={redo}
            disabled={historyIndex >= historyLen - 1}
            title="다시 실행 (Ctrl+Y)"
            className="rounded-xl p-1.5 text-[#6e6053] hover:bg-[#f3ece2] disabled:opacity-30"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            onClick={toggleSnapToGrid}
            title="자석 격자 스냅 (5cm)"
            className={`rounded-xl p-1.5 transition ${
              snapToGrid
                ? 'bg-[#ffe5ec] text-[#e05780]'
                : 'text-[#8c7d6e] hover:bg-[#f3ece2]'
            }`}
          >
            <Magnet className="h-4 w-4" />
          </button>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as UnitType)}
            className="rounded-xl border border-[#e6dccf] bg-[#faf6f0] px-2 py-1 text-[11px] font-semibold text-[#5c5046]"
          >
            <option value="cm">cm</option>
            <option value="m">m</option>
            <option value="mm">mm</option>
          </select>
        </div>
      </div>

      {/* Right: Environment, Rearrange, AI Scan, Share Link, Export, Inspector Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onToggleEnv}
          title="햇살·조명·바람 시뮬레이션"
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
            envOpen || envActive
              ? 'border-[#f4a261] bg-[#fff3e0] text-[#c86d25]'
              : 'border-[#e6dccf] bg-[#faf6f0] text-[#5c5046] hover:bg-[#f3ece2]'
          }`}
        >
          <Sun className="h-3.5 w-3.5 text-[#f4a261]" />
          <span className="hidden lg:inline">햇살·조명</span>
        </button>

        {rearrangeMode ? (
          <button
            onClick={() => {
              if (inventoryCount > 0) onRequestConfirmRearrange();
              else finalizeRearrange();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-[#52b788] bg-[#d8f3dc] px-2.5 py-1.5 text-xs font-bold text-[#1b6b46] transition hover:bg-[#b7e4c7]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>배치 확정{inventoryCount > 0 ? ` (${inventoryCount})` : ''}</span>
          </button>
        ) : (
          <button
            onClick={enterRearrangeMode}
            title="보유 가구를 보관함에 넣고 재배치하기"
            className="flex items-center gap-1.5 rounded-xl border border-[#e6dccf] bg-[#faf6f0] px-2.5 py-1.5 text-xs font-bold text-[#5c5046] transition hover:bg-[#f3ece2]"
          >
            <Archive className="h-3.5 w-3.5 text-[#d97706]" />
            <span className="hidden md:inline">
              보관·재배치{inventoryCount > 0 ? ` (${inventoryCount})` : ''}
            </span>
          </button>
        )}

        <button
          onClick={onOpenScan}
          className="flex items-center gap-1.5 rounded-xl border border-[#bde0fe] bg-[#eef7ff] px-2.5 py-1.5 text-xs font-bold text-[#2b6cb0] transition hover:bg-[#dceeff]"
        >
          <Camera className="h-3.5 w-3.5" />
          <span className="hidden md:inline">AI 스캔</span>
        </button>

        <button
          onClick={onOpenCollab}
          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
            collabConnected
              ? 'border-[#52b788] bg-[#d8f3dc] text-[#1b6b46]'
              : 'border-[#ffc8dd] bg-[#fff0f5] text-[#d64572] hover:bg-[#ffe0eb]'
          }`}
        >
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">
            {collabConnected ? `실시간 (${peerCount})` : '공유 링크'}
          </span>
        </button>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff7597] to-[#ff9770] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">저장·CAD</span>
        </button>

        <button
          onClick={onToggleRight}
          title="꾸미기·치수 패널 열기/닫기"
          className={`rounded-xl p-2 transition ${
            showRight
              ? 'bg-[#ffe5ec] text-[#e05780]'
              : 'text-[#8c7d6e] hover:bg-[#f3ece2] hover:text-[#3d352e]'
          }`}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
