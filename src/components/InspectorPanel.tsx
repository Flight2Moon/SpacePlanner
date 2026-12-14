import React, { useMemo } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { DoorType, WallSide } from '../types/space';
import { detectCollisions, FloorShapePreset, formatArea, formatLength } from '../utils/geometry';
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
  Box,
  Archive,
  Pentagon,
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

    return (
      <aside className="flex h-full w-72 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Box className="h-4 w-4 shrink-0 text-blue-400" />
            <span className="truncate text-xs font-bold">선택된 가구 설정</span>
          </div>
          <button
            onClick={() => select(null)}
            className="text-[11px] text-slate-400 hover:text-white"
          >
            공간 설정
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
          {(isColliding || isBlockingDoor || isOutOfBounds) && (
            <div className="space-y-1 rounded-lg border border-rose-500/40 bg-rose-950/60 p-2.5 text-[11px] text-rose-200">
              <div className="flex items-center gap-1.5 font-semibold text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5" /> 배치 경고
              </div>
              {isBlockingDoor && <p>• 문 열림 반경과 겹쳐 문이 완전히 열리지 않습니다.</p>}
              {isColliding && <p>• 다른 가구와 공간이 겹쳐 있습니다.</p>}
              {isOutOfBounds && <p>• 공간 벽면 바깥으로 벗어났습니다.</p>}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">이름</label>
            <input
              type="text"
              value={selectedItem.name}
              onChange={(e) => updateItem(selectedItem.id, { name: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Exact Dimensions */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-slate-300">정밀 치수 입력 (cm)</div>
            <div className="grid grid-cols-3 gap-2">
              <NumField
                label="가로 (W)"
                value={selectedItem.width}
                min={10}
                max={1200}
                onChange={(v) => updateItem(selectedItem.id, { width: v }, true)}
              />
              <NumField
                label="세로 (D)"
                value={selectedItem.depth}
                min={10}
                max={1200}
                onChange={(v) => updateItem(selectedItem.id, { depth: v }, true)}
              />
              <NumField
                label="높이 (H)"
                value={selectedItem.height}
                min={5}
                max={500}
                onChange={(v) => updateItem(selectedItem.id, { height: v }, true)}
              />
            </div>
          </div>

          {/* Position & Elevation */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-slate-300">위치 및 바닥 높이 (cm)</div>
            <div className="grid grid-cols-3 gap-2">
              <NumField
                label="X 위치"
                value={Math.round(selectedItem.x)}
                onChange={(v) => updateItem(selectedItem.id, { x: v }, true)}
              />
              <NumField
                label="Z 위치"
                value={Math.round(selectedItem.z)}
                onChange={(v) => updateItem(selectedItem.id, { z: v }, true)}
              />
              <NumField
                label="띄움 (Y)"
                value={Math.round(selectedItem.elevation)}
                min={0}
                max={350}
                onChange={(v) => updateItem(selectedItem.id, { elevation: v }, true)}
              />
            </div>
          </div>

          {/* Rotation */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300">회전 각도</span>
              <span className="font-mono text-[11px] text-blue-400">{Math.round(selectedItem.rotation)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={Math.round(selectedItem.rotation)}
              onChange={(e) => updateItem(selectedItem.id, { rotation: Number(e.target.value) })}
              className="w-full accent-blue-500"
            />
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {[0, 90, 180, 270].map((deg) => (
                <button
                  key={deg}
                  onClick={() => updateItem(selectedItem.id, { rotation: deg }, true)}
                  className="rounded border border-slate-700 bg-slate-800 py-1 text-[11px] hover:bg-slate-700"
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>

          {/* Color */}
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2">
            <span className="text-[11px] text-slate-300">색상 변경</span>
            <input
              type="color"
              value={selectedItem.color}
              onChange={(e) => updateItem(selectedItem.id, { color: e.target.value }, true)}
              className="h-6 w-12 cursor-pointer rounded border border-slate-700 bg-transparent"
            />
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => updateItem(selectedItem.id, { rotation: selectedItem.rotation + 90 }, true)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-xs hover:bg-slate-700"
            >
              <RotateCw className="h-3.5 w-3.5" /> 90° 회전
            </button>
            <button
              onClick={() => duplicateItem(selectedItem.id)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-xs hover:bg-slate-700"
            >
              <Copy className="h-3.5 w-3.5" /> 복제
            </button>
            <button
              onClick={() => updateItem(selectedItem.id, { locked: !selectedItem.locked }, true)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 py-2 text-xs hover:bg-slate-700"
            >
              {selectedItem.locked ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5" />}
              {selectedItem.locked ? '잠금 해제' : '위치 잠금'}
            </button>
            <button
              onClick={() => stashItemToInventory(selectedItem.id)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 py-2 text-xs font-medium text-amber-200 hover:bg-amber-900/50"
            >
              <Archive className="h-3.5 w-3.5" /> 보유 보관함으로 회수 (재배치 대기)
            </button>
            <button
              onClick={() => removeItem(selectedItem.id)}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/60 py-2 text-xs text-rose-300 hover:bg-rose-900/70"
            >
              <Trash2 className="h-3.5 w-3.5" /> {rearrangeMode ? '보관함으로 빼기' : '영구 삭제'}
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
      <aside className="flex h-full w-72 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <DoorOpen className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-bold">{isWin ? '창문 설정' : '문 열림/닫힘 설정'}</span>
          </div>
          <button
            onClick={() => select(null)}
            className="text-[11px] text-slate-400 hover:text-white"
          >
            공간 설정
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
          {isBlocked && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/60 p-2.5 text-[11px] text-rose-200">
              <div className="flex items-center gap-1.5 font-semibold text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5" /> 문 열림 간섭 경고
              </div>
              <p className="mt-1">문 회전 반경 안에 가구가 배치되어 있습니다. 가구를 이동하거나 문 방향을 변경하세요.</p>
            </div>
          )}

          {/* Open / Close interactive control */}
          {!isWin && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-950/30 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-blue-300">문 열림 상태</span>
                <span className="font-mono text-xs text-white">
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
                className="w-full accent-blue-500"
              />
              <button
                onClick={() => toggleDoorOpen(selectedOpening.id)}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                {selectedOpening.openRatio > 0.1 ? (
                  <>
                    <DoorClosed className="h-3.5 w-3.5" /> 문 닫기
                  </>
                ) : (
                  <>
                    <DoorOpen className="h-3.5 w-3.5" /> 문 열기
                  </>
                )}
              </button>
            </div>
          )}

          {/* Type & Wall */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">종류</label>
              <select
                value={selectedOpening.type}
                onChange={(e) =>
                  updateOpening(selectedOpening.id, { type: e.target.value as DoorType }, true)
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"
              >
                <option value="single">여닫이문</option>
                <option value="double">양개문</option>
                <option value="sliding">미닫이문</option>
                <option value="folding">폴딩도어</option>
                <option value="window">창문</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">배치 벽면</label>
              <select
                value={selectedOpening.wall}
                onChange={(e) =>
                  updateOpening(selectedOpening.id, { wall: e.target.value as WallSide }, true)
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"
              >
                <option value="north">북쪽 벽 (상단)</option>
                <option value="south">남쪽 벽 (하단)</option>
                <option value="west">서쪽 벽 (좌측)</option>
                <option value="east">동쪽 벽 (우측)</option>
              </select>
            </div>
          </div>

          {/* Swing direction & Hinge */}
          {!isWin && selectedOpening.type !== 'sliding' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">열림 방향</label>
                <select
                  value={selectedOpening.swingDirection}
                  onChange={(e) =>
                    updateOpening(
                      selectedOpening.id,
                      { swingDirection: e.target.value as 'inward' | 'outward' },
                      true
                    )
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"
                >
                  <option value="inward">안쪽으로 열림</option>
                  <option value="outward">바깥쪽으로 열림</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">경첩 위치</label>
                <select
                  value={selectedOpening.hingeSide}
                  onChange={(e) =>
                    updateOpening(
                      selectedOpening.id,
                      { hingeSide: e.target.value as 'left' | 'right' },
                      true
                    )
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs"
                >
                  <option value="left">좌측 경첩</option>
                  <option value="right">우측 경첩</option>
                </select>
              </div>
            </div>
          )}

          {/* Dimensions */}
          <div className="grid grid-cols-2 gap-2">
            <NumField
              label="폭 (cm)"
              value={selectedOpening.width}
              min={40}
              max={450}
              onChange={(v) => updateOpening(selectedOpening.id, { width: v }, true)}
            />
            <NumField
              label="높이 (cm)"
              value={selectedOpening.height}
              min={40}
              max={room.height - 10}
              onChange={(v) => updateOpening(selectedOpening.id, { height: v }, true)}
            />
            <NumField
              label="벽면 위치 (cm)"
              value={Math.round(selectedOpening.offset)}
              onChange={(v) => updateOpening(selectedOpening.id, { offset: v }, true)}
            />
            {isWin ? (
              <NumField
                label="창턱 높이 (cm)"
                value={selectedOpening.sillHeight}
                min={0}
                max={200}
                onChange={(v) => updateOpening(selectedOpening.id, { sillHeight: v }, true)}
              />
            ) : (
              <NumField
                label="최대 각도 (°)"
                value={selectedOpening.maxOpenAngle}
                min={45}
                max={180}
                onChange={(v) => updateOpening(selectedOpening.id, { maxOpenAngle: v }, true)}
              />
            )}
          </div>

          <button
            onClick={() => removeOpening(selectedOpening.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/60 py-2 text-xs text-rose-300 hover:bg-rose-900/70"
          >
            <Trash2 className="h-3.5 w-3.5" /> {isWin ? '창문 삭제' : '문 삭제'}
          </button>
        </div>
      </aside>
    );
  }

  // ======================== ROOM SETTINGS INSPECTOR ========================
  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95 text-slate-100">
      <div className="flex items-center gap-2 border-b border-slate-800 px-3.5 py-3">
        <Home className="h-4 w-4 text-emerald-400" />
        <span className="text-xs font-bold">공간 치수 및 환경 설정</span>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
        <div>
          <label className="mb-1 block text-[11px] text-slate-400">공간 이름</label>
          <input
            type="text"
            value={room.name}
            onChange={(e) => updateRoom({ name: e.target.value }, false)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Room W x D x H */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">공간 치수 (cm)</span>
            <span className="text-[11px] text-emerald-400">
              {area.sqm}㎡ ({area.pyeong}평)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumField
              label="가로 폭 (W)"
              value={room.width}
              min={100}
              max={3000}
              onChange={(v) => updateRoom({ width: v }, true)}
            />
            <NumField
              label="세로 깊이 (D)"
              value={room.depth}
              min={100}
              max={3000}
              onChange={(v) => updateRoom({ depth: v }, true)}
            />
            <NumField
              label="천장 높이 (H)"
              value={room.height}
              min={180}
              max={800}
              onChange={(v) => updateRoom({ height: v }, true)}
            />
            <NumField
              label="벽 두께"
              value={room.wallThickness}
              min={5}
              max={50}
              onChange={(v) => updateRoom({ wallThickness: v }, true)}
            />
          </div>
        </div>

        {/* Custom Floor Shape (Apartment / Polygon) */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
              <Pentagon className="h-3.5 w-3.5 text-violet-400" />
              바닥 형상 (아파트·다각형)
            </span>
            <span className="text-[10px] text-slate-400">
              {room.polygon ? `꼭짓점 ${room.polygon.length}개` : '기본 사각형'}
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
                className="rounded-md border border-slate-700/80 bg-slate-900 py-1 text-[10px] font-medium text-slate-300 hover:border-violet-500/60 hover:bg-violet-600/20 hover:text-white"
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={toggleEditingFloorShape}
            className={`w-full rounded-lg border py-1.5 text-[11px] font-bold transition ${
              editingFloorShape
                ? 'border-violet-400 bg-violet-600 text-white shadow'
                : 'border-violet-500/40 bg-violet-950/40 text-violet-200 hover:bg-violet-900/50'
            }`}
          >
            {editingFloorShape ? '✓ 바닥 꼭짓점 편집 완료' : '바닥 모서리 직접 조작하기'}
          </button>

          {editingFloorShape && (
            <p className="mt-1.5 text-[10px] leading-relaxed text-violet-200/80">
              • 파란 점 드래그: 모서리 이동
              <br />• 초록 (+) 점 클릭: 벽 분할 · 점 추가
              <br />• 파란 점 우클릭: 꼭짓점 삭제
            </p>
          )}
        </div>

        {/* Floor & Wall colors */}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
            <span className="text-[11px] text-slate-300">바닥색</span>
            <input
              type="color"
              value={room.floorColor}
              onChange={(e) => updateRoom({ floorColor: e.target.value }, true)}
              className="h-5 w-8 cursor-pointer rounded bg-transparent"
            />
          </label>
          <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
            <span className="text-[11px] text-slate-300">벽면색</span>
            <input
              type="color"
              value={room.wallColor}
              onChange={(e) => updateRoom({ wallColor: e.target.value }, true)}
              className="h-5 w-8 cursor-pointer rounded bg-transparent"
            />
          </label>
        </div>

        {/* Placed items overview */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-300">
              배치된 가구 ({items.length})
            </span>
            {items.length > 0 && (
              <button
                onClick={clearRoom}
                className="text-[10px] text-rose-400 hover:text-rose-300"
              >
                전체 비우기
              </button>
            )}
          </div>
          <div className="max-h-48 space-y-1 overflow-y-auto pr-0.5">
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => select({ kind: 'item', id: item.id })}
                className="flex w-full items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-1.5 text-left hover:border-blue-500/50 hover:bg-slate-800"
              >
                <span className="truncate text-[11px] text-slate-200">{item.name}</span>
                <span className="ml-2 shrink-0 text-[10px] text-slate-500">
                  {formatLength(item.width, unit)}×{formatLength(item.depth, unit)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Doors overview */}
        <div>
          <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
            문 · 창문 ({openings.length})
          </div>
          <div className="space-y-1">
            {openings.map((op) => (
              <button
                key={op.id}
                onClick={() => select({ kind: 'opening', id: op.id })}
                className="flex w-full items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-1.5 text-left hover:border-amber-500/50 hover:bg-slate-800"
              >
                <span className="truncate text-[11px] text-slate-200">{op.name}</span>
                <span className="text-[10px] text-slate-500">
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

interface NumFieldProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (val: number) => void;
}

const NumField: React.FC<NumFieldProps> = ({ label, value, min, max, onChange }) => (
  <label className="block">
    <span className="text-[10px] text-slate-400">{label}</span>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      onChange={(e) => {
        const num = Number(e.target.value);
        if (!Number.isNaN(num)) onChange(num);
      }}
      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white focus:border-blue-500 focus:outline-none"
    />
  </label>
);
