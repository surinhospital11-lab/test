import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeMode } from '../types/generator';
import {
  applyDisplaySettingsToDom,
  DEFAULT_DARK_APPEARANCE,
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_LIGHT_APPEARANCE,
  DisplaySettings,
  getLegacyThemeMode,
  loadDisplaySettings,
  ModeAppearance,
  resolveColorMode,
  saveDisplaySettings,
  THEME_PRESETS,
  ThemePresetId,
} from '../utils/displaySettings';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getSystemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useDisplaySettings() {
  const [settings, setSettings] = useState<DisplaySettings>(() => loadDisplaySettings());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const [systemPrefersReducedMotion, setSystemPrefersReducedMotion] = useState<boolean>(
    getSystemPrefersReducedMotion
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onDarkChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    const onMotionChange = (e: MediaQueryListEvent) => setSystemPrefersReducedMotion(e.matches);
    darkMq.addEventListener('change', onDarkChange);
    motionMq.addEventListener('change', onMotionChange);
    return () => {
      darkMq.removeEventListener('change', onDarkChange);
      motionMq.removeEventListener('change', onMotionChange);
    };
  }, []);

  useEffect(() => {
    applyDisplaySettingsToDom(settings, systemPrefersDark, systemPrefersReducedMotion);
    saveDisplaySettings(settings);
  }, [settings, systemPrefersDark, systemPrefersReducedMotion]);

  const resolvedColorMode = useMemo(
    () => resolveColorMode(settings.colorMode, systemPrefersDark),
    [settings.colorMode, systemPrefersDark]
  );

  const activeAppearance =
    resolvedColorMode === 'dark' ? settings.dark : settings.light;

  const legacyTheme: ThemeMode = useMemo(
    () => getLegacyThemeMode(settings, systemPrefersDark),
    [settings, systemPrefersDark]
  );

  const updateSettings = useCallback((patch: Partial<DisplaySettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateAppearance = useCallback(
    (mode: 'light' | 'dark', patch: Partial<ModeAppearance>) => {
      setSettings((prev) => {
        if (prev.separateLightDark) {
          return {
            ...prev,
            [mode]: {
              ...prev[mode],
              ...patch,
            },
          };
        }
        // When not separated, share accent and font sizes across both modes while keeping mode-appropriate default bg/fg unless editing current mode
        const nextSharedFonts: Partial<ModeAppearance> = {};
        if (patch.uiFontSize !== undefined) nextSharedFonts.uiFontSize = patch.uiFontSize;
        if (patch.monoFontSize !== undefined) nextSharedFonts.monoFontSize = patch.monoFontSize;
        if (patch.accent !== undefined) nextSharedFonts.accent = patch.accent;
        if (patch.preset !== undefined) nextSharedFonts.preset = patch.preset;

        const otherMode = mode === 'dark' ? 'light' : 'dark';
        return {
          ...prev,
          [mode]: {
            ...prev[mode],
            ...patch,
          },
          [otherMode]: {
            ...prev[otherMode],
            ...nextSharedFonts,
          },
        };
      });
    },
    []
  );

  const applyPreset = useCallback(
    (presetId: Exclude<ThemePresetId, 'custom'>, targetMode?: 'light' | 'dark') => {
      const def = THEME_PRESETS.find((p) => p.id === presetId);
      if (!def) return;
      setSettings((prev) => {
        if (prev.separateLightDark && targetMode) {
          return {
            ...prev,
            [targetMode]: {
              ...prev[targetMode],
              preset: presetId,
              ...def[targetMode],
            },
          };
        }
        return {
          ...prev,
          light: {
            ...prev.light,
            preset: presetId,
            ...def.light,
          },
          dark: {
            ...prev.dark,
            preset: presetId,
            ...def.dark,
          },
        };
      });
    },
    []
  );

  const setQuickTheme = useCallback((mode: ThemeMode) => {
    setSettings((prev) => {
      if (mode === 'dark') {
        return { ...prev, colorMode: 'dark' };
      }
      if (mode === 'emerald') {
        const emerald = THEME_PRESETS.find((p) => p.id === 'emerald')!;
        return {
          ...prev,
          colorMode: 'light',
          light: {
            ...prev.light,
            preset: 'emerald',
            ...emerald.light,
          },
          dark: {
            ...prev.dark,
            preset: 'emerald',
            ...emerald.dark,
          },
        };
      }
      const def = THEME_PRESETS.find((p) => p.id === 'default')!;
      return {
        ...prev,
        colorMode: 'light',
        light: {
          ...prev.light,
          preset: 'default',
          ...def.light,
        },
        dark: {
          ...prev.dark,
          preset: 'default',
          ...def.dark,
        },
      };
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings({
      ...DEFAULT_DISPLAY_SETTINGS,
      light: { ...DEFAULT_LIGHT_APPEARANCE },
      dark: { ...DEFAULT_DARK_APPEARANCE },
    });
  }, []);

  return {
    settings,
    resolvedColorMode,
    activeAppearance,
    legacyTheme,
    updateSettings,
    updateAppearance,
    applyPreset,
    setQuickTheme,
    resetSettings,
  };
}
