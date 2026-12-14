import React from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { LeftoverDisposition } from '../types/space';
import { formatLength } from '../utils/geometry';
import { Archive, CheckCircle2, PackagePlus, Trash2, ClipboardEdit } from 'lucide-react';

export const DISPOSITION_META: Record<
  LeftoverDisposition,
  { label: string; badgeClass: string }
> = {
  dispose: { label: '폐기', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  store: { label: '별도 보관', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  relocate: { label: '타 공간 이동', badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  other: { label: '기타', badgeClass: 'bg-slate-600/30 text-slate-300 border-slate-500/40' },
};

interface RearrangeTrayProps {
  onRequestConfirm: () => void;
}

export const RearrangeTray: React.FC<RearrangeTrayProps> = ({ onRequestConfirm }) => {
  const rearrangeMode = usePlannerStore((s) => s.rearrangeMode);
  const inventory = usePlannerStore((s) => s.inventory);
  const items = usePlannerStore((s) => s.items);
  const unit = usePlannerStore((s) => s.unit);

  const placeFromInventory = usePlannerStore((s) => s.placeFromInventory);
  const stashAllToInventory = usePlannerStore((s) => s.stashAllToInventory);
  const removeInventoryItem = usePlannerStore((s) => s.removeInventoryItem);
  const finalizeRearrange = usePlannerStore((s) => s.finalizeRearrange);

  if (!rearrangeMode && inventory.length === 0) return null;

  const handleConfirmClick = () => {
    if (inventory.length > 0) {
      onRequestConfirm();
    } else {
      finalizeRearrange();
    }
  };

  return (
    <div className="shrink-0 border-t border-amber-500/40 bg-slate-900/95 px-3 py-2 text-slate-100 shadow-2xl">
      {/* Tray Header */}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Archive className="h-4 w-4 text-amber-400" />
          <span className="font-bold text-amber-300">
            {rearrangeMode ? '재배치 모드 · 보유 물품 대기함' : '미배치 보유 물품 (폐기·보관 목록)'}
          </span>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
            남은 물품 {inventory.length}개
          </span>
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            카드를 클릭하면 정확한 기존 치수 그대로 공간에 다시 배치됩니다
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {rearrangeMode && items.length > 0 && (
            <button
              onClick={stashAllToInventory}
              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-500/60 hover:bg-slate-700"
            >
              전체 회수 ({items.length})
            </button>
          )}

          {rearrangeMode ? (
            <button
              onClick={handleConfirmClick}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              재배치 확정
            </button>
          ) : (
            <button
              onClick={onRequestConfirm}
              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-600/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-600/35"
            >
              <ClipboardEdit className="h-3.5 w-3.5" />
              처리 계획(폐기·메모) 편집
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Card Deck */}
      {inventory.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700/80 bg-slate-950/50 py-3 text-center text-xs text-slate-400">
          모든 보유 물품이 공간에 배치되었습니다! 우측 상단 <strong className="text-emerald-400">재배치 확정</strong>을 누르거나, 가구를 선택해 보관함으로 회수할 수 있습니다.
        </div>
      ) : (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {inventory.map((item) => {
            const meta = item.disposition ? DISPOSITION_META[item.disposition] : null;
            return (
              <div
                key={item.id}
                className="group relative flex w-52 shrink-0 items-center gap-2.5 rounded-xl border border-slate-700/80 bg-slate-950/80 p-2 transition hover:border-amber-400/70 hover:bg-slate-800/90"
              >
                <button
                  onClick={() => placeFromInventory(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  title="클릭하여 공간에 다시 배치"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 shadow-inner"
                    style={{ backgroundColor: item.color }}
                  >
                    <PackagePlus className="h-4 w-4 text-slate-900 opacity-0 transition group-hover:opacity-100" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-bold text-white">{item.name}</span>
                      {meta && !rearrangeMode && (
                        <span
                          className={`shrink-0 rounded border px-1 py-0.2 text-[9px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatLength(item.width, unit)} × {formatLength(item.depth, unit)} × H
                      {formatLength(item.height, unit)}
                    </div>
                    {item.dispositionNote && (
                      <div className="truncate text-[10px] text-amber-300/90">
                        메모: {item.dispositionNote}
                      </div>
                    )}
                  </div>
                </button>
                <button
                  onClick={() => removeInventoryItem(item.id)}
                  title="목록에서 영구 제거"
                  className="rounded-md p-1 text-slate-500 hover:bg-rose-950/60 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
