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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3d352e]/45 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#e6dccf] bg-[#fffdf9] text-[#3d352e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#fff6eb] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-[#e76f51]" />
            <div>
              <h2 className="text-sm font-extrabold text-[#3d352e]">
                보관함에 남은 가구·소품이 {inventory.length}개 있어요!
              </h2>
              <p className="text-[11px] text-[#7a6d60]">
                각 물품을 폐기·보관·이동 중 어떻게 처리할지 적어두면 2D CAD 도면 하단 표로도 출력할 수 있어요.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#8c7d6e] hover:bg-[#efe7dc] hover:text-[#3d352e]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          {inventory.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-[#2f855a]">
              모든 물품이 방 안에 다시 놓였어요! 아래 버튼을 눌러 확정해 주세요.
            </div>
          ) : (
            inventory.map((item) => {
              const currentDisp = item.disposition || 'store';
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-8 w-8 shrink-0 rounded-xl border border-black/10"
                        style={{ backgroundColor: item.color }}
                      />
                      <div>
                        <div className="text-xs font-bold text-[#3d352e]">{item.name}</div>
                        <div className="text-[11px] text-[#8c7d6e]">
                          규격: {formatLength(item.width, unit)} × {formatLength(item.depth, unit)}{' '}
                          × H{formatLength(item.height, unit)}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => placeFromInventory(item.id)}
                      className="flex items-center gap-1 rounded-xl border border-[#90cdf4] bg-white px-2.5 py-1 text-[11px] font-bold text-[#2b6cb0] hover:bg-[#f0f8ff]"
                    >
                      <PackagePlus className="h-3.5 w-3.5" /> 방에 다시 놓기
                    </button>
                  </div>

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex shrink-0 gap-1">
                      {DISPOSITION_OPTIONS.map((opt) => {
                        const active = currentDisp === opt.value;
                        const activeStyle =
                          opt.value === 'dispose'
                            ? 'bg-[#e05780] text-white border-[#e05780]'
                            : opt.value === 'store'
                            ? 'bg-[#f4a261] text-white border-[#f4a261]'
                            : opt.value === 'relocate'
                            ? 'bg-[#4ea8de] text-white border-[#4ea8de]'
                            : 'bg-[#6e6053] text-white border-[#6e6053]';
                        return (
                          <button
                            key={opt.value}
                            onClick={() =>
                              updateInventoryItem(item.id, { disposition: opt.value })
                            }
                            className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                              active
                                ? activeStyle
                                : 'border-[#e3d9cc] bg-white text-[#6e6053] hover:bg-[#fffdf9]'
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
                      placeholder="메모 (예: 창고 보관, 당근 나눔, 작은방 이동)"
                      className="flex-1 rounded-xl border border-[#e3d9cc] bg-white px-3 py-1.5 text-xs text-[#3d352e] placeholder:text-[#a89a8b] focus:border-[#ff8fab] focus:outline-none"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#efe7dc] bg-[#faf6f0]/70 px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-xl border border-[#e3d9cc] bg-white px-4 py-2 text-xs font-bold text-[#6e6053] hover:bg-[#faf6f0]"
          >
            계속 배치하기
          </button>
          <button
            onClick={handleConfirm}
            className="flex items-center gap-1.5 rounded-xl bg-[#52b788] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#40916c]"
          >
            <CheckCircle2 className="h-4 w-4" />
            저장하고 배치 확정하기
          </button>
        </div>
      </div>
    </div>
  );
};
