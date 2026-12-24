import { ThemeMode } from '../types/generator';

export type ColorMode = 'system' | 'light' | 'dark';
export type MotionPreference = 'system' | 'on' | 'off';
export type DiffIndicatorMode = 'color' | 'signs';
export type ThemePresetId =
  | 'default'
  | 'emerald'
  | 'navy'
  | 'slate'
  | 'amber'
  | 'custom';

export interface ModeAppearance {
  preset: ThemePresetId;
  accent: string;
  background: string;
  foreground: string;
  uiFontSize: number;
  monoFontSize: number;
}

export interface DisplaySettings {
  colorMode: ColorMode;
  highContrast: boolean;
  reduceMotion: MotionPreference;
  separateLightDark: boolean;
  privacyMode: boolean;
  diffIndicator: DiffIndicatorMode;
  light: ModeAppearance;
  dark: ModeAppearance;
}

export interface ThemePresetDefinition {
  id: Exclude<ThemePresetId, 'custom'>;
  label: string;
  shortLabel: string;
  badgeColor: string;
  light: Omit<ModeAppearance, 'preset' | 'uiFontSize' | 'monoFontSize'>;
  dark: Omit<ModeAppearance, 'preset' | 'uiFontSize' | 'monoFontSize'>;
}

export const DISPLAY_SETTINGS_STORAGE_KEY = 'surin-display-settings-v1';
export const LEGACY_THEME_STORAGE_KEY = 'surin-fuel-theme';

export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'default',
    label: 'รพ.สุรินทร์ (ค่าเริ่มต้น)',
    shortLabel: 'รพ.สุรินทร์',
    badgeColor: '#0F3D5E',
    light: {
      accent: '#0F3D5E',
      background: '#F8FAFC',
      foreground: '#0F172A',
    },
    dark: {
      accent: '#0EA5E9',
      background: '#0B1120',
      foreground: '#F1F5F9',
    },
  },
  {
    id: 'emerald',
    label: 'มรกต สธ.',
    shortLabel: 'มรกต สธ.',
    badgeColor: '#046C4E',
    light: {
      accent: '#046C4E',
      background: '#F4F9F7',
      foreground: '#0F172A',
    },
    dark: {
      accent: '#10B981',
      background: '#081713',
      foreground: '#ECFDF5',
    },
  },
  {
    id: 'navy',
    label: 'น้ำเงินวิศวกรรม',
    shortLabel: 'น้ำเงินวิศวกรรม',
    badgeColor: '#1D4ED8',
    light: {
      accent: '#1D4ED8',
      background: '#FCFCFC',
      foreground: '#0D0D0D',
    },
    dark: {
      accent: '#60A5FA',
      background: '#0D1321',
      foreground: '#F8FAFC',
    },
  },
  {
    id: 'slate',
    label: 'เทาสุภาพ (ลดแสงจ้า)',
    shortLabel: 'เทาสุภาพ',
    badgeColor: '#334155',
    light: {
      accent: '#334155',
      background: '#F5F5F4',
      foreground: '#1C1917',
    },
    dark: {
      accent: '#94A3B8',
      background: '#111315',
      foreground: '#F3F4F6',
    },
  },
  {
    id: 'amber',
    label: 'เตือนภัยความปลอดภัย',
    shortLabel: 'ความปลอดภัย',
    badgeColor: '#B45309',
    light: {
      accent: '#B45309',
      background: '#FFFDF8',
      foreground: '#1C1917',
    },
    dark: {
      accent: '#F59E0B',
      background: '#14110D',
      foreground: '#FEF3C7',
    },
  },
];

export const ACCENT_SWATCHES: { label: string; value: string }[] = [
  { label: 'น้ำเงิน รพ.สุรินทร์', value: '#0F3D5E' },
  { label: 'เขียวมรกต สธ.', value: '#046C4E' },
  { label: 'ฟ้าสว่าง', value: '#0EA5E9' },
  { label: 'น้ำเงินวิศวกรรม', value: '#1D4ED8' },
  { label: 'ส้มความปลอดภัย', value: '#C2410C' },
  { label: 'ม่วงกรมท่า', value: '#4338CA' },
  { label: 'เทาเข้มสุภาพ', value: '#334155' },
];

export const DEFAULT_LIGHT_APPEARANCE: ModeAppearance = {
  preset: 'default',
  accent: '#0F3D5E',
  background: '#F8FAFC',
  foreground: '#0F172A',
  uiFontSize: 14,
  monoFontSize: 12,
};

