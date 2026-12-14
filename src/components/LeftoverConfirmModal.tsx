import React from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { LeftoverDisposition } from '../types/space';
import { formatLength } from '../utils/geometry';
import { AlertTriangle, CheckCircle2, PackagePlus, X } from 'lucide-react';

interface LeftoverConfirmModalProps {
  open: boolean;
  onClose: () => void;
}

const DISPOSITION_OPTIONS: { value: LeftoverDisposition; label: string }[] = [
  { value: 'dispose', label: '폐기' },
  { value: 'store', label: '별도 보관' },
  { value: 'relocate', label: '타 공간 이동' },
  { value: 'other', label: '기타' },
];

export const LeftoverConfirmModal: React.FC<LeftoverConfirmModalProps> = ({ open, onClose }) => {
  const inventory = usePlannerStore((s) => s.inventory);
  const unit = usePlannerStore((s) => s.unit);
  const updateInventoryItem = usePlannerStore((s) => s.updateInventoryItem);
  const placeFromInventory = usePlannerStore((s) => s.placeFromInventory);
  const finalizeRearrange = usePlannerStore((s) => s.finalizeRearrange);

  if (!open) return null;

  const handleConfirm = () => {
    finalizeRearrange();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-500/40 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-amber-950/30 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold text-amber-200">
                남아있는 보유 물품이 {inventory.length}개 있습니다!
              </h2>
              <p className="text-[11px] text-slate-300">
                각 물품을 폐기·보관·이동 중 어떻게 처리할지 선택하고 메모를 남겨주세요. 나중에 2D CAD 도면 하단에 함께 출력할 수 있습니다.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Leftover items list */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {inventory.length === 0 ? (
            <div className="py-8 text-center text-xs text-emerald-300">
              모든 물품이 공간에 다시 배치되었습니다! 아래 버튼을 눌러 확정하세요.
            </div>
          ) : (
            inventory.map((item) => {
              const currentDisp = item.disposition || 'store';
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-8 w-8 shrink-0 rounded-lg border border-white/15"
                        style={{ backgroundColor: item.color }}
                      />
                      <div>
                        <div className="text-xs font-bold text-white">{item.name}</div>
                        <div className="text-[11px] text-slate-400">
                          규격: {formatLength(item.width, unit)} × {formatLength(item.depth, unit)}{' '}
                          × 높이 {formatLength(item.height, unit)}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => placeFromInventory(item.id)}
                      className="flex items-center gap-1 rounded-lg border border-blue-500/40 bg-blue-950/40 px-2.5 py-1 text-[11px] font-medium text-blue-300 hover:bg-blue-900/50"
                    >
                      <PackagePlus className="h-3.5 w-3.5" /> 공간에 다시 배치
                    </button>
                  </div>

                  {/* Disposition buttons + note */}
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex shrink-0 gap-1">
                      {DISPOSITION_OPTIONS.map((opt) => {
                        const active = currentDisp === opt.value;
                        const activeStyle =
                          opt.value === 'dispose'
                            ? 'bg-rose-600 text-white border-rose-500'
                            : opt.value === 'store'
                            ? 'bg-amber-600 text-white border-amber-500'
                            : opt.value === 'relocate'
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-slate-600 text-white border-slate-500';
                        return (
                          <button
                            key={opt.value}
                            onClick={() =>
                              updateInventoryItem(item.id, { disposition: opt.value })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              active
                                ? activeStyle
                                : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={item.dispositionNote || ''}
                      onChange={(e) =>
                        updateInventoryItem(item.id, { dispositionNote: e.target.value })
                      }
                      placeholder="처리 계획 메모 (예: 지하 창고 보관, 폐기 스티커, 회의실 B 이동)"
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
          >
            돌아가서 계속 재배치
          </button>
          <button
            onClick={handleConfirm}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            <CheckCircle2 className="h-4 w-4" />
            처리 계획 저장 후 재배치 확정
          </button>
        </div>
      </div>
    </div>
  );
};
