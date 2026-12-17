import { autoZoomOf, MIN_LENGTH, type Edit, type Zoom } from "../timeline/edit";
import type { CursorTrack } from "./track";

/**
 * Auto-zoom: zooms suggested where the cursor works. Clicks close in time and place make one zoom that
 * starts a moment before the first and ends a moment after the last, aimed at their middle, as close as the
 * spread of the clicks allows. The suggestions become ordinary zooms: the user moves, aims or deletes them.
 */

/** A suggested zoom; the focus is a fraction of the recording's frame. */
export interface Suggestion {
  start: number;
  end: number;
  scale: number;
  x: number;
  y: number;
}

/** Clicks further apart than this start a new zoom. */
const GROUP_GAP = 3;
/** Clicks further than this from the group's middle (fraction of the frame) start a new zoom. */
const GROUP_REACH = 0.3;
const LEAD_IN = 1;
const HOLD_AFTER = 1.5;
const MIN_ZOOM = 1.5;

export function suggestZooms(track: CursorTrack, duration: number): Suggestion[] {
  const groups: [number, number, number][][] = [];
  for (const click of track.clicks) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last) {
      const cx = group.reduce((a, c) => a + c[1], 0) / group.length;
      const cy = group.reduce((a, c) => a + c[2], 0) / group.length;
      if (
        click[0] - last[0] <= GROUP_GAP &&
        Math.hypot(click[1] - cx, click[2] - cy) <= GROUP_REACH
      ) {
        group.push(click);
        continue;
      }
    }
    groups.push([click]);
  }

  const out: Suggestion[] = [];
  for (const group of groups) {
    const first = group[0];
    const last = group.at(-1);
    if (!first || !last) continue;
    const xs = group.map((c) => c[1]);
    const ys = group.map((c) => c[2]);
    const spread = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const scale = spread < 0.12 ? 2 : spread < 0.25 ? 1.6 : 1.3;
    let start = Math.max(0, first[0] - LEAD_IN);
    let end = Math.min(duration, last[0] + HOLD_AFTER);
    if (end - start < MIN_ZOOM) end = Math.min(duration, start + MIN_ZOOM);
    const previous = out.at(-1);
    if (previous && start < previous.end) {
      // Two groups close in time: meet in the middle; the zoom moves straight from one to the other.
      const middle = (previous.end + start) / 2;
      previous.end = middle;
      start = middle;
    }
    if (end - start < MIN_LENGTH) continue;
    out.push({
      start,
      end,
      scale,
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    });
  }
  return out;
}

/**
 * The edit with the suggestions added as zooms, where they do not overlap a zoom that is already there.
 * `focus` turns a point of the recording into a point of the output frame (the window sits inside it).
 */
export function withSuggestedZooms(
  edit: Edit,
  suggestions: Suggestion[],
  focus: (x: number, y: number) => { x: number; y: number },
): Edit {
  const zooms: Zoom[] = [...edit.zooms];
  const level = autoZoomOf(edit).scale;
  for (const s of suggestions) {
    if (zooms.some((z) => s.start < z.end && z.start < s.end)) continue;
    const f = focus(s.x, s.y);
    zooms.push({
      id: crypto.randomUUID(),
      start: s.start,
      end: s.end,
      scale: level ?? s.scale,
      x: Math.min(1, Math.max(0, f.x)),
      y: Math.min(1, Math.max(0, f.y)),
      auto: true,
    });
  }
  if (zooms.length === edit.zooms.length) return edit;
  return { ...edit, zooms: zooms.sort((a, b) => a.start - b.start) };
}
