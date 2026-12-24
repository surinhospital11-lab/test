import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  EyeOff,
  RotateCcw,
} from 'lucide-react';
import {
  ACCENT_SWATCHES,
  clampFontSize,
  ColorMode,
  DiffIndicatorMode,
  DisplaySettings,
  HEX_COLOR_PATTERN,
  maskEmail,
  maskPhone,
  ModeAppearance,
  MotionPreference,
  THEME_PRESETS,
  ThemePresetId,
} from '../utils/displaySettings';

interface DisplaySettingsViewProps {
  settings: DisplaySettings;
  resolvedColorMode: 'light' | 'dark';
  onUpdateSettings: (patch: Partial<DisplaySettings>) => void;
  onUpdateAppearance: (
    mode: 'light' | 'dark',
    patch: Partial<ModeAppearance>
  ) => void;
  onApplyPreset: (
    presetId: Exclude<ThemePresetId, 'custom'>,
    targetMode?: 'light' | 'dark'
  ) => void;
  onResetSettings: () => void;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const COLOR_MODE_OPTIONS: { id: ColorMode; label: string }[] = [
  { id: 'system', label: 'ตามระบบ' },
  { id: 'light', label: 'สว่าง' },
  { id: 'dark', label: 'มืด' },
];

const MOTION_OPTIONS: { id: MotionPreference; label: string }[] = [
  { id: 'system', label: 'ระบบ' },
  { id: 'on', label: 'เปิด' },
  { id: 'off', label: 'ปิด' },
];

const DIFF_OPTIONS: { id: DiffIndicatorMode; label: string }[] = [
  { id: 'color', label: 'สี' },
  { id: 'signs', label: '+/-' },
];

function MiniModePreview({ mode, accent }: { mode: ColorMode; accent: string }) {
  if (mode === 'system') {
    return (
      <div className="w-full h-full flex overflow-hidden rounded-[7px]">
        <div className="w-1/2 h-full bg-[#F8FAFC] p-1.5 flex flex-col gap-1 border-r border-slate-200/80">
          <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-3/4 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-5/6 rounded bg-slate-300/80" />
        </div>
        <div className="w-1/2 h-full bg-[#0F172A] p-1.5 flex flex-col gap-1">
          <div className="w-1.5 h-1.5 rounded-full bg-slate-600" />
          <div className="h-1 w-full rounded bg-slate-700" />
          <div className="h-1 w-3/4 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-5/6 rounded bg-slate-600" />
        </div>
      </div>
    );
  }

  const isDark = mode === 'dark';
  return (
    <div
      className={`w-full h-full p-1.5 flex flex-col gap-1 rounded-[7px] ${
        isDark ? 'bg-[#0F172A]' : 'bg-[#FCFCFC]'
      }`}
    >
      <div
        className={`w-1.5 h-1.5 rounded-full ${
          isDark ? 'bg-slate-600' : 'bg-slate-300'
        }`}
      />
      <div
        className={`h-1 w-2/3 rounded ${
          isDark ? 'bg-slate-700' : 'bg-slate-200'
        }`}
      />
      <div
        className="h-1 w-4/5 rounded"
        style={{ backgroundColor: accent }}
      />
      <div
        className={`h-1 w-1/2 rounded ${
          isDark ? 'bg-slate-600' : 'bg-slate-300'
        }`}
      />
    </div>
  );
}

interface HexInputControlProps {
  value: string;
  label: string;
  onChange: (nextHex: string) => void;
}

const HexInputControl: React.FC<HexInputControlProps> = ({
  value,
  label,
  onChange,
}) => {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleTextChange = (raw: string) => {
    const cleaned = raw.startsWith('#') ? raw : `#${raw}`;
    setDraft(cleaned.toUpperCase().slice(0, 7));
    if (HEX_COLOR_PATTERN.test(cleaned)) {
      onChange(cleaned.toUpperCase());
    }
  };

  const handleBlur = () => {
    if (!HEX_COLOR_PATTERN.test(draft)) {
      setDraft(value);
    }
  };

  return (
    <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
      <label
        className="relative w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 overflow-hidden cursor-pointer shrink-0"
        style={{ backgroundColor: value }}
        title={`เลือกสี${label}`}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          aria-label={`เลือกสี${label}`}
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        />
      </label>
      <input
        type="text"
        value={draft}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        aria-label={`รหัสสี${label}`}
        maxLength={7}
        className="w-[74px] bg-transparent text-xs font-mono-num font-medium text-slate-800 dark:text-slate-100 focus:outline-none uppercase"
      />
    </div>
  );
};

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slate-400 ${
      checked ? 'btn-accent' : 'bg-slate-200 dark:bg-slate-700'
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const DisplaySettingsView: React.FC<DisplaySettingsViewProps> = ({
  settings,
  resolvedColorMode,
  onUpdateSettings,
  onUpdateAppearance,
  onApplyPreset,
  onResetSettings,
  showToast,
}) => {
  const [advancedOpen, setAdvancedOpen] = useState(true);
  const [editingMode, setEditingMode] = useState<'light' | 'dark'>(
    resolvedColorMode
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!settings.separateLightDark) {
      setEditingMode(resolvedColorMode);
    }
  }, [resolvedColorMode, settings.separateLightDark]);

