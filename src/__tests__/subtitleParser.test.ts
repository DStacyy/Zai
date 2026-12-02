import { describe, expect, it } from "vitest";
import {
  findActiveSubtitleCues,
  parseSubtitleContent,
} from "../services/subtitleParser";

describe("Subtitle Parser (SRT & WebVTT)", () => {
  it("parses standard SRT cues including multi-line text and strips formatting tags", () => {
    const rawSrt = `\uFEFF1
00:00:01,500 --> 00:00:04,000
<i>Welcome to local MP4 playback!</i>
Second line here.

2
00:01:10,250 --> 00:01:13,750
{\\an8}Clutch moment incoming!
`;

    const res = parseSubtitleContent(rawSrt);
    expect(res.format).toBe("srt");
    expect(res.cues).toHaveLength(2);
    expect(res.cues[0].startMs).toBe(1500);
    expect(res.cues[0].endMs).toBe(4000);
    expect(res.cues[0].text).toBe("Welcome to local MP4 playback!\nSecond line here.");
    expect(res.cues[1].text).toBe("Clutch moment incoming!");
  });

  it("parses WebVTT files with cue settings and skips NOTE blocks", () => {
    const rawVtt = `WEBVTT

NOTE Generated for testing

00:05.000 --> 00:08.500 line:90% align:center
Hello from WebVTT!
`;

    const res = parseSubtitleContent(rawVtt);
    expect(res.format).toBe("vtt");
    expect(res.cues).toHaveLength(1);
    expect(res.cues[0].startMs).toBe(5000);
    expect(res.cues[0].endMs).toBe(8500);
    expect(res.cues[0].text).toBe("Hello from WebVTT!");
  });

  it("applies positive and negative timing offsets accurately", () => {
    const { cues } = parseSubtitleContent(`1
00:00:10,000 --> 00:00:12,000
Delayed test cue
`);

    // At 10.5s with 0ms offset -> active
    expect(findActiveSubtitleCues(cues, 10.5, 0)).toHaveLength(1);
    // With +1000ms offset, cue now spans 11.0s..13.0s -> inactive at 10.5s, active at 12.5s
    expect(findActiveSubtitleCues(cues, 10.5, 1000)).toHaveLength(0);
    expect(findActiveSubtitleCues(cues, 12.5, 1000)).toHaveLength(1);
    // With -1000ms offset, cue spans 9.0s..11.0s -> active at 9.2s
    expect(findActiveSubtitleCues(cues, 9.2, -1000)).toHaveLength(1);
  });
});
