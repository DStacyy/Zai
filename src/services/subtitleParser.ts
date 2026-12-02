import { SubtitleCue } from "../types/app";

function parseTimestampMs(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const parts = cleaned.split(":");
  if (parts.length < 2 || parts.length > 3) return null;

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (parts.length === 3) {
    hours = Number(parts[0]);
    minutes = Number(parts[1]);
    seconds = Number(parts[2]);
  } else {
    minutes = Number(parts[0]);
    seconds = Number(parts[1]);
  }

  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    hours < 0 ||
    minutes < 0 ||
    seconds < 0
  ) {
    return null;
  }

  return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
}

function sanitizeSubtitleLine(text: string): string {
  // Remove ASS/SSA override braces {\an8} and unsafe HTML while preserving line breaks
  return text
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .trim();
}

export function parseSubtitleContent(
  rawContent: string,
  formatHint?: "srt" | "vtt"
): { format: "srt" | "vtt"; cues: SubtitleCue[] } {
  const normalized = rawContent.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const isVtt = formatHint === "vtt" || normalized.trimStart().startsWith("WEBVTT");
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    if (lines.length === 0) continue;

    // Skip WEBVTT header / NOTE / STYLE blocks
    const firstTrim = lines[0].trim();
    if (
      firstTrim.startsWith("WEBVTT") ||
      firstTrim.startsWith("NOTE") ||
      firstTrim.startsWith("STYLE") ||
      firstTrim.startsWith("REGION")
    ) {
      continue;
    }

    let timingLineIdx = lines.findIndex((line) => line.includes("-->"));
    if (timingLineIdx === -1) continue;

    const timingLine = lines[timingLineIdx];
    const arrowIdx = timingLine.indexOf("-->");
    const startPart = timingLine.slice(0, arrowIdx).trim();
    // Strip optional WebVTT cue settings after end timestamp (e.g. "00:01:02.000 line:90%")
    const endRaw = timingLine
      .slice(arrowIdx + 3)
      .trim()
      .split(/\s+/)[0];

    const startMs = parseTimestampMs(startPart);
    const endMs = parseTimestampMs(endRaw);
    if (startMs === null || endMs === null || endMs <= startMs) continue;

    const textLines = lines.slice(timingLineIdx + 1);
    if (textLines.length === 0) continue;

    const text = sanitizeSubtitleLine(textLines.join("\n"));
    if (!text) continue;

    cues.push({
      id: cues.length + 1,
      startMs,
      endMs,
      text,
    });
  }

  cues.sort((a, b) => a.startMs - b.startMs);
  return {
    format: isVtt ? "vtt" : "srt",
    cues,
  };
}

export function findActiveSubtitleCues(
  cues: SubtitleCue[],
  currentTimeSec: number,
  offsetMs: number
): SubtitleCue[] {
  if (!cues.length || !Number.isFinite(currentTimeSec)) return [];
  // Positive offsetMs delays subtitle appearance (shifts cue times later), or advances media match:
  // Standard player convention: +500ms offset means subtitle displays 500ms later -> compare mediaMs against (cue.startMs + offsetMs)
  const mediaMs = currentTimeSec * 1000;
  const active: SubtitleCue[] = [];

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    const effectiveStart = cue.startMs + offsetMs;
    const effectiveEnd = cue.endMs + offsetMs;
    if (effectiveStart > mediaMs) {
      break;
    }
    if (mediaMs >= effectiveStart && mediaMs <= effectiveEnd) {
      active.push(cue);
    }
  }
  return active;
}