  const targetMode = settings.separateLightDark ? editingMode : resolvedColorMode;
  const current = settings[targetMode];

  const matchingAccent = ACCENT_SWATCHES.find(
    (s) => s.value.toUpperCase() === current.accent.toUpperCase()
  );

  const handleCopyConfig = async () => {
    try {
      const payload = JSON.stringify(settings, null, 2);
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      showToast('success', 'คัดลอกการตั้งค่าการแสดงผลแล้ว');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('error', 'ไม่สามารถคัดลอกการตั้งค่าได้');
    }
  };

  const handleAccentSelect = (value: string) => {
    if (value === '__custom__') {
      onUpdateAppearance(targetMode, { preset: 'custom' });
      return;
    }
    onUpdateAppearance(targetMode, {
      preset: 'custom',
      accent: value.toUpperCase(),
    });
  };

  const handleUiFontChange = (raw: string) => {
    if (raw === '') return;
    const next = clampFontSize(raw, 12, 20, current.uiFontSize);
    onUpdateAppearance(targetMode, { uiFontSize: next });
  };

  const handleMonoFontChange = (raw: string) => {
    if (raw === '') return;
    const next = clampFontSize(raw, 10, 18, current.monoFontSize);
    onUpdateAppearance(targetMode, { monoFontSize: next });
  };

  const sampleEmail = maskEmail('surin.hospital11@gmail.com', settings.privacyMode);
  const samplePhone = maskPhone('081-234-5678', settings.privacyMode);

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          การแสดงผล
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          เลือกสีและฟอนต์ที่แสดงในแอป การตั้งค่าจะบันทึกไว้ในอุปกรณ์นี้โดยอัตโนมัติ
        </p>
      </div>