export const DEFAULT_DARK_APPEARANCE: ModeAppearance = {
  preset: 'default',
  accent: '#0EA5E9',
  background: '#0B1120',
  foreground: '#F1F5F9',
  uiFontSize: 14,
  monoFontSize: 12,
};

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  colorMode: 'light',
  highContrast: false,
  reduceMotion: 'system',
  separateLightDark: false,
  privacyMode: false,
  diffIndicator: 'color',
  light: { ...DEFAULT_LIGHT_APPEARANCE },
  dark: { ...DEFAULT_DARK_APPEARANCE },
};

export function clampFontSize(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.round(Math.min(max, Math.max(min, num)));
}

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_COLOR_PATTERN.test(trimmed)) return trimmed.toUpperCase();
  if (/^[0-9A-Fa-f]{6}$/.test(trimmed)) return `#${trimmed.toUpperCase()}`;
  return fallback;
}

function normalizeAppearance(
  raw: Partial<ModeAppearance> | undefined,
  fallback: ModeAppearance
): ModeAppearance {
  const validPresets: ThemePresetId[] = [
    'default',
    'emerald',
    'navy',
    'slate',
    'amber',
    'custom',
  ];
  const preset =
    raw?.preset && validPresets.includes(raw.preset) ? raw.preset : fallback.preset;
  return {
    preset,
    accent: normalizeHexColor(raw?.accent, fallback.accent),
    background: normalizeHexColor(raw?.background, fallback.background),
    foreground: normalizeHexColor(raw?.foreground, fallback.foreground),
    uiFontSize: clampFontSize(raw?.uiFontSize, 12, 20, fallback.uiFontSize),
    monoFontSize: clampFontSize(raw?.monoFontSize, 10, 18, fallback.monoFontSize),
  };
}

export function loadDisplaySettings(): DisplaySettings {
  try {
    const raw = window.localStorage.getItem(DISPLAY_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
      const colorMode: ColorMode =
        parsed.colorMode === 'system' ||
        parsed.colorMode === 'light' ||
        parsed.colorMode === 'dark'
          ? parsed.colorMode
          : DEFAULT_DISPLAY_SETTINGS.colorMode;
      const reduceMotion: MotionPreference =
        parsed.reduceMotion === 'system' ||
        parsed.reduceMotion === 'on' ||
        parsed.reduceMotion === 'off'
          ? parsed.reduceMotion
          : DEFAULT_DISPLAY_SETTINGS.reduceMotion;
      const diffIndicator: DiffIndicatorMode =
        parsed.diffIndicator === 'color' || parsed.diffIndicator === 'signs'
          ? parsed.diffIndicator
          : DEFAULT_DISPLAY_SETTINGS.diffIndicator;

      return {
        colorMode,
        highContrast: Boolean(parsed.highContrast),
        reduceMotion,
        separateLightDark: Boolean(parsed.separateLightDark),
        privacyMode: Boolean(parsed.privacyMode),
        diffIndicator,
        light: normalizeAppearance(parsed.light, DEFAULT_LIGHT_APPEARANCE),
        dark: normalizeAppearance(parsed.dark, DEFAULT_DARK_APPEARANCE),
      };
    }

    // Migrate legacy single-mode theme preference if present
    const legacy = window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacy === 'dark') {
      return {
        ...DEFAULT_DISPLAY_SETTINGS,
        colorMode: 'dark',
      };
    }
    if (legacy === 'emerald') {
      const preset = THEME_PRESETS.find((p) => p.id === 'emerald')!;
      return {
        ...DEFAULT_DISPLAY_SETTINGS,
        colorMode: 'light',
        light: {
          ...DEFAULT_LIGHT_APPEARANCE,
          preset: 'emerald',
          ...preset.light,
        },
        dark: {
          ...DEFAULT_DARK_APPEARANCE,
          preset: 'emerald',
          ...preset.dark,
        },
      };
    }
  } catch {
    // Ignore storage access or parse errors
  }

  return {
    ...DEFAULT_DISPLAY_SETTINGS,
    light: { ...DEFAULT_LIGHT_APPEARANCE },
    dark: { ...DEFAULT_DARK_APPEARANCE },
  };
}

export function saveDisplaySettings(settings: DisplaySettings): void {
  try {
    window.localStorage.setItem(DISPLAY_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    const legacyTheme: ThemeMode =
      settings.colorMode === 'dark'
        ? 'dark'
        : settings.light.preset === 'emerald'
        ? 'emerald'
        : 'light';
    window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, legacyTheme);
  } catch {
    // Ignore storage access errors
  }
}

