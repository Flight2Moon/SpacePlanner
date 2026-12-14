import React, { useMemo, useState } from 'react';
import { CATEGORY_META, FURNITURE_CATALOG } from '../data/catalog';
import { usePlannerStore } from '../store/usePlannerStore';
import { DoorType, ItemCategory } from '../types/space';
import { formatLength } from '../utils/geometry';
import { SmartNumberInput } from './SmartNumberInput';
import { Search, Plus, DoorOpen, SlidersHorizontal, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

export const CatalogSidebar: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<ItemCategory>('decor');
  const [query, setQuery] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  const [customName, setCustomName] = useState('');
  const [customW, setCustomW] = useState(120);
  const [customD, setCustomD] = useState(60);
  const [customH, setCustomH] = useState(75);
  const [customColor, setCustomColor] = useState('#ffc8dd');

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
    <aside className="flex h-full w-76 shrink-0 flex-col border-r border-[#e6dccf] bg-[#fffdf9] text-[#3d352e]">
      {/* Search & Optional Item Name */}
      <div className="space-y-2 border-b border-[#efe7dc] bg-[#faf6f0]/70 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#a39484]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="PC, 책, 전자레인지, 냉장고, 러그 검색..."
            className="w-full rounded-2xl border border-[#e3d9cc] bg-white py-2 pl-9 pr-3 text-xs font-medium text-[#3d352e] placeholder:text-[#a89a8b] focus:border-[#ff8fab] focus:ring-2 focus:ring-[#ff8fab]/20 focus:outline-none"
          />
        </div>
        <div>
          <input
            type="text"
            value={placeName}
            onChange={(e) => setPlaceName(e.target.value)}
            placeholder="🏷️ 배치할 이름 (비우면 책상 1, 의자 1...)"
            className="w-full rounded-xl border border-[#e8dfd3] bg-white/85 px-2.5 py-1.5 text-[11px] text-[#3d352e] placeholder:text-[#a89a8b] focus:border-[#ff8fab] focus:outline-none"
          />
        </div>
      </div>

      {/* Doors & Windows quick add */}
      <div className="border-b border-[#efe7dc] px-3 py-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-[#7a6d60]">
          <DoorOpen className="h-3.5 w-3.5 text-[#e29578]" />
          <span>문 · 창문 배치</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {doorButtons.map((btn) => (
            <button
              key={btn.type}
              onClick={() => addOpening(btn.type)}
              className="rounded-xl border border-[#e6dccf] bg-[#faf6f0] px-2.5 py-1 text-[11px] font-semibold text-[#5c5046] transition hover:border-[#ff8fab] hover:bg-[#fff0f5] hover:text-[#d64572]"
            >
              + {btn.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom dimension item creator */}
      <div className="border-b border-[#efe7dc] px-3 py-2">
        <button
          onClick={() => setShowCustomForm((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-bold text-[#d64572] hover:text-[#b8325b]"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            내 맘대로 치수 맞춤 가구 만들기
          </span>
          {showCustomForm ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        {showCustomForm && (
          <form
            onSubmit={handleAddCustom}
            className="mt-2.5 space-y-2 rounded-2xl border border-[#f0e6da] bg-[#faf6f0] p-2.5 text-xs"
          >
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="이름 (비우면 커스텀 가구 1...)"
              className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3d352e] focus:border-[#ff8fab] focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <SmartNumberInput
                label="가로(cm)"
                value={customW}
                min={8}
                max={1200}
                onChange={(v) => setCustomW(v)}
              />
              <SmartNumberInput
                label="세로(cm)"
                value={customD}
                min={4}
                max={1200}
                onChange={(v) => setCustomD(v)}
              />
              <SmartNumberInput
                label="높이(cm)"
                value={customH}
                min={1}
                max={500}
                onChange={(v) => setCustomH(v)}
              />
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <input
                type="color"
                value={customColor}
                onChange={(e) => setCustomColor(e.target.value)}
                className="h-8 w-11 cursor-pointer rounded-lg border border-[#e3d9cc] bg-white p-0.5"
              />
              <button
                type="submit"
                className="flex-1 rounded-xl bg-gradient-to-r from-[#ff7597] to-[#ff9770] py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
              >
                방에 놓기
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Category Pill Tabs */}
      {!query && (
        <div className="grid grid-cols-2 gap-1.5 border-b border-[#efe7dc] bg-[#faf6f0]/50 p-2.5">
          {CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                activeCategory === cat.id
                  ? 'bg-gradient-to-r from-[#ff8fab] to-[#ffa69e] text-white shadow-xs'
                  : 'border border-[#ebe2d6] bg-white text-[#6e6053] hover:border-[#ffb5a7] hover:bg-[#fff7f9]'
              }`}
            >
              <span className="text-sm">{cat.emoji}</span>
              <span className="truncate">{cat.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Catalog Items List */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {filteredItems.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#9c8c7c]">찾으시는 소품·가구가 없어요.</p>
        ) : (
          filteredItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                addItemFromCatalog(item, { customName: placeName });
                if (placeName.trim()) setPlaceName('');
              }}
              className="group flex w-full items-center gap-2.5 rounded-2xl border border-[#ece3d8] bg-white p-2 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#ff8fab] hover:bg-[#fff9fb] hover:shadow-xs"
            >
              <div
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/10 shadow-inner"
                style={{ backgroundColor: item.color }}
              >
                {item.accentColor && (
                  <span
                    className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full border border-white/80"
                    style={{ backgroundColor: item.accentColor }}
                  />
                )}
                <Plus className="h-4 w-4 text-[#3d352e] opacity-0 transition group-hover:opacity-100" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="truncate text-xs font-bold text-[#3d352e]">{item.name}</span>
                  {item.stackable && (
                    <span
                      title="책상·선반·냉장고 위에 자동으로 올라갑니다"
                      className="shrink-0 rounded-full bg-[#fff0f5] px-1.5 py-0.2 text-[9px] font-bold text-[#e05780]"
                    >
                      <Sparkles className="inline h-2.5 w-2.5" /> 데코
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-medium text-[#8c7d6e]">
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
