import React from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { LeftoverDisposition } from '../types/space';
import { formatLength } from '../utils/geometry';
import { Archive, CheckCircle2, PackagePlus, Trash2, ClipboardEdit } from 'lucide-react';

export const DISPOSITION_META: Record<
  LeftoverDisposition,
  { label: string; badgeClass: string }
> = {
  dispose: { label: '폐기', badgeClass: 'bg-[#fff0f3] text-[#c93b63] border-[#f8a5b8]' },
  store: { label: '별도 보관', badgeClass: 'bg-[#fff6eb] text-[#b45309] border-[#f4a261]' },
  relocate: { label: '타 공간 이동', badgeClass: 'bg-[#f0f8ff] text-[#2b6cb0] border-[#90cdf4]' },
  other: { label: '기타', badgeClass: 'bg-[#faf6f0] text-[#6e6053] border-[#e3d9cc]' },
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
    <div className="shrink-0 border-t border-[#e6dccf] bg-[#fffdf9] px-3.5 py-2.5 text-[#3d352e] shadow-lg">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <Archive className="h-4 w-4 text-[#e29578]" />
          <span className="font-extrabold text-[#3d352e]">
            {rearrangeMode ? '보유 가구 보관함 · 재배치 모드' : '미배치 보유 가구 (폐기·보관 목록)'}
          </span>
          <span className="rounded-full bg-[#fff3e0] px-2 py-0.5 text-[11px] font-bold text-[#c86d25]">
            {inventory.length}개 보관 중
          </span>
          <span className="hidden text-[11px] text-[#8c7d6e] sm:inline">
            카드를 클릭하면 원래 치수·색상 그대로 방에 다시 놓입니다
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {rearrangeMode && items.length > 0 && (
            <button
              onClick={stashAllToInventory}
              className="rounded-xl border border-[#e3d9cc] bg-[#faf6f0] px-2.5 py-1 text-[11px] font-bold text-[#5c5046] hover:border-[#f4a261] hover:bg-[#fff6eb]"
            >
              방 전체 비우고 보관함에 담기 ({items.length})
            </button>
          )}

          {rearrangeMode ? (
            <button
              onClick={handleConfirmClick}
              className="flex items-center gap-1 rounded-xl bg-[#52b788] px-3 py-1 text-xs font-bold text-white shadow-2xs hover:bg-[#40916c]"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              배치 확정
            </button>
          ) : (
            <button
              onClick={onRequestConfirm}
              className="flex items-center gap-1 rounded-xl border border-[#f4a261] bg-[#fff6eb] px-2.5 py-1 text-[11px] font-bold text-[#c86d25] hover:bg-[#ffedd5]"
            >
              <ClipboardEdit className="h-3.5 w-3.5" />
              처리 계획(폐기·메모) 작성
            </button>
          )}
        </div>
      </div>

      {inventory.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#e3d9cc] bg-[#faf6f0] py-3 text-center text-xs text-[#8c7d6e]">
          보관함이 비어 있어요! 가구를 선택해 <strong>보관함에 넣어두기</strong>를 누르거나 우측 상단 <strong>배치 확정</strong>을 눌러주세요.
        </div>
      ) : (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {inventory.map((item) => {
            const meta = item.disposition ? DISPOSITION_META[item.disposition] : null;
            return (
              <div
                key={item.id}
                className="group relative flex w-54 shrink-0 items-center gap-2.5 rounded-2xl border border-[#e6dccf] bg-[#faf6f0] p-2 transition hover:-translate-y-0.5 hover:border-[#ff8fab] hover:bg-white hover:shadow-xs"
              >
                <button
                  onClick={() => placeFromInventory(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  title="클릭하여 방에 다시 놓기"
                >
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/10 shadow-inner"
                    style={{ backgroundColor: item.color }}
                  >
                    <PackagePlus className="h-4 w-4 text-[#3d352e] opacity-0 transition group-hover:opacity-100" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-bold text-[#3d352e]">{item.name}</span>
                      {meta && !rearrangeMode && (
                        <span
                          className={`shrink-0 rounded-md border px-1 py-0.2 text-[9px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-medium text-[#8c7d6e]">
                      {formatLength(item.width, unit)} × {formatLength(item.depth, unit)} × H
                      {formatLength(item.height, unit)}
                    </div>
                    {item.dispositionNote && (
                      <div className="truncate text-[10px] font-medium text-[#c86d25]">
                        메모: {item.dispositionNote}
                      </div>
                    )}
                  </div>
                </button>
                <button
                  onClick={() => removeInventoryItem(item.id)}
                  title="목록에서 완전 제거"
                  className="rounded-lg p-1 text-[#a89a8b] hover:bg-[#fff0f3] hover:text-[#d64572]"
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
