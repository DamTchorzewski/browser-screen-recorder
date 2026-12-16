import { clampBox, type BlurBox } from "../timeline/blur";

/**
 * "Hide text": which lines of text found in a frame look like something to keep private. The text itself
 * comes from the browser's own text detector (the Shape Detection API, behind a flag in Chromium), so no
 * model is downloaded and nothing leaves the machine. Pure functions, unit-tested.
 */

export type SensitiveKind = "email" | "phone" | "key";

const PATTERNS: { kind: SensitiveKind; re: RegExp }[] = [
  { kind: "email", re: /[\w.%+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}/i },
  // API keys and tokens with a well-known prefix (Stripe, GitHub, Slack, OpenAI-style, AWS).
  { kind: "key", re: /\b(sk|pk|rk|ghp|gho|ghs|xox[abpr]|AKIA)[-_]?[A-Za-z0-9_-]{12,}/ },
  // Phone and card numbers: eight or more digits with spaces, dots, dashes or brackets between them.
  { kind: "phone", re: /\+?\d(?:[\s().-]?\d){7,}/ },
];

/** The kind of private thing a line of text holds, or null. */
export function sensitiveKind(text: string): SensitiveKind | null {
  for (const p of PATTERNS) if (p.re.test(text)) return p.kind;
  return null;
}

/** A text detector result, in pixels of the frame it ran on. */
export interface DetectedText {
  rawValue: string;
  boundingBox: { x: number; y: number; width: number; height: number };
}

/**
 * The boxes to blur for the private lines found in a frame: in fractions of the frame, a little larger than
 * the text (a box that fits exactly can leave the edge of a glyph showing).
 */
export function sensitiveBoxes(
  found: DetectedText[],
  frame: { width: number; height: number },
): { kind: SensitiveKind; text: string; box: BlurBox }[] {
  const out: { kind: SensitiveKind; text: string; box: BlurBox }[] = [];
  for (const d of found) {
    const kind = sensitiveKind(d.rawValue);
    if (!kind) continue;
    const b = d.boundingBox;
    const pad = Math.max(3, b.height * 0.25);
    out.push({
      kind,
      text: d.rawValue,
      box: clampBox({
        x: (b.x - pad) / frame.width,
        y: (b.y - pad) / frame.height,
        width: (b.width + 2 * pad) / frame.width,
        height: (b.height + 2 * pad) / frame.height,
      }),
    });
  }
  return out;
}