export function resolveColorMode(
  colorMode: ColorMode,
  systemPrefersDark: boolean
): 'light' | 'dark' {
  if (colorMode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return colorMode;
}

export function getLegacyThemeMode(
  settings: DisplaySettings,
  systemPrefersDark: boolean
): ThemeMode {
  const resolved = resolveColorMode(settings.colorMode, systemPrefersDark);
  if (resolved === 'dark') return 'dark';
  return settings.light.preset === 'emerald' ? 'emerald' : 'light';
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex, '#0F3D5E').slice(1);
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.min(255, Math.max(0, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function darkenHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r * (1 - factor), g * (1 - factor), b * (1 - factor));
}

function lightenHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(
    r + (255 - r) * factor,
    g + (255 - g) * factor,
    b + (255 - b) * factor
  );
}

function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function getContrastingText(bgHex: string): string {
  return relativeLuminance(bgHex) > 0.55 ? '#0F172A' : '#FFFFFF';
}

export function applyDisplaySettingsToDom(
  settings: DisplaySettings,
  systemPrefersDark: boolean,
  systemPrefersReducedMotion: boolean
): void {
  const root = document.documentElement;
  const resolved = resolveColorMode(settings.colorMode, systemPrefersDark);
  const active = resolved === 'dark' ? settings.dark : settings.light;
  const isDark = resolved === 'dark';

  root.classList.remove('dark', 'theme-emerald', 'high-contrast', 'reduce-motion');
  if (isDark) {
    root.classList.add('dark');
  } else if (active.preset === 'emerald') {
    root.classList.add('theme-emerald');
  }
  if (settings.highContrast) {
    root.classList.add('high-contrast');
  }
  const shouldReduceMotion =
    settings.reduceMotion === 'on' ||
    (settings.reduceMotion === 'system' && systemPrefersReducedMotion);
  if (shouldReduceMotion) {
    root.classList.add('reduce-motion');
  }

  const { r, g, b } = hexToRgb(active.accent);
  const accentText =
    isDark && relativeLuminance(active.accent) < 0.25
      ? lightenHex(active.accent, 0.42)
      : !isDark && relativeLuminance(active.accent) > 0.65
      ? darkenHex(active.accent, 0.45)
      : active.accent;

  root.style.setProperty('--accent-bg', active.accent);
  root.style.setProperty('--accent-bg-hover', darkenHex(active.accent, 0.14));
  root.style.setProperty('--accent-fg', getContrastingText(active.accent));
  root.style.setProperty('--accent-text', accentText);
  root.style.setProperty('--accent-ring', active.accent);
  root.style.setProperty(
    '--accent-soft-bg',
    isDark ? `rgba(${r}, ${g}, ${b}, 0.16)` : `rgba(${r}, ${g}, ${b}, 0.09)`
  );
  root.style.setProperty(
    '--accent-soft-border',
    isDark ? `rgba(${r}, ${g}, ${b}, 0.42)` : `rgba(${r}, ${g}, ${b}, 0.28)`
  );

  root.style.setProperty('--app-bg', active.background);
  root.style.setProperty('--app-fg', active.foreground);

  // Scale root rem font size relative to baseline 14px UI setting (14px -> 16px root so existing Tailwind sizes stay exact)
  const rootRemPx = Math.round(((active.uiFontSize / 14) * 16) * 100) / 100;
  root.style.setProperty('--app-ui-font-size', `${active.uiFontSize}px`);
  root.style.setProperty('--app-mono-font-size', `${active.monoFontSize}px`);
  root.style.fontSize = `${rootRemPx}px`;
}

export function maskEmail(value: string, privacyMode: boolean): string {
  if (!privacyMode || !value) return value;
  const trimmed = value.trim();
  if (trimmed.startsWith('@')) {
    const visible = trimmed.slice(0, 3);
    return `${visible}${'•'.repeat(Math.max(3, trimmed.length - 3))}`;
  }
  const atIndex = trimmed.indexOf('@');
  if (atIndex > 0) {
    const local = trimmed.slice(0, atIndex);
    const domain = trimmed.slice(atIndex + 1);
    const maskedLocal = `${local.slice(0, Math.min(2, local.length))}•••`;
    const dotIndex = domain.lastIndexOf('.');
    const maskedDomain =
      dotIndex > 0 ? `•••${domain.slice(dotIndex)}` : '•••';
    return `${maskedLocal}@${maskedDomain}`;
  }
  return '••••••';
}

export function maskPhone(value: string, privacyMode: boolean): string {
  if (!privacyMode || !value) return value;
  const digits = value.replace(/\s+/g, '');
  if (digits.length <= 4) return '••••';
  return `${digits.slice(0, 2)}•-•••-${digits.slice(-2)}`;
}
