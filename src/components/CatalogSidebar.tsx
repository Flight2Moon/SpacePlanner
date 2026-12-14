import React, { useMemo, useState } from 'react';
import { CATEGORY_META, FURNITURE_CATALOG } from '../data/catalog';
import { usePlannerStore } from '../store/usePlannerStore';
import { DoorType, ItemCategory } from '../types/space';
import { formatLength } from '../utils/geometry';
import { Search, Plus, DoorOpen, SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';

export const CatalogSidebar: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<ItemCategory>('desks');
  const [query, setQuery] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customW, setCustomW] = useState(120);
  const [customD, setCustomD] = useState(60);
  const [customH, setCustomH] = useState(75);
  const [customColor, setCustomColor] = useState('#60a5fa');

  const unit = usePlannerStore((s) => s.unit);
  const addItemFromCatalog = usePlannerStore((s) => s.addItemFromCatalog);
  const addCustomItem = usePlannerStore((s) => s.addCustomItem);
  const addOpening = usePlannerStore((s) => s.addOpening);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return FURNITURE_CATALOG.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.description?.toLowerCase().includes(q) ||
          item.tags?.some((t) => t.toLowerCase().includes(q))
      );
    }
    return FURNITURE_CATALOG.filter((item) => item.category === activeCategory);
  }, [activeCategory, query]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    addCustomItem({
      name: customName,
      width: Number(customW) || 100,
      depth: Number(customD) || 60,
      height: Number(customH) || 75,
      color: customColor,
    });
    setCustomName('');
  };

  const doorButtons: { type: DoorType; label: string }[] = [
    { type: 'single', label: '여닫이문' },
    { type: 'double', label: '양개문' },
    { type: 'sliding', label: '미닫이' },
    { type: 'folding', label: '폴딩도어' },
    { type: 'window', label: '창문' },
  ];

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-slate-800 bg-slate-900/95 text-slate-100">
      {/* Search & Optional Item Name */}
      <div className="space-y-2 border-b border-slate-800 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="책상, 의자, 소파, TV, 냉장고 검색..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <input
            type="text"
            value={placeName}
            onChange={(e) => setPlaceName(e.target.value)}
            placeholder="배치할 이름 입력 (비우면 책상 1, 의자 1...)"
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Doors & Windows quick add */}
      <div className="border-b border-slate-800 px-3 py-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
          <DoorOpen className="h-3.5 w-3.5 text-amber-400" />
          <span>문 · 창문 추가 (열림 반경 지원)</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {doorButtons.map((btn) => (
            <button
              key={btn.type}
              onClick={() => addOpening(btn.type)}
              className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] text-slate-200 transition hover:border-blue-500/60 hover:bg-blue-600/20 hover:text-white"
            >
              + {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom dimension item creator */}
      <div className="border-b border-slate-800 px-3 py-2">
        <button
          onClick={() => setShowCustomForm((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-medium text-blue-400 hover:text-blue-300"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            원하는 치수로 커스텀 가구 추가
          </span>
          {showCustomForm ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {showCustomForm && (
          <form onSubmit={handleAddCustom} className="mt-2.5 space-y-2 rounded-lg bg-slate-950/70 p-2.5 text-xs">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="이름 (비우면 커스텀 가구 1...)"
              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-slate-400">가로(cm)</span>
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={customW}
                  onChange={(e) => setCustomW(Number(e.target.value))}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">세로(cm)</span>
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={customD}
                  onChange={(e) => setCustomD(Number(e.target.value))}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-slate-400">높이(cm)</span>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={customH}
                  onChange={(e) => setCustomH(Number(e.target.value))}
                  className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2">
              <input
                type="color"
                value={customColor}
                onChange={(e) => setCustomColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border border-slate-700 bg-transparent"
              />
              <button
                type="submit"
                className="flex-1 rounded-md bg-blue-600 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
              >
                배치하기
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Category grid */}
      {!query && (
        <div className="grid grid-cols-2 gap-1 border-b border-slate-800 p-2">
          {CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-[11px] font-medium transition ${
                activeCategory === cat.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-800/60 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span>{cat.emoji}</span>
              <span className="truncate">{cat.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Catalog Items List */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {filteredItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">검색 결과가 없습니다.</p>
        ) : (
          filteredItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                addItemFromCatalog(item, { customName: placeName });
                if (placeName.trim()) setPlaceName('');
              }}
              className="group flex w-full items-center gap-2.5 rounded-xl border border-slate-800/90 bg-slate-950/60 p-2 text-left transition hover:border-blue-500/60 hover:bg-slate-800/80"
            >
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 shadow-inner"
                style={{ backgroundColor: item.color }}
              >
                <Plus className="h-4 w-4 text-slate-900 opacity-0 transition group-hover:opacity-100" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-slate-100">{item.name}</div>
                <div className="text-[10px] text-slate-400">
                  {formatLength(item.width, unit)} × {formatLength(item.depth, unit)} × H
                  {formatLength(item.height, unit)}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </aside>
  );
};
