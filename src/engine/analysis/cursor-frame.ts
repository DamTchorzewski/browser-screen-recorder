import type { CursorInput } from "../compositor/compositor";
import type { ProjectStyle } from "../compositor/style";
import {
  clickAt,
  cursorAt,
  IDLE_HIDE,
  recordedCursorBox,
  restingFor,
  smoothPoints,
  type CursorTrack,
} from "./track";

/**
 * The cursor of one frame for the compositor, from the found track and the style. Shared by the preview
 * and the export, so both draw the same cursor. Keeps the smoothed path of the last track it saw.
 */
export class CursorFrames {
  private track: CursorTrack | null = null;
  private smoothed: CursorTrack["points"] = [];
  /** A much calmer path for the camera to follow: the view should drift, not twitch. */
  private calm: CursorTrack["points"] = [];

  constructor(private readonly aspect: number) {}

  /** Where a zoom that follows the cursor looks at time t (fraction of the recording), or null. */
  focus(track: CursorTrack | undefined, t: number): { x: number; y: number } | null {
    if (!track) return null;
    if (track !== this.track)
      this.at(track, { smooth: false, size: 1, clicks: false, hideIdle: false }, t);
    return cursorAt(this.calm, t);
  }

  at(
    track: CursorTrack | undefined,
    style: ProjectStyle["cursor"],
    t: number,
  ): CursorInput | undefined {
    if (!track) return undefined;
    if (track !== this.track) {
      this.track = track;
      this.smoothed = smoothPoints(track.points, 0.55);
      this.calm = smoothPoints(track.points, 0.9);
    }
    const click = style.clicks ? clickAt(track, t) : null;
    // Without smoothing the recorded cursor stays; only the click ring is drawn, sized after it.
    if (!style.smooth) return { at: null, height: track.size, hide: null, click };
    // A resting cursor is hidden (the recorded one stays painted out); a click shows it again at once.
    const resting = style.hideIdle && !click && restingFor(track.points, t) > IDLE_HIDE;
    return {
      at: resting ? null : cursorAt(this.smoothed, t),
      height: track.size * style.size,
      hide: recordedCursorBox(track, t, this.aspect),
      click,
    };
  }
}
