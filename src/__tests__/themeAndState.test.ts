import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../constants/defaults";
import { resolveEffectiveAppearance } from "../hooks/useThemeSync";
import {
  loadJsonStore,
  resetJsonStore,
  saveJsonStore,
} from "../services/tauriBridge";
import { HardwareProfile } from "../types/app";

// Minimal in-memory localStorage polyfill for Node Vitest environment
const memStore = new Map<string, string>();
(globalThis as any).window = globalThis;
(globalThis as any).localStorage = {
  getItem: (k: string) => (memStore.has(k) ? memStore.get(k)! : null),
  setItem: (k: string, v: string) => memStore.set(k, String(v)),
  removeItem: (k: string) => memStore.delete(k),
  clear: () => memStore.clear(),
};

describe("Theme, Adaptive Performance & JSON Persistence", () => {
  beforeEach(() => {
    memStore.clear();
  });
  it("resolves Adaptive Performance profile using hardware capability recommendation", () => {
    const mockLowRamHw: HardwareProfile = {
      cpuBrand: "Dual-Core Mobile",
      physicalCores: 2,
      logicalCores: 4,
      totalRamBytes: 4 * 1024 * 1024 * 1024,
      totalRamGb: 4,
      osName: "windows",
      arch: "x86_64",
      recommendedProfile: "performance",
      reason: "Low memory",
    };

    const adaptiveAppearance = {
      ...DEFAULT_SETTINGS.appearance,
      performanceProfile: "adaptive" as const,
    };

    const resolved = resolveEffectiveAppearance(adaptiveAppearance, mockLowRamHw);
    expect(resolved.visualStyle).toBe("solid");
    expect(resolved.blurStrength).toBe(0);
    expect(resolved.animationIntensity).toBe("off");
  });

  it("preserves custom corner radius, blur, and accent tokens in Custom profile", () => {
    const customAppearance = {
      ...DEFAULT_SETTINGS.appearance,
      performanceProfile: "custom" as const,
      visualStyle: "glass" as const,
      cornerRadius: 20,
      blurStrength: 16,
      surfaceTransparency: 28,
      accentPreset: "coral" as const,
    };

    const resolved = resolveEffectiveAppearance(customAppearance, null);
    expect(resolved.cornerRadius).toBe(20);
    expect(resolved.blurStrength).toBe(16);
    expect(resolved.surfaceTransparency).toBe(28);
    expect(resolved.accentPreset).toBe("coral");
  });

  it("persists playlists and markers across reload and recovers from corrupted JSON", async () => {
    await saveJsonStore("playlists", {
      playlists: [
        {
          id: "pl_1",
          name: "Valorant Highlights",
          createdAt: "2026-12-02T00:00:00Z",
          updatedAt: "2026-12-02T00:00:00Z",
          items: [{ id: "i1", path: "D:/Clips/Ace.mp4", name: "Ace.mp4", addedAt: "2026-12-02T00:00:00Z" }],
        },
      ],
    });

    const loaded = await loadJsonStore<{ playlists: Array<{ name: string }> }>("playlists");
    expect(loaded.status).toBe("ok");
    expect(loaded.data?.playlists[0].name).toBe("Valorant Highlights");

    // Simulate corrupted JSON payload
    localStorage.setItem("mp4player_markers", "{corrupted_json");
    const recovered = await loadJsonStore("markers");
    expect(recovered.status).toBe("corrupted_reset");
    expect(recovered.data).toBeNull();

    await resetJsonStore("all");
  });
});
