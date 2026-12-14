import React, { useEffect, useMemo, useState } from 'react';
import { FURNITURE_CATALOG } from '../data/catalog';
import { usePlannerStore } from '../store/usePlannerStore';
import { SeasonType } from '../types/space';
import {
  computeSunSimulation,
  computeWindSimulation,
  formatHour,
  getCompassLabel,
  getWindDirLabel,
  isLightFixture,
} from '../utils/environmentSim';
import { Compass, Sun, Lightbulb, Wind, Play, Pause, Moon, Plus, X } from 'lucide-react';

interface EnvironmentPanelProps {
  open: boolean;
  onClose: () => void;
}

const FACING_PRESETS = [
  { label: '정남향', deg: 180 },
  { label: '남동향', deg: 135 },
  { label: '동향', deg: 90 },
  { label: '남서향', deg: 225 },
  { label: '서향', deg: 270 },
  { label: '북향', deg: 0 },
];

const WIND_PRESETS = [
  { label: '북풍', deg: 0 },
  { label: '동풍', deg: 90 },
  { label: '남풍', deg: 180 },
  { label: '서풍', deg: 270 },
];

export const EnvironmentPanel: React.FC<EnvironmentPanelProps> = ({ open, onClose }) => {
  const room = usePlannerStore((s) => s.room);
  const items = usePlannerStore((s) => s.items);
  const openings = usePlannerStore((s) => s.openings);
  const env = usePlannerStore((s) => s.environment);
  const updateEnvironment = usePlannerStore((s) => s.updateEnvironment);
  const addItemFromCatalog = usePlannerStore((s) => s.addItemFromCatalog);

  const [playingSun, setPlayingSun] = useState(false);

  useEffect(() => {
    if (!playingSun || !env.sunEnabled) return;
    const timer = setInterval(() => {
      const cur = usePlannerStore.getState().environment.timeOfDay;
      const next = cur >= 18.8 ? 6.5 : +(cur + 0.15).toFixed(2);
      updateEnvironment({ timeOfDay: next });
    }, 120);
    return () => clearInterval(timer);
  }, [playingSun, env.sunEnabled, updateEnvironment]);

  const lightCount = useMemo(() => items.filter(isLightFixture).length, [items]);
  const sunSim = useMemo(
    () => (env.sunEnabled ? computeSunSimulation(room, openings, env) : null),
    [room, openings, env]
  );
  const windSim = useMemo(
    () => (env.windEnabled ? computeWindSimulation(room, items, openings, env) : null),
    [room, items, openings, env]
  );

  if (!open) return null;

  const quickAddCeilingLight = () => {
    const cat = FURNITURE_CATALOG.find((c) => c.id === 'ceiling-light');
    if (cat) {
      addItemFromCatalog(cat);
      if (!env.lightingEnabled) updateEnvironment({ lightingEnabled: true });
    }
  };

  return (
    <div className="absolute right-3 top-3 z-30 w-80 max-w-[calc(100vw-24px)] overflow-hidden rounded-3xl border border-[#e6dccf] bg-[#fffdf9]/96 text-xs text-[#3d352e] shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between border-b border-[#efe7dc] bg-[#faf6f0] px-4 py-3">
        <div className="flex items-center gap-2">
          <Sun className="h-4 w-4 text-[#f4a261]" />
          <span className="font-extrabold">햇살 · 무드 조명 · 바람</span>
        </div>
        <button
          onClick={onClose}
          className="rounded-xl p-1 text-[#8c7d6e] hover:bg-[#efe7dc] hover:text-[#3d352e]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[72vh] space-y-3 overflow-y-auto p-3.5">
        {/* 1. Building Compass Direction */}
        <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[#5c5046]">
              <Compass className="h-3.5 w-3.5 text-[#e05780]" />
              방 방향 (상단 벽 기준)
            </span>
            <span className="font-mono text-[11px] font-bold text-[#d97706]">
              {getCompassLabel(env.facingDeg)} · {Math.round(env.facingDeg)}°
            </span>
          </div>
          <div className="mb-2 grid grid-cols-3 gap-1">
            {FACING_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => updateEnvironment({ facingDeg: p.deg })}
                className={`rounded-lg border py-1 text-[11px] font-semibold transition ${
                  Math.abs(env.facingDeg - p.deg) < 5
                    ? 'border-[#f4a261] bg-[#fff3e0] text-[#c86d25]'
                    : 'border-[#e3d9cc] bg-white text-[#6e6053] hover:border-[#f4a261]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={359}
            value={Math.round(env.facingDeg)}
            onChange={(e) => updateEnvironment({ facingDeg: Number(e.target.value) })}
            className="w-full accent-[#f4a261]"
          />
        </div>

        {/* 2. Sunlight Simulation */}
        <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[#c86d25]">
              <Sun className="h-3.5 w-3.5" /> 창문 햇살 비침
            </span>
            <button
              onClick={() => {
                const next = !env.sunEnabled;
                updateEnvironment({ sunEnabled: next });
                if (!next) setPlayingSun(false);
              }}
              className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold transition ${
                env.sunEnabled
                  ? 'bg-[#f4a261] text-white'
                  : 'border border-[#e3d9cc] bg-white text-[#8c7d6e]'
              }`}
            >
              {env.sunEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {env.sunEnabled && (
            <div className="mt-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#6e6053]">
                  시간: <strong className="font-mono text-[#3d352e]">{formatHour(env.timeOfDay)}</strong>
                  {sunSim && (
                    <span className="ml-1 text-[#9c8c7c]">
                      ({Math.round(sunSim.altitudeDeg)}°)
                    </span>
                  )}
                </span>
                <button
                  onClick={() => setPlayingSun((p) => !p)}
                  className="flex items-center gap-1 rounded-lg border border-[#e3d9cc] bg-white px-2 py-0.5 text-[10px] font-bold text-[#c86d25] hover:bg-[#fff6eb]"
                >
                  {playingSun ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {playingSun ? '일시정지' : '햇살 재생'}
                </button>
              </div>
              <input
                type="range"
                min={6.5}
                max={18.8}
                step={0.1}
                value={env.timeOfDay}
                onChange={(e) => updateEnvironment({ timeOfDay: Number(e.target.value) })}
                className="w-full accent-[#f4a261]"
              />
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['spring', '봄·가을'],
                    ['summer', '여름'],
                    ['winter', '겨울'],
                  ] as [SeasonType, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => updateEnvironment({ season: id })}
                    className={`rounded-lg border py-1 text-[10px] font-semibold ${
                      env.season === id
                        ? 'border-[#f4a261] bg-[#fff3e0] text-[#c86d25]'
                        : 'border-[#e3d9cc] bg-white text-[#6e6053]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. Interior Mood Lighting */}
        <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[#b45309]">
              <Lightbulb className="h-3.5 w-3.5" /> 무드 조명 · 네온 ({lightCount}개)
            </span>
            <button
              onClick={() => updateEnvironment({ lightingEnabled: !env.lightingEnabled })}
              className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold transition ${
                env.lightingEnabled
                  ? 'bg-[#ff8fab] text-white'
                  : 'border border-[#e3d9cc] bg-white text-[#8c7d6e]'
              }`}
            >
              {env.lightingEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {env.lightingEnabled && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
              <button
                onClick={() => updateEnvironment({ nightMode: !env.nightMode })}
                className={`flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
                  env.nightMode
                    ? 'border-[#6d28d9] bg-[#2e2547] text-[#ede9fe]'
                    : 'border-[#e3d9cc] bg-white text-[#5c5046]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                {env.nightMode ? '밤 무드 ON' : '밤 무드 켜기'}
              </button>

              <button
                onClick={quickAddCeilingLight}
                className="flex items-center gap-1 rounded-xl border border-[#f4a261]/50 bg-[#fff6eb] px-2.5 py-1 text-[11px] font-bold text-[#b45309] hover:bg-[#ffedd5]"
              >
                <Plus className="h-3 w-3" /> 천장등 추가
              </button>
            </div>
          )}
        </div>

        {/* 4. Wind & Ventilation */}
        <div className="rounded-2xl border border-[#efe7dc] bg-[#faf6f0] p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-bold text-[#2b6cb0]">
              <Wind className="h-3.5 w-3.5" /> 산들바람 · 통풍 흐름
            </span>
            <button
              onClick={() => updateEnvironment({ windEnabled: !env.windEnabled })}
              className={`rounded-full px-3 py-0.5 text-[11px] font-extrabold transition ${
                env.windEnabled
                  ? 'bg-[#4ea8de] text-white'
                  : 'border border-[#e3d9cc] bg-white text-[#8c7d6e]'
              }`}
            >
              {env.windEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {env.windEnabled && (
            <div className="mt-2.5 space-y-2">
              {windSim && (
                <div
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                    windSim.status === 'cross'
                      ? 'border-[#52b788] bg-[#eefbf2] text-[#1b6b46]'
                      : windSim.status === 'single'
                      ? 'border-[#90cdf4] bg-[#f0f8ff] text-[#2b6cb0]'
                      : 'border-[#f8a5b8] bg-[#fff0f3] text-[#b8325b]'
                  }`}
                >
                  {windSim.statusLabel}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-[#6e6053]">
                <span>풍향: <strong className="text-[#2b6cb0]">{getWindDirLabel(env.windFromDeg)}</strong></span>
                <span>풍속: <strong className="text-[#3d352e]">{env.windSpeed} m/s</strong></span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {WIND_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    onClick={() => updateEnvironment({ windFromDeg: p.deg })}
                    className={`rounded-lg border py-1 text-[10px] font-semibold ${
                      Math.abs(env.windFromDeg - p.deg) < 5
                        ? 'border-[#4ea8de] bg-[#e6f4ff] text-[#2b6cb0]'
                        : 'border-[#e3d9cc] bg-white text-[#6e6053]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <input
                type="range"
                min={1}
                max={10}
                value={env.windSpeed}
                onChange={(e) => updateEnvironment({ windSpeed: Number(e.target.value) })}
                className="w-full accent-[#4ea8de]"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
