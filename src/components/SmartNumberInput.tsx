import React, { useEffect, useState } from 'react';

interface SmartNumberInputProps {
  label?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  onChange: (val: number, commit: boolean) => void;
  className?: string;
}

/**
 * Numeric input that preserves the user's raw typing string while focused.
 * Fixes cursor jumping and premature min/max clamping when editing from the first digit.
 */
export const SmartNumberInput: React.FC<SmartNumberInputProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const clampValue = (n: number): number => {
    let res = n;
    if (min !== undefined) res = Math.max(min, res);
    if (max !== undefined) res = Math.min(max, res);
    return res;
  };

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || Number.isNaN(Number(trimmed))) {
      setDraft(String(value));
      return;
    }
    const clamped = clampValue(Number(trimmed));
    setDraft(String(clamped));
    if (clamped !== value) {
      onChange(clamped, true);
    }
  };

  return (
    <label className={`block ${className}`}>
      {label && (
        <span className="mb-1 block text-[11px] font-semibold text-[#7a6d60]">{label}</span>
      )}
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="decimal"
          value={focused ? draft : String(value)}
          onFocus={(e) => {
            setFocused(true);
            setDraft(String(value));
            // Allow convenient editing without forced clamping
            void e;
          }}
          onChange={(e) => {
            const raw = e.target.value;
            // Allow digits, optional leading minus, optional decimal point, or empty while typing
            if (!/^-?\d*\.?\d*$/.test(raw)) return;
            setDraft(raw);

            if (raw !== '' && raw !== '-' && raw !== '.') {
              const parsed = Number(raw);
              // Only live-preview if already within valid [min, max] bounds;
              // otherwise wait until user finishes typing or blurs!
              if (
                !Number.isNaN(parsed) &&
                (min === undefined || parsed >= min) &&
                (max === undefined || parsed <= max)
              ) {
                onChange(parsed, false);
              }
            }
          }}
          onBlur={() => {
            setFocused(false);
            commitDraft(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft(draft);
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'Escape') {
              setDraft(String(value));
              setFocused(false);
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              const base = Number.isNaN(Number(draft)) ? value : Number(draft);
              const next = clampValue(base + step);
              setDraft(String(next));
              onChange(next, true);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const base = Number.isNaN(Number(draft)) ? value : Number(draft);
              const next = clampValue(base - step);
              setDraft(String(next));
              onChange(next, true);
            }
          }}
          className="w-full rounded-xl border border-[#e3d9cc] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3d352e] shadow-2xs transition focus:border-[#ff8fab] focus:ring-2 focus:ring-[#ff8fab]/25 focus:outline-none"
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2 text-[10px] font-medium text-[#9c8e7e]">
            {suffix}
          </span>
        )}
      </div>
    </label>
  );
};
