import { useEffect } from "react";
import {
  ACCENT_PRESETS,
  PERFORMANCE_PROFILE_VALUES,
} from "../constants/defaults";
import { AppearanceSettings, HardwareProfile } from "../types/app";

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return "139, 92, 246";
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function resolveEffectiveAppearance(
  appearance: AppearanceSettings,
  hardware?: HardwareProfile | null
): AppearanceSettings {
  if (appearance.performanceProfile === "custom") {
    return appearance;
  }
  if (appearance.performanceProfile === "adaptive") {
    const rec = hardware?.recommendedProfile ?? "balanced";
    return {
      ...appearance,
      ...PERFORMANCE_PROFILE_VALUES[rec],
    };
  }
  return {
    ...appearance,
    ...PERFORMANCE_PROFILE_VALUES[appearance.performanceProfile],
  };
}

export function useThemeSync(
  appearance: AppearanceSettings,
  hardware?: HardwareProfile | null
): void {
  useEffect(() => {
    const root = document.documentElement;
    const effective = resolveEffectiveAppearance(appearance, hardware);

    const applyThemeMode = () => {
      let resolvedTheme: "dark" | "light" = "dark";
      if (effective.themeMode === "system") {
        resolvedTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
      } else {
        resolvedTheme = effective.themeMode;
      }
      root.setAttribute("data-theme", resolvedTheme);
    };

    applyThemeMode();

    const accentHex =
      effective.accentPreset === "custom"
        ? effective.customAccent || "#8B5CF6"
        : ACCENT_PRESETS[effective.accentPreset]?.hex ?? "#8B5CF6";

    root.setAttribute("data-style", effective.visualStyle);
    root.setAttribute("data-motion", effective.animationIntensity);

    root.style.setProperty("--accent", accentHex);
    root.style.setProperty("--accent-rgb", hexToRgbTuple(accentHex));
    root.style.setProperty("--radius", `${Math.max(4, Math.min(24, effective.cornerRadius))}px`);

    // Transparency 0% => opacity 0.98, Transparency 40% => opacity 0.60
    const opacity = Math.max(
      0.52,
      Math.min(0.98, 1 - effective.surfaceTransparency / 100)
    );
    root.style.setProperty("--surface-opacity", opacity.toFixed(2));
    root.style.setProperty(
      "--blur-strength",
      `${Math.max(0, Math.min(24, effective.blurStrength))}px`
    );
    root.style.setProperty(
      "--shadow-strength",
      (Math.max(0, Math.min(100, effective.shadowIntensity)) / 100).toFixed(2)
    );

    if (effective.themeMode === "system") {
      const mql = window.matchMedia("(prefers-color-scheme: dark)");
      mql.addEventListener("change", applyThemeMode);
      return () => mql.removeEventListener("change", applyThemeMode);
    }
  }, [appearance, hardware]);
}
