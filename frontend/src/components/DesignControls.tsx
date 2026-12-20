import React, { useState } from 'react';
import { RotateCcw, AlignLeft, AlignCenter, AlignRight, AlignJustify, ChevronDown } from 'lucide-react';

export function SimpleColorControl({
  label,
  value,
  defaultValue = '',
  disabled = false,
  onChange,
  compact = false,
}: {
  label: string;
  value?: string;
  defaultValue?: string;
  disabled?: boolean;
  onChange: (val: string) => void;
  compact?: boolean;
}) {
  const effective = value ?? '';
  const pickerHex = /^#[0-9a-f]{6}$/i.test(effective)
    ? effective
    : /^#[0-9a-f]{6}$/i.test(defaultValue)
    ? defaultValue
    : '#123D64';
  const canReset = defaultValue ? effective.toLowerCase() !== defaultValue.toLowerCase() && effective !== '' : Boolean(effective);

  return (
    <div className={compact ? '' : 'rounded-xl border border-slate-200 bg-white p-2.5'}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="text-[11px] font-semibold text-slate-700 truncate">{label}</label>
        {canReset && !disabled && (
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0088C8] hover:text-rose-600 shrink-0"
            title={defaultValue ? `Reset to default (${defaultValue})` : 'Reset to default'}
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 px-2 py-1">
        <input
          type="color"
          disabled={disabled}
          value={pickerHex}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0 shrink-0"
          aria-label={`${label} picker`}
        />
        <input
          type="text"
          disabled={disabled}
          value={effective}
          onChange={(e) => onChange(e.target.value)}
          placeholder={defaultValue || 'Default'}
          aria-label={`${label} HEX`}
          className="w-full min-w-0 bg-transparent text-[11px] font-mono text-slate-800 uppercase focus:outline-none"
        />
        <span className="text-[9px] font-mono font-semibold text-slate-500 bg-white border border-slate-200 rounded px-1 py-0.5 shrink-0">
          {/^#[0-9a-f]{3,8}$/i.test(effective) ? effective.toUpperCase() : defaultValue || 'AUTO'}
        </span>
      </div>
    </div>
  );
}

export function SimpleSliderControl({
  label,
  value,
  defaultValue = '',
  min = 0,
  max = 100,
  step = 1,
  unit = 'px',
  disabled = false,
  placeholder = 'Auto',
  onChange,
  compact = false,
}: {
  label: string;
  value?: string;
  defaultValue?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  placeholder?: string;
  onChange: (val: string) => void;
  compact?: boolean;
}) {
  const effective = value ?? '';
  const match = String(effective || defaultValue).match(/^-?\d+(\.\d+)?/);
  const numVal = match ? Math.max(min, Math.min(max, Number(match[0]))) : min;
  const canReset = defaultValue ? effective !== defaultValue && effective !== '' : Boolean(effective);

  return (
    <div className={compact ? '' : 'rounded-xl border border-slate-200 bg-white p-2.5'}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="text-[11px] font-semibold text-slate-700 truncate">{label}</label>
        {canReset && !disabled && (
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0088C8] hover:text-rose-600 shrink-0"
            title="Reset to default"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          value={numVal}
          onChange={(e) => onChange(unit ? `${e.target.value}${unit}` : String(e.target.value))}
          className="flex-1 min-w-0 accent-[#0088C8] cursor-pointer"
          aria-label={`${label} slider`}
        />
        <input
          type="text"
          disabled={disabled}
          value={effective}
          onChange={(e) => onChange(e.target.value)}
          placeholder={defaultValue || placeholder}
          aria-label={`${label} value`}
          className="w-16 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-center text-[11px] font-mono text-slate-800 focus:border-[#0088C8] focus:bg-white focus:outline-none"
        />
      </div>
    </div>
  );
}

export function SimpleTextInputControl({
  label,
  value,
  defaultValue = '',
  placeholder = '',
  disabled = false,
  onChange,
}: {
  label: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  disabled?: boolean;
  onChange: (val: string) => void;
}) {
  const effective = value ?? '';
  const canReset = defaultValue ? effective !== defaultValue && effective !== '' : Boolean(effective);

  return (
    <div>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="text-[11px] font-semibold text-slate-700 truncate">{label}</label>
        {canReset && !disabled && (
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0088C8] hover:text-rose-600 shrink-0"
            title="Reset to default"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        )}
      </div>
      <input
        type="text"
        disabled={disabled}
        value={effective}
        onChange={(e) => onChange(e.target.value)}
        placeholder={defaultValue || placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-mono text-slate-800 focus:border-[#0088C8] focus:outline-none"
      />
    </div>
  );
}

export function AlignButtonsControl({
  label = 'Text Alignment',
  value,
  defaultValue = '',
  includeJustify = true,
  disabled = false,
  onChange,
}: {
  label?: string;
  value?: string;
  defaultValue?: string;
  includeJustify?: boolean;
  disabled?: boolean;
  onChange: (val: string) => void;
}) {
  const effective = value || '';
  const canReset = defaultValue ? effective !== defaultValue && effective !== '' : Boolean(effective);
  const options: [string, React.ComponentType<any>, string][] = [
    ['left', AlignLeft, 'Left'],
    ['center', AlignCenter, 'Center'],
    ['right', AlignRight, 'Right'],
  ];
  if (includeJustify) options.push(['justify', AlignJustify, 'Justify']);

  return (
    <div>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="text-[11px] font-semibold text-slate-700">{label}</label>
        {canReset && !disabled && (
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0088C8] hover:text-rose-600"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        )}
      </div>
      <div className={`grid gap-1 ${includeJustify ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {options.map(([id, Icon, lbl]) => (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(id)}
            className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold transition ${
              effective === id
                ? 'border-[#0088C8] bg-[#DDF3FF] text-[#123D64]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
            title={lbl}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function SimpleSectionCard({
  title,
  icon: Icon,
  badge,
  defaultOpen = false,
  onResetAll,
  hasReset = false,
  children,
}: {
  title: string;
  icon: any;
  badge?: string;
  defaultOpen?: boolean;
  onResetAll?: () => void;
  hasReset?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between bg-slate-50/80 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex flex-1 items-center gap-1.5 text-left text-[11px] font-bold text-[#123D64]"
        >
          <Icon className="h-3.5 w-3.5 text-[#0088C8] shrink-0" />
          <span className="truncate">{title}</span>
          {badge && (
            <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
              {badge}
            </span>
          )}
          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 ml-auto transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {hasReset && onResetAll && (
          <button
            type="button"
            onClick={onResetAll}
            className="ml-2 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-50 shrink-0"
            title="Reset all settings in this group"
          >
            <RotateCcw className="h-2.5 w-2.5" /> Reset
          </button>
        )}
      </div>
      {open && <div className="p-3 border-t border-slate-200/80 space-y-3">{children}</div>}
    </div>
  );
}
