import React, { useMemo } from 'react';
import { COZY_COLOR_PALETTE } from '../data/catalog';
import { usePlannerStore } from '../store/usePlannerStore';
import { DoorType, WallSide } from '../types/space';
import {
  detectCollisions,
  findNearestDeskForChair,
  FloorShapePreset,
  formatArea,
  formatLength,
  isDeskOrTable,
  isTuckableChair,
} from '../utils/geometry';
import { SmartNumberInput } from './SmartNumberInput';
import {
  Trash2,
  Copy,
  RotateCw,
  Lock,
  Unlock,
  DoorOpen,
  DoorClosed,
  AlertTriangle,
  Home,
  Sparkles,
  Archive,
  Pentagon,
  ArrowDownToLine,
  ArrowUpFromLine,
} from 'lucide-react';

export const InspectorPanel: React.FC = () => {
  const room = usePlannerStore((s) => s.room);
  const items = usePlannerStore((s) => s.items);
  const openings = usePlannerStore((s) => s.openings);
  const selection = usePlannerStore((s) => s.selection);
  const unit = usePlannerStore((s) => s.unit);

  const select = usePlannerStore((s) => s.select);
  const updateRoom = usePlannerStore((s) => s.updateRoom);
  const updateItem = usePlannerStore((s) => s.updateItem);
  const duplicateItem = usePlannerStore((s) => s.duplicateItem);
  const removeItem = usePlannerStore((s) => s.removeItem);
  const toggleChairTuck = usePlannerStore((s) => s.toggleChairTuck);
  const tuckChairsAroundDesk = usePlannerStore((s) => s.tuckChairsAroundDesk);
  const stashItemToInventory = usePlannerStore((s) => s.stashItemToInventory);
  const rearrangeMode = usePlannerStore((s) => s.rearrangeMode);
  const updateOpening = usePlannerStore((s) => s.updateOpening);
  const toggleDoorOpen = usePlannerStore((s) => s.toggleDoorOpen);
  const removeOpening = usePlannerStore((s) => s.removeOpening);
  const clearRoom = usePlannerStore((s) => s.clearRoom);
  const editingFloorShape = usePlannerStore((s) => s.editingFloorShape);
  const toggleEditingFloorShape = usePlannerStore((s) => s.toggleEditingFloorShape);
  const applyFloorShapePreset = usePlannerStore((s) => s.applyFloorShapePreset);

  const collisions = useMemo(
    () => detectCollisions(room, items, openings),
    [room, items, openings]
  );

  const selectedItem =
    selection?.kind === 'item' ? items.find((i) => i.id === selection.id) : undefined;
  const selectedOpening =
    selection?.kind === 'opening' ? openings.find((o) => o.id === selection.id) : undefined;

  const area = formatArea(room.width, room.depth, room.polygon);

  // ======================== SELECTED ITEM INSPECTOR ========================
  if (selectedItem) {
    const isColliding = collisions.itemCollisions.has(selectedItem.id);
    const isBlockingDoor = collisions.doorBlockedItems.has(selectedItem.id);
    const isOutOfBounds = collisions.outOfBoundsItems.has(selectedItem.id);

    const canTuckChair = isTuckableChair(selectedItem);
    const nearestDesk = canTuckChair ? findNearestDeskForChair(selectedItem, items) : null;

    const isDesk = isDeskOrTable(selectedItem);
    const nearbyChairsForDesk = isDesk
      ? items.filter(
          (it) => isTuckableChair(it) && findNearestDeskForChair(it, items)?.id === selectedItem.id
        )
      : [];

    return (
      <aside className="flex h-full w-76 shrink-0 flex-col border-l border-[#e6dccf] bg-[#fffdf9] text-[#3d352e]">
        <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#faf6f0]/70 px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#ff7597]" />
            <span className="truncate text-xs font-extrabold">소품 · 가구 꾸미기</span>
          </div>
          <button
            onClick={() => select(null)}
            className="rounded-lg bg-[#efe7dc]/70 px-2 py-0.5 text-[11px] font-semibold text-[#6e6053] hover:bg-[#e6dccf] hover:text-[#3d352e]"
          >
            방 설정
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
          {(isColliding || isBlockingDoor || isOutOfBounds) && (
            <div className="space-y-1 rounded-2xl border border-[#f8a5b8] bg-[#fff0f3] p-2.5 text-[11px] text-[#b8325b]">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-3.5 w-3.5" /> 배치 확인이 필요해요
              </div>
              {isBlockingDoor && <p>• 문이 열리는 경로에 걸려 있어요.</p>}
              {isColliding && <p>• 다른 가구와 서로 겹쳐 있어요.</p>}
              {isOutOfBounds && <p>• 방 바닥 경계 바깥으로 나갔어요.</p>}
            </div>
          )}

          {/* Chair Tuck-In / Pull-Out Quick Card */}
          {canTuckChair && (
            <div className="rounded-2xl border border-[#bde0fe] bg-[#f0f8ff] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#2b6cb0]">🪑 책상 속 의자 넣기·빼기</span>
                {selectedItem.tuckedIn && (
                  <span className="rounded-full bg-[#bde0fe] px-2 py-0.5 text-[10px] font-bold text-[#1e4e8c]">
                    쏙 넣어둠
                  </span>
                )}
              </div>
              {nearestDesk ? (
                <button
                  onClick={() => toggleChairTuck(selectedItem.id)}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold shadow-2xs transition ${
                    selectedItem.tuckedIn
                      ? 'bg-white text-[#2b6cb0] border border-[#90cdf4] hover:bg-[#e6f4ff]'
                      : 'bg-[#4ea8de] text-white hover:bg-[#3b93c9]'
                  }`}
                >
                  {selectedItem.tuckedIn ? (
                    <>
                      <ArrowUpFromLine className="h-3.5 w-3.5" />
                      <span>&lsquo;{nearestDesk.name}&rsquo; 밖으로 의자 빼기</span>
                    </>
                  ) : (
                    <>
                      <ArrowDownToLine className="h-3.5 w-3.5" />
                      <span>&lsquo;{nearestDesk.name}&rsquo; 속으로 의자 넣기</span>
                    </>
                  )}
                </button>
              ) : (
                <p className="text-[11px] text-[#5a7d9a]">
                  의자를 책상·식탁 근처(120cm 이내)에 두면 원클릭으로 책상 속에 넣거나 뺄 수 있어요!
                </p>
              )}
            </div>
          )}

          {/* Desk perspective: Tuck / Pull all chairs around this desk */}
          {isDesk && nearbyChairsForDesk.length > 0 && (
            <div className="rounded-2xl border border-[#bde0fe] bg-[#f0f8ff] p-2.5">
              <div className="mb-1.5 text-[11px] font-bold text-[#2b6cb0]">
                🪑 주변 의자 관리 ({nearbyChairsForDesk.length}개)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => tuckChairsAroundDesk(selectedItem.id, true)}
                  className="flex items-center justify-center gap-1 rounded-xl bg-[#4ea8de] py-1.5 text-[11px] font-bold text-white hover:bg-[#3b93c9]"
                >
                  <ArrowDownToLine className="h-3 w-3" /> 모두 넣기
                </button>
                <button
                  onClick={() => tuckChairsAroundDesk(selectedItem.id, false)}
                  className="flex items-center justify-center gap-1 rounded-xl border border-[#90cdf4] bg-white py-1.5 text-[11px] font-bold text-[#2b6cb0] hover:bg-[#e6f4ff]"
                >
                  <ArrowUpFromLine className="h-3 w-3" /> 모두 빼기
                </button>
              </div>
            </div>
          )}

          {/* Name */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">이름</label>
            <input
              type="text"
              value={selectedItem.name}
              onChange={(e) => updateItem(selectedItem.id, { name: e.target.value })}
              className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3d352e] focus:border-[#ff8fab] focus:outline-none"
            />
          </div>

          {/* Exact Dimensions (SmartNumberInput fixes leading-digit editing!) */}
          <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
            <div className="mb-2 text-[11px] font-bold text-[#5c5046]">정밀 크기 조정 (cm)</div>
            <div className="grid grid-cols-3 gap-2">
              <SmartNumberInput
                label="가로 (W)"
                value={Math.round(selectedItem.width * 10) / 10}
                min={8}
                max={1500}
                onChange={(v, commit) => updateItem(selectedItem.id, { width: v }, commit)}
              />
              <SmartNumberInput
                label="세로 (D)"
                value={Math.round(selectedItem.depth * 10) / 10}
                min={4}
                max={1500}
                onChange={(v, commit) => updateItem(selectedItem.id, { depth: v }, commit)}
              />
              <SmartNumberInput
                label="높이 (H)"
                value={Math.round(selectedItem.height * 10) / 10}
                min={1}
                max={600}
                onChange={(v, commit) => updateItem(selectedItem.id, { height: v }, commit)}
              />
            </div>
          </div>

          {/* Position & Elevation */}
          <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
            <div className="mb-2 text-[11px] font-bold text-[#5c5046]">위치 · 바닥 띄움 높이 (cm)</div>
            <div className="grid grid-cols-3 gap-2">
              <SmartNumberInput
                label="X 위치"
                value={Math.round(selectedItem.x)}
                min={-100}
                max={3200}
                onChange={(v, commit) => updateItem(selectedItem.id, { x: v }, commit)}
              />
              <SmartNumberInput
                label="Z 위치"
                value={Math.round(selectedItem.z)}
                min={-100}
                max={3200}
                onChange={(v, commit) => updateItem(selectedItem.id, { z: v }, commit)}
              />
              <SmartNumberInput
                label="높이 (Y)"
                value={Math.round(selectedItem.elevation)}
                min={0}
                max={400}
                onChange={(v, commit) => updateItem(selectedItem.id, { elevation: v }, commit)}
              />
            </div>
          </div>

          {/* Rotation */}
          <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#5c5046]">회전 각도</span>
              <span className="font-mono text-[11px] font-bold text-[#e05780]">
                {Math.round(selectedItem.rotation)}°
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={Math.round(selectedItem.rotation)}
              onChange={(e) => updateItem(selectedItem.id, { rotation: Number(e.target.value) })}
              className="w-full accent-[#ff7597]"
            />
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {[0, 90, 180, 270].map((deg) => (
                <button
                  key={deg}
                  onClick={() => updateItem(selectedItem.id, { rotation: deg }, true)}
                  className="rounded-lg border border-[#e3d9cc] bg-white py-1 text-[11px] font-semibold text-[#5c5046] hover:border-[#ff8fab] hover:text-[#e05780]"
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          {/* Cozy My Dream Setup Color Swatches (Main + Accent!) */}
          <div className="space-y-2.5 rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#5c5046]">🎨 메인 컬러 꾸미기</span>
              <input
                type="color"
                value={selectedItem.color}
                onChange={(e) => updateItem(selectedItem.id, { color: e.target.value }, true)}
                className="h-6 w-9 cursor-pointer rounded-md border border-[#e3d9cc] bg-white p-0.5"
              />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {COZY_COLOR_PALETTE.map((sw) => (
                <button
                  key={sw.hex}
                  title={sw.name}
                  onClick={() => updateItem(selectedItem.id, { color: sw.hex }, true)}
                  className={`h-6 w-full rounded-lg border transition hover:scale-105 ${
                    selectedItem.color.toLowerCase() === sw.hex.toLowerCase()
                      ? 'border-[#ff7597] ring-2 ring-[#ff7597]/40'
                      : 'border-black/15'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] font-semibold text-[#7a6d60]">포인트·RGB 색상</span>
              <input
                type="color"
                value={selectedItem.accentColor || '#3d352e'}
                onChange={(e) => updateItem(selectedItem.id, { accentColor: e.target.value }, true)}
                className="h-6 w-9 cursor-pointer rounded-md border border-[#e3d9cc] bg-white p-0.5"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <button
              onClick={() =>
                updateItem(selectedItem.id, { rotation: selectedItem.rotation + 90 }, true)
              }
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#e3d9cc] bg-white py-2 text-xs font-semibold text-[#5c5046] hover:bg-[#faf6f0]"
            >
              <RotateCw className="h-3.5 w-3.5" /> 90° 회전
            </button>
            <button
              onClick={() => duplicateItem(selectedItem.id)}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#e3d9cc] bg-white py-2 text-xs font-semibold text-[#5c5046] hover:bg-[#faf6f0]"
            >
              <Copy className="h-3.5 w-3.5" /> 복제하기
            </button>
            <button
              onClick={() => updateItem(selectedItem.id, { locked: !selectedItem.locked }, true)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-[#e3d9cc] bg-white py-2 text-xs font-semibold text-[#5c5046] hover:bg-[#faf6f0]"
            >
              {selectedItem.locked ? (
                <Lock className="h-3.5 w-3.5 text-[#e29578]" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
              {selectedItem.locked ? '위치 잠금 해제' : '현재 위치 고정하기'}
            </button>
            <button
              onClick={() => stashItemToInventory(selectedItem.id)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-[#f4a261]/50 bg-[#fff5eb] py-2 text-xs font-bold text-[#c86d25] hover:bg-[#ffe8d1]"
            >
              <Archive className="h-3.5 w-3.5" /> 보관함에 잠시 넣어두기
            </button>
            <button
              onClick={() => removeItem(selectedItem.id)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-[#f8a5b8] bg-[#fff0f3] py-2 text-xs font-bold text-[#d64572] hover:bg-[#ffe0e8]"
            >
              <Trash2 className="h-3.5 w-3.5" /> {rearrangeMode ? '보관함으로 빼기' : '삭제하기'}
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // ======================== SELECTED DOOR / WINDOW INSPECTOR ========================
  if (selectedOpening) {
    const isBlocked = collisions.blockedDoors.has(selectedOpening.id);
    const isWin = selectedOpening.type === 'window';

    return (
      <aside className="flex h-full w-76 shrink-0 flex-col border-l border-[#e6dccf] bg-[#fffdf9] text-[#3d352e]">
        <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#faf6f0]/70 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <DoorOpen className="h-4 w-4 text-[#e29578]" />
            <span className="text-xs font-extrabold">{isWin ? '창문 꾸미기' : '문 열림·닫힘 설정'}</span>
          </div>
          <button
            onClick={() => select(null)}
            className="rounded-lg bg-[#efe7dc]/70 px-2 py-0.5 text-[11px] font-semibold text-[#6e6053] hover:bg-[#e6dccf]"
          >
            방 설정
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
          {isBlocked && (
            <div className="rounded-2xl border border-[#f8a5b8] bg-[#fff0f3] p-2.5 text-[11px] text-[#b8325b]">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-3.5 w-3.5" /> 문 열림 간섭 알림
              </div>
              <p className="mt-1">문이 열리는 반경 안에 가구가 놓여 있어요.</p>
            </div>
          )}

          {!isWin && (
            <div className="rounded-2xl border border-[#ffc8dd] bg-[#fff5f8] p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-bold text-[#d64572]">문 열림 정도</span>
                <span className="font-mono text-xs font-bold text-[#3d352e]">
                  {Math.round(selectedOpening.openRatio * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(selectedOpening.openRatio * 100)}
                onChange={(e) =>
                  updateOpening(selectedOpening.id, { openRatio: Number(e.target.value) / 100 })
                }
                className="w-full accent-[#ff7597]"
              />
              <button
                onClick={() => toggleDoorOpen(selectedOpening.id)}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff7597] to-[#ff9770] py-2 text-xs font-bold text-white shadow-2xs"
              >
                {selectedOpening.openRatio > 0.1 ? (
                  <>
                    <DoorClosed className="h-3.5 w-3.5" /> 문 닫아보기
                  </>
                ) : (
                  <>
                    <DoorOpen className="h-3.5 w-3.5" /> 문 열어보기
                  </>
                )}
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">종류</label>
              <select
                value={selectedOpening.type}
                onChange={(e) =>
                  updateOpening(selectedOpening.id, { type: e.target.value as DoorType }, true)
                }
                className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2 py-1.5 text-xs font-semibold"
              >
                <option value="single">여닫이문</option>
                <option value="double">양개문</option>
                <option value="sliding">미닫이문</option>
                <option value="folding">폴딩도어</option>
                <option value="window">창문</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">벽면</label>
              <select
                value={selectedOpening.wall}
                onChange={(e) =>
                  updateOpening(selectedOpening.id, { wall: e.target.value as WallSide }, true)
                }
                className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2 py-1.5 text-xs font-semibold"
              >
                <option value="north">북쪽 벽 (상단)</option>
                <option value="south">남쪽 벽 (하단)</option>
                <option value="west">서쪽 벽 (좌측)</option>
                <option value="east">동쪽 벽 (우측)</option>
              </select>
            </div>
          </div>

          {!isWin && selectedOpening.type !== 'sliding' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">열림 방향</label>
                <select
                  value={selectedOpening.swingDirection}
                  onChange={(e) =>
                    updateOpening(
                      selectedOpening.id,
                      { swingDirection: e.target.value as 'inward' | 'outward' },
                      true
                    )
                  }
                  className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="inward">방 안쪽으로</option>
                  <option value="outward">바깥쪽으로</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">경첩 위치</label>
                <select
                  value={selectedOpening.hingeSide}
                  onChange={(e) =>
                    updateOpening(
                      selectedOpening.id,
                      { hingeSide: e.target.value as 'left' | 'right' },
                      true
                    )
                  }
                  className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="left">좌측 경첩</option>
                  <option value="right">우측 경첩</option>
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
            <SmartNumberInput
              label="폭 (cm)"
              value={Math.round(selectedOpening.width)}
              min={40}
              max={480}
              onChange={(v, commit) => updateOpening(selectedOpening.id, { width: v }, commit)}
            />
            <SmartNumberInput
              label="높이 (cm)"
              value={Math.round(selectedOpening.height)}
              min={40}
              max={room.height - 10}
              onChange={(v, commit) => updateOpening(selectedOpening.id, { height: v }, commit)}
            />
            <SmartNumberInput
              label="벽면 위치 (cm)"
              value={Math.round(selectedOpening.offset)}
              min={20}
              max={3000}
              onChange={(v, commit) => updateOpening(selectedOpening.id, { offset: v }, commit)}
            />
            {isWin ? (
              <SmartNumberInput
                label="창턱 높이 (cm)"
                value={Math.round(selectedOpening.sillHeight)}
                min={0}
                max={220}
                onChange={(v, commit) => updateOpening(selectedOpening.id, { sillHeight: v }, commit)}
              />
            ) : (
              <SmartNumberInput
                label="최대 각도 (°)"
                value={Math.round(selectedOpening.maxOpenAngle)}
                min={45}
                max={180}
                onChange={(v, commit) =>
                  updateOpening(selectedOpening.id, { maxOpenAngle: v }, commit)
                }
              />
            )}
          </div>

          <button
            onClick={() => removeOpening(selectedOpening.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#f8a5b8] bg-[#fff0f3] py-2 text-xs font-bold text-[#d64572] hover:bg-[#ffe0e8]"
          >
            <Trash2 className="h-3.5 w-3.5" /> {isWin ? '창문 삭제' : '문 삭제'}
          </button>
        </div>
      </aside>
    );
  }

  // ======================== ROOM SETTINGS INSPECTOR ========================
  return (
    <aside className="flex h-full w-76 shrink-0 flex-col border-l border-[#e6dccf] bg-[#fffdf9] text-[#3d352e]">
      <div className="flex items-center gap-2 border-b border-[#efe7dc] bg-[#faf6f0]/70 px-3.5 py-3">
        <Home className="h-4 w-4 text-[#e05780]" />
        <span className="text-xs font-extrabold">나의 방 크기 · 벽지 · 바닥</span>
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 text-xs">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">방 이름</label>
          <input
            type="text"
            value={room.name}
            onChange={(e) => updateRoom({ name: e.target.value }, false)}
            className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3d352e] focus:border-[#ff8fab] focus:outline-none"
          />
        </div>

        {/* Room W x D x H */}
        <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#5c5046]">공간 크기 (cm)</span>
            <span className="rounded-full bg-[#e6f7ed] px-2 py-0.5 text-[10px] font-bold text-[#237a4b]">
              {area.sqm}㎡ · {area.pyeong}평
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <SmartNumberInput
              label="가로 폭 (W)"
              value={Math.round(room.width)}
              min={100}
              max={3000}
              onChange={(v, commit) => updateRoom({ width: v }, commit)}
            />
            <SmartNumberInput
              label="세로 깊이 (D)"
              value={Math.round(room.depth)}
              min={100}
              max={3000}
              onChange={(v, commit) => updateRoom({ depth: v }, commit)}
            />
            <SmartNumberInput
              label="천장 높이 (H)"
              value={Math.round(room.height)}
              min={180}
              max={800}
              onChange={(v, commit) => updateRoom({ height: v }, commit)}
            />
            <SmartNumberInput
              label="벽 두께"
              value={Math.round(room.wallThickness)}
              min={5}
              max={50}
              onChange={(v, commit) => updateRoom({ wallThickness: v }, commit)}
            />
          </div>
        </div>

        {/* Custom Floor Shape (Apartment / Polygon) */}
        <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0]/80 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#5c5046]">
              <Pentagon className="h-3.5 w-3.5 text-[#8b5cf6]" />
              바닥 모양 꾸미기
            </span>
            <span className="text-[10px] font-medium text-[#8c7d6e]">
              {room.polygon ? `모서리 ${room.polygon.length}개` : '기본 사각형'}
            </span>
          </div>

          <div className="mb-2 grid grid-cols-3 gap-1">
            {(
              [
                ['rect', '사각형'],
                ['l-shape', 'L자형'],
                ['u-shape', 'ㄷ자형'],
                ['t-shape', 'T자형'],
                ['apt-entry', '아파트형'],
              ] as [FloorShapePreset, string][]
            ).map(([preset, label]) => (
              <button
                key={preset}
                onClick={() => applyFloorShapePreset(preset)}
                className="rounded-lg border border-[#e3d9cc] bg-white py-1 text-[10px] font-semibold text-[#5c5046] hover:border-[#ff8fab] hover:bg-[#fff5f8] hover:text-[#d64572]"
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={toggleEditingFloorShape}
            className={`w-full rounded-xl border py-1.5 text-[11px] font-bold transition ${
              editingFloorShape
                ? 'border-[#8b5cf6] bg-[#8b5cf6] text-white shadow-xs'
                : 'border-[#dcd6f7] bg-[#f5f3ff] text-[#6d28d9] hover:bg-[#ede9fe]'
            }`}
          >
            {editingFloorShape ? '✓ 바닥 모서리 편집 완료' : '바닥 모서리 직접 조작하기'}
          </button>

          {editingFloorShape && (
            <p className="mt-1.5 text-[10px] leading-relaxed text-[#6d28d9]">
              • 파란 점 드래그: 모서리 이동 · 초록(+) 클릭: 점 추가 · 우클릭: 점 삭제
            </p>
          )}
        </div>

        {/* Floor & Wall Cozy Colors */}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between rounded-xl border border-[#e3d9cc] bg-white px-2.5 py-2">
            <span className="text-[11px] font-semibold text-[#5c5046]">🪵 바닥 색상</span>
            <input
              type="color"
              value={room.floorColor}
              onChange={(e) => updateRoom({ floorColor: e.target.value }, true)}
              className="h-6 w-8 cursor-pointer rounded bg-transparent"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-[#e3d9cc] bg-white px-2.5 py-2">
            <span className="text-[11px] font-semibold text-[#5c5046]">🧱 벽지 색상</span>
            <input
              type="color"
              value={room.wallColor}
              onChange={(e) => updateRoom({ wallColor: e.target.value }, true)}
              className="h-6 w-8 cursor-pointer rounded bg-transparent"
            />
          </label>
        </div>

        {/* Placed items overview */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#5c5046]">
              놓인 가구 · 소품 ({items.length})
            </span>
            {items.length > 0 && (
              <button
                onClick={clearRoom}
                className="text-[10px] font-bold text-[#d64572] hover:underline"
              >
                방 비우기
              </button>
            )}
          </div>
          <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => select({ kind: 'item', id: item.id })}
                className="flex w-full items-center justify-between rounded-xl border border-[#ece3d8] bg-white px-2.5 py-1.5 text-left transition hover:border-[#ff8fab] hover:bg-[#fff9fb]"
              >
                <span className="flex min-w-0 items-center gap-1.5 truncate text-[11px] font-semibold text-[#3d352e]">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                  {item.tuckedIn && (
                    <span className="shrink-0 rounded bg-[#e6f4ff] px-1 text-[9px] font-bold text-[#2b6cb0]">
                      쏙
                    </span>
                  )}
                </span>
                <span className="ml-2 shrink-0 text-[10px] text-[#8c7d6e]">
                  {formatLength(item.width, unit)}×{formatLength(item.depth, unit)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Doors overview */}
        <div>
          <div className="mb-1.5 text-[11px] font-bold text-[#5c5046]">
            문 · 창문 ({openings.length})
          </div>
          <div className="space-y-1">
            {openings.map((op) => (
              <button
                key={op.id}
                onClick={() => select({ kind: 'opening', id: op.id })}
                className="flex w-full items-center justify-between rounded-xl border border-[#ece3d8] bg-white px-2.5 py-1.5 text-left hover:border-[#ff8fab] hover:bg-[#fff9fb]"
              >
                <span className="truncate text-[11px] font-semibold text-[#3d352e]">{op.name}</span>
                <span className="text-[10px] font-medium text-[#8c7d6e]">
                  {op.type === 'window' ? '창문' : op.openRatio > 0.1 ? '열림' : '닫힘'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};