      {/* Main Card: รูปแบบการแสดงผล */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            รูปแบบการแสดงผล
          </h2>
          {settings.separateLightDark && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setEditingMode('light')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  editingMode === 'light'
                    ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                แก้ไขโหมดสว่าง
              </button>
              <button
                type="button"
                onClick={() => setEditingMode('dark')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  editingMode === 'dark'
                    ? 'bg-white dark:bg-slate-900 text-accent shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                แก้ไขโหมดมืด
              </button>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 px-5 sm:px-6">
          {/* Row 1: โหมดสี */}
          <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                โหมดสี
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ใช้โหมดสว่างหรือโหมดมืด หรือปรับตามการตั้งค่าระบบของคุณ
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {COLOR_MODE_OPTIONS.map((opt) => {
                const selected = settings.colorMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ colorMode: opt.id })}
                    title={opt.label}
                    aria-label={opt.label}
                    aria-pressed={selected}
                    className={`group flex flex-col items-center gap-1 focus:outline-none`}
                  >
                    <span
                      className={`w-[72px] h-[46px] p-0.5 rounded-[10px] border-2 transition-colors ${
                        selected
                          ? 'border-accent'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                      }`}
                    >
                      <MiniModePreview mode={opt.id} accent={current.accent} />
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        selected
                          ? 'text-accent'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: โหมดคอนทราสต์สูง */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                โหมดคอนทราสต์สูง
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ทำให้มองเห็นข้อความ ไอคอน และตัวควบคุมที่มีสีจางได้ง่ายขึ้น
              </div>
            </div>
            <select
              value={settings.highContrast ? 'on' : 'off'}
              onChange={(e) =>
                onUpdateSettings({ highContrast: e.target.value === 'on' })
              }
              aria-label="โหมดคอนทราสต์สูง"
              className="px-3.5 py-1.5 text-sm font-medium rounded-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-accent shrink-0"
            >
              <option value="off">ปิด</option>
              <option value="on">เปิด</option>
            </select>
          </div>

          {/* Row 3: ธีม */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                ธีม
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                เริ่มจากธีมสำเร็จรูป แล้วปรับสีและแบบอักษรตามต้องการ
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onResetSettings();
                  showToast('success', 'คืนค่าการแสดงผลเริ่มต้นแล้ว');
                }}
                title="คืนค่าเริ่มต้น"
                aria-label="คืนค่าเริ่มต้น"
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleCopyConfig()}
                title="คัดลอกการตั้งค่าธีม"
                aria-label="คัดลอกการตั้งค่าธีม"
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <select
                value={current.preset}
                onChange={(e) => {
                  const val = e.target.value as ThemePresetId;
                  if (val !== 'custom') {
                    onApplyPreset(val, targetMode);
                  }
                }}
                aria-label="เลือกธีมสำเร็จรูป"
                className="px-3.5 py-1.5 text-sm font-medium rounded-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-accent"
              >
                {THEME_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                {current.preset === 'custom' && (
                  <option value="custom">กำหนดเอง</option>
                )}
              </select>
            </div>
          </div>

          {/* Row 4: สีหลัก */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                สีหลัก
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                กำหนดสีสำหรับส่วนที่ไฮไลต์และตัวควบคุมที่เลือก
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label
                className="relative w-6 h-6 rounded-full border border-slate-300 dark:border-slate-600 overflow-hidden cursor-pointer shrink-0"
                style={{ backgroundColor: current.accent }}
                title="เลือกสีหลักแบบกำหนดเอง"
              >
                <input
                  type="color"
                  value={current.accent}
                  onChange={(e) =>
                    onUpdateAppearance(targetMode, {
                      preset: 'custom',
                      accent: e.target.value.toUpperCase(),
                    })
                  }
                  aria-label="เลือกสีหลักแบบกำหนดเอง"
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </label>
              <select
                value={matchingAccent ? matchingAccent.value : '__custom__'}
                onChange={(e) => handleAccentSelect(e.target.value)}
                aria-label="เลือกสีหลัก"
                className="px-3.5 py-1.5 text-sm font-medium rounded-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-accent"
              >
                {ACCENT_SWATCHES.map((sw) => (
                  <option key={sw.value} value={sw.value}>
                    {sw.label}
                  </option>
                ))}
                {!matchingAccent && (
                  <option value="__custom__">กำหนดเอง ({current.accent})</option>
                )}
              </select>
            </div>
          </div>

          {/* Row 5: พื้นหลัง */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                พื้นหลัง
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ตั้งค่าสีพื้นหลังของคอนเทนต์ในแอป
              </div>
            </div>
            <HexInputControl
              value={current.background}
              label="พื้นหลัง"
              onChange={(hex) =>
                onUpdateAppearance(targetMode, {
                  preset: 'custom',
                  background: hex,
                })
              }
            />
          </div>

          {/* Row 6: พื้นหน้า */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                พื้นหน้า
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                เลือกสีข้อความหลัก
              </div>
            </div>
            <HexInputControl
              value={current.foreground}
              label="พื้นหน้า"
              onChange={(hex) =>
                onUpdateAppearance(targetMode, {
                  preset: 'custom',
                  foreground: hex,
                })
              }
            />
          </div>
        </div>
      </section>

      {/* Collapsible Toggle: การตั้งค่าขั้นสูง */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setAdvancedOpen((prev) => !prev)}
          aria-expanded={advancedOpen}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <span>การตั้งค่าขั้นสูง</span>
          {advancedOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {advancedOpen && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 px-5 sm:px-6">
            {/* Row A: ขนาดแบบอักษร UI */}
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  ขนาดแบบอักษร UI
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ปรับขนาดแบบอักษรพื้นฐานที่ใช้ในแอป (12–20 px)
                </div>
              </div>
              <div className="inline-flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  min={12}
                  max={20}
                  step={1}
                  value={current.uiFontSize}
                  onChange={(e) => handleUiFontChange(e.target.value)}
                  aria-label="ขนาดแบบอักษร UI"
                  className="w-20 px-3 py-1.5 text-sm font-mono-num text-right bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400 w-5">
                  px
                </span>
              </div>
            </div>

            {/* Row B: ขนาดแบบอักษรสำหรับตัวเลข/โค้ด */}
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  ขนาดแบบอักษรสำหรับโค้ดและตัวเลข
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ปรับขนาดแบบอักษรพื้นฐานสำหรับรหัสเครื่อง สูตร และข้อมูลเชิงเทคนิค (10–18 px)
                </div>
              </div>
              <div className="inline-flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  min={10}
                  max={18}
                  step={1}
                  value={current.monoFontSize}
                  onChange={(e) => handleMonoFontChange(e.target.value)}
                  aria-label="ขนาดแบบอักษรสำหรับโค้ดและตัวเลข"
                  className="w-20 px-3 py-1.5 text-sm font-mono-num text-right bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-accent"
                />
                <span className="text-xs text-slate-500 dark:text-slate-400 w-5">
                  px
                </span>
              </div>
            </div>

            {/* Row C: ลดการเคลื่อนไหว */}
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  ลดการเคลื่อนไหว
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ลดแอนิเมชันหรือใช้ตามระบบ
                </div>
              </div>
              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                {MOTION_OPTIONS.map((opt) => {
                  const active = settings.reduceMotion === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ reduceMotion: opt.id })}
                      className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row D: แยกการตั้งค่าโหมดสว่างและโหมดมืด */}
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  แยกการตั้งค่าโหมดสว่างและโหมดมืด
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  เลือกธีม สี และแบบอักษรสำหรับแต่ละโหมดแยกจากกัน
                </div>
              </div>
              <ToggleSwitch
                checked={settings.separateLightDark}
                onChange={(next) => onUpdateSettings({ separateLightDark: next })}
                ariaLabel="แยกการตั้งค่าโหมดสว่างและโหมดมืด"
              />
            </div>

            {/* Row E: โหมดความเป็นส่วนตัว (ซ่อนข้อมูลอ่อนไหว) */}
            <div className="py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <span>โหมดความเป็นส่วนตัว</span>
                  {settings.privacyMode && (
                    <EyeOff className="w-3.5 h-3.5 text-accent shrink-0" />
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  ปกปิดอีเมล ชื่อผู้ใช้ และเบอร์โทรศัพท์บนหน้าจอเมื่อต้องแชร์หน้าจอหรือนำเสนอ
                </div>
              </div>
              <ToggleSwitch
                checked={settings.privacyMode}
                onChange={(next) => onUpdateSettings({ privacyMode: next })}
                ariaLabel="โหมดความเป็นส่วนตัว"
              />
            </div>

            {/* Row F: เครื่องหมายแสดงความแตกต่าง */}
            <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  เครื่องหมายแสดงความแตกต่าง
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  แสดงการเปลี่ยนแปลงด้วยสีหรือเครื่องหมาย +/- (ช่วยแยกแยะสำหรับผู้มีปัญหาการมองเห็นสี)
                </div>
              </div>
              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                {DIFF_OPTIONS.map((opt) => {
                  const active = settings.diffIndicator === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ diffIndicator: opt.id })}
                      className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Preview Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          ตัวอย่างการแสดงผลจริง
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-sm font-medium">
              เครื่องกำเนิดไฟฟ้าสำรอง · โรงพยาบาลสุรินทร์
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                GEN-01 · 420 L (84%)
              </code>
              <span className="font-mono-num">
                {sampleEmail} · {samplePhone}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                settings.diffIndicator === 'signs'
                  ? 'border border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {settings.diffIndicator === 'signs' ? '+8%' : 'ปกติ'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                settings.diffIndicator === 'signs'
                  ? 'border border-rose-600 text-rose-700 dark:text-rose-400'
                  : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400'
              }`}
            >
              {settings.diffIndicator === 'signs' ? '-12%' : 'ต่ำ'}
            </span>
            <button
              type="button"
              onClick={() => showToast('info', 'ตัวอย่างปุ่มสีหลักตามธีมปัจจุบัน')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg btn-accent"
            >
              ปุ่มสีหลัก
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
