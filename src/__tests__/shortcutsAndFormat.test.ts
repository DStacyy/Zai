import { describe, expect, it } from "vitest";
import { formatShortcutCombo } from "../hooks/useKeyboardShortcuts";
import {
  computeAspectRatioLabel,
  formatBytes,
  formatDuration,
  normalizePathKey,
} from "../utils/format";

describe("Formatting & Shortcut Utilities", () => {
  it("formats durations cleanly for short and multi-hour videos", () => {
    expect(formatDuration(undefined)).toBe("--:--");
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(5025)).toBe("01:23:45");
  });

  it("formats byte sizes accurately", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024 * 512)).toBe("512 KB");
    expect(formatBytes(1024 * 1024 * 1024 * 1.24)).toBe("1.24 GB");
  });

  it("computes common display aspect ratios", () => {
    expect(computeAspectRatioLabel(1920, 1080)).toBe("16:9");
    expect(computeAspectRatioLabel(3840, 2160)).toBe("16:9");
    expect(computeAspectRatioLabel(1440, 1080)).toBe("4:3");
  });

  it("normalizes Windows and POSIX paths consistently", () => {
    expect(normalizePathKey("D:\\Videos\\Clips\\\\Match1.mp4")).toBe(
      "D:/Videos/Clips/Match1.mp4"
    );
  });

  it("renders readable keyboard shortcut labels", () => {
    expect(formatShortcutCombo("Ctrl+Shift+KeyO")).toBe("Ctrl + Shift + O");
    expect(formatShortcutCombo("ArrowLeft")).toBe("←");
    expect(formatShortcutCombo("Comma")).toBe(",");
    expect(formatShortcutCombo("Period")).toBe(".");
  });
});
