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
import {
  Compass,
  Sun,
  Lightbulb,
  Wind,
  Play,
  Pause,
  Moon,
  Plus,
  X,
} from 'lucide-react';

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

  // Day-cycle timelapse animation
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
    <div className="absolute right-3 top-3 z-30 w-80 max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-900/95 text-xs text-slate-100 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sun className="h-4 w-4 text-amber-400" />
          <span className="font-bold text-white">채광 · 조명 · 바람 시뮬레이션</span>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-[72vh] space-y-3.5 overflow-y-auto p-3.5">
        {/* 1. Building Compass Direction */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Compass className="h-3.5 w-3.5 text-rose-400" />
              건물 방향 (도면 상단 벽 기준)
            </span>
            <span className="font-mono text-[11px] font-bold text-amber-300">
              {getCompassLabel(env.facingDeg)} · {Math.round(env.facingDeg)}°
            </span>
          </div>
          <div className="mb-2 grid grid-cols-3 gap-1">
            {FACING_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => updateEnvironment({ facingDeg: p.deg })}
                className={`rounded-md border py-1 text-[11px] font-medium transition ${
                  Math.abs(env.facingDeg - p.deg) < 5
                    ? 'border-amber-500 bg-amber-600/25 text-amber-200'
                    : 'border-slate-700/80 bg-slate-900 text-slate-400 hover:text-white'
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
            className="w-full accent-amber-400"
          />
        </div>

        {/* 2. Sunlight Simulation */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-amber-300">
              <Sun className="h-3.5 w-3.5" /> 창문 채광 (햇빛 유입)
            </span>
            <button
              onClick={() => {
                const next = !env.sunEnabled;
                updateEnvironment({ sunEnabled: next });
                if (!next) setPlayingSun(false);
              }}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                env.sunEnabled
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {env.sunEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {env.sunEnabled && (
            <div className="mt-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">
                  시간: <strong className="font-mono text-white">{formatHour(env.timeOfDay)}</strong>
                  {sunSim && (
                    <span className="ml-1.5 text-slate-500">
                      (고도 {Math.round(sunSim.altitudeDeg)}°)
                    </span>
                  )}
                </span>
                <button
                  onClick={() => setPlayingSun((p) => !p)}
                  className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] text-amber-300 hover:bg-slate-700"
                >
                  {playingSun ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {playingSun ? '일시정지' : '일조 재생'}
                </button>
              </div>
              <input
                type="range"
                min={6.5}
                max={18.8}
                step={0.1}
                value={env.timeOfDay}
                onChange={(e) => updateEnvironment({ timeOfDay: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['spring', '봄·가을'],
                    ['summer', '여름 (높음)'],
                    ['winter', '겨울 (깊음)'],
                  ] as [SeasonType, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => updateEnvironment({ season: id })}
                    className={`rounded-md border py-1 text-[10px] font-medium ${
                      env.season === id
                        ? 'border-amber-500/70 bg-amber-600/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. Interior Lighting Simulation */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-yellow-300">
              <Lightbulb className="h-3.5 w-3.5" /> 실내 조명 비침 ({lightCount}개)
            </span>
            <button
              onClick={() => updateEnvironment({ lightingEnabled: !env.lightingEnabled })}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                env.lightingEnabled
                  ? 'bg-yellow-400 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {env.lightingEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {env.lightingEnabled && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => updateEnvironment({ nightMode: !env.nightMode })}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  env.nightMode
                    ? 'border-indigo-400 bg-indigo-600/30 text-indigo-200'
                    : 'border-slate-700 bg-slate-800 text-slate-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                {env.nightMode ? '야간 모드 ON' : '야간 모드 OFF'}
              </button>

              <button
                onClick={quickAddCeilingLight}
                className="flex items-center gap-1 rounded-lg border border-yellow-500/40 bg-yellow-600/20 px-2.5 py-1 text-[11px] font-medium text-yellow-200 hover:bg-yellow-600/35"
              >
                <Plus className="h-3 w-3" /> 천장등 배치
              </button>
            </div>
          )}
        </div>

        {/* 4. Wind & Ventilation Simulation */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-sky-300">
              <Wind className="h-3.5 w-3.5" /> 바람 (환기·통풍 흐름)
            </span>
            <button
              onClick={() => updateEnvironment({ windEnabled: !env.windEnabled })}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                env.windEnabled
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {env.windEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {env.windEnabled && (
            <div className="mt-2.5 space-y-2">
              {windSim && (
                <div
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    windSim.status === 'cross'
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                      : windSim.status === 'single'
                      ? 'border-sky-500/40 bg-sky-950/40 text-sky-200'
                      : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                  }`}
                >
                  {windSim.statusLabel}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>외부 풍향: <strong className="text-sky-300">{getWindDirLabel(env.windFromDeg)}</strong></span>
                <span>풍속: <strong className="text-white">{env.windSpeed} m/s</strong></span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {WIND_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    onClick={() => updateEnvironment({ windFromDeg: p.deg })}
                    className={`rounded-md border py-1 text-[10px] font-medium ${
                      Math.abs(env.windFromDeg - p.deg) < 5
                        ? 'border-sky-400 bg-sky-600/25 text-sky-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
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
                className="w-full accent-sky-400"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
