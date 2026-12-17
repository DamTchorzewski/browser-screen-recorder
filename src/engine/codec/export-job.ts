import {
  ALL_FORMATS,
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  VideoSampleSink,
  WebMOutputFormat,
  type AudioCodec,
  type InputAudioTrack,
  type VideoCodec,
  type VideoSample,
} from "mediabunny";
import { Compositor, type TrackFrame } from "@/engine/compositor/compositor";
import type { Size } from "@/engine/compositor/layout";
import type { ProjectStyle } from "@/engine/compositor/style";
import { CursorFrames } from "@/engine/analysis/cursor-frame";
import { cursorSprite } from "@/engine/analysis/cursor-sprite";
import type { CursorTrack } from "@/engine/analysis/track";
import {
  autoZoomOf,
  outputDuration,
  outputToSource,
  zoomAt,
  type Edit,
} from "@/engine/timeline/edit";
import { blursAt } from "@/engine/timeline/blur";
import { retime } from "@/engine/timeline/retime";
import { gifDelays, GifWriter } from "./gif";
import {
  AUDIO_CODECS_BY_FORMAT,
  exportSize,
  frameTimes,
  VIDEO_CODECS_BY_FORMAT,
  videoBitrate,
  type ExportSettings,
} from "./settings";

/** Everything an export needs; plain data, so it crosses into the export worker by structured clone. */
export interface ExportJob {
  settings: ExportSettings;
  style: ProjectStyle;
  /** The cut: kept segments, their speeds, the zooms. The output is as long as outputDuration(edit). */
  edit: Edit;
  /** The cursor found by Auto-zoom, drawn as the style says; null leaves the recording as it is. */
  cursor: CursorTrack | null;
  screen: Blob;
  /** The camera recording and how many seconds after the screen it started. */
  camera: { blob: Blob; offsetSeconds: number } | null;
  backgroundImage: ImageBitmap | null;
}

export interface ExportProgress {
  frame: number;
  frames: number;
}

export interface ExportResult {
  file: Blob;
  mimeType: string;
  width: number;
  height: number;
  frames: number;
  videoCodec: string;
  audioCodec: string | null;
}

export class ExportError extends Error {}

/** Where a video export is written: a writable stream of positioned chunks (an OPFS file in the app). */
export interface ExportSink {
  writable: WritableStream;
  /** Called after the file is complete; returns it. */
  done(): Promise<Blob>;
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new DOMException("The export was cancelled.", "AbortError");
}

/** The current frame of a track as the compositor wants it, or the previous frame when there is none yet. */
function trackFrame(frame: VideoFrame | null, fallback: Size): TrackFrame {
  return frame
    ? { source: frame, size: { width: frame.displayWidth, height: frame.displayHeight } }
    : { source: null, size: fallback };
}

/** Pairs every output time with the screen and camera samples to show then, decoding each packet once. */
async function* framesAt(
  times: number[],
  screen: VideoSampleSink,
  camera: { sink: VideoSampleSink; offset: number } | null,
): AsyncGenerator<{ screen: VideoSample | null; camera: VideoSample | null }> {
  const screenIt = screen.samplesAtTimestamps(times);
  const cameraIt = camera?.sink.samplesAtTimestamps(
    times.map((t) => Math.max(0, t - camera.offset)),
  );
  try {
    for (;;) {
      const s = await screenIt.next();
      const c = cameraIt ? await cameraIt.next() : null;
      if (s.done) {
        if (c && !c.done) c.value?.close();
        return;
      }
      yield { screen: s.value, camera: c && !c.done ? c.value : null };
    }
  } finally {
    await screenIt.return(undefined);
    await cameraIt?.return(undefined);
  }
}

/**
 * The sound of the kept segments, one after another in output time; segments at another speed are
 * resampled (the pitch follows the speed). The caller closes every sample.
 */
async function* editedAudio(track: InputAudioTrack, edit: Edit): AsyncGenerator<AudioSample> {
  const sink = new AudioSampleSink(track);
  let outputStart = 0;
  for (const segment of edit.segments) {
    for await (const sample of sink.samples(segment.start, segment.end)) {
      try {
        const rate = sample.sampleRate;
        const from = Math.max(0, Math.round((segment.start - sample.timestamp) * rate));
        const to = Math.min(
          sample.numberOfFrames,
          Math.round((segment.end - sample.timestamp) * rate),
        );
        if (to - from <= 0) continue;
        const planes: Float32Array[] = [];
        for (let c = 0; c < sample.numberOfChannels; c++) {
          const plane = new Float32Array(to - from);
          sample.copyTo(plane, {
            planeIndex: c,
            format: "f32-planar",
            frameOffset: from,
            frameCount: to - from,
          });
          planes.push(plane);
        }
        const out = retime(planes, segment.speed);
        const frames = out[0]?.length ?? 0;
        if (frames === 0) continue;
        const data = new Float32Array(frames * out.length);
        out.forEach((plane, c) => {
          data.set(plane, c * frames);
        });
        yield new AudioSample({
          data,
          format: "f32-planar",
          numberOfChannels: out.length,
          sampleRate: rate,
          timestamp: outputStart + (sample.timestamp + from / rate - segment.start) / segment.speed,
        });
      } finally {
        sample.close();
      }
    }
    outputStart += (segment.end - segment.start) / segment.speed;
  }
}

/**
 * Renders a project to a video or a GIF, frame by frame: decode (WebCodecs through Mediabunny), draw with the same
 * compositor as the preview on an OffscreenCanvas, encode, mux. Runs in a worker. Every VideoFrame and sample is
 * closed as soon as it is drawn, so memory stays flat however long the recording is.
 */
export async function runExport(
  job: ExportJob,
  options: {
    onProgress?: (progress: ExportProgress) => void;
    signal?: AbortSignal;
    /** Required for MP4 and WebM. */
    sink?: ExportSink;
  } = {},
): Promise<ExportResult> {
  const { settings, style } = job;
  const { onProgress, signal } = options;

  const screenInput = new Input({ source: new BlobSource(job.screen), formats: ALL_FORMATS });
  const cameraInput = job.camera
    ? new Input({ source: new BlobSource(job.camera.blob), formats: ALL_FORMATS })
    : null;
  try {
    return await exportFrom(screenInput, cameraInput);
  } finally {
    screenInput.dispose();
    cameraInput?.dispose();
  }

  async function exportFrom(screenInput: Input, cameraInput: Input | null): Promise<ExportResult> {
    const screenTrack = await screenInput.getPrimaryVideoTrack();
    if (!screenTrack) throw new ExportError("The recording has no video track.");
    const sourceSize = {
      width: await screenTrack.getDisplayWidth(),
      height: await screenTrack.getDisplayHeight(),
    };
    const cameraTrack = cameraInput ? await cameraInput.getPrimaryVideoTrack() : null;
    const cameraSize = cameraTrack
      ? { width: await cameraTrack.getDisplayWidth(), height: await cameraTrack.getDisplayHeight() }
      : { width: 1, height: 1 };

    const size = exportSize(style.aspect, sourceSize, settings.resolution);
    const times = frameTimes(outputDuration(job.edit), settings.fps);
    // The source time behind every output frame; always increasing, because segments are in order.
    const sourceTimes = times.map((t) => outputToSource(job.edit, t).source);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const compositor = new Compositor(canvas, {
      // The encoder reads the canvas after an await, when WebGL may already have cleared an unpreserved buffer.
      preserveDrawingBuffer: true,
    });
    compositor.resize(size);
    const cursorFrames = new CursorFrames(sourceSize.width / sourceSize.height);
    if (job.cursor) compositor.setCursorSprite(cursorSprite(job.cursor.fill));
    if (job.backgroundImage) {
      const bg = job.backgroundImage;
      compositor.setBackgroundImage({ source: bg, size: { width: bg.width, height: bg.height } });
    }

    const sinks = {
      screen: new VideoSampleSink(screenTrack),
      camera: cameraTrack
        ? { sink: new VideoSampleSink(cameraTrack), offset: job.camera?.offsetSeconds ?? 0 }
        : null,
    };

    /** Draws the frame at index i; the caller encodes the canvas. */
    async function* rendered(): AsyncGenerator<number> {
      let i = 0;
      for await (const pair of framesAt(sourceTimes, sinks.screen, sinks.camera)) {
        const screenFrame = pair.screen?.toVideoFrame() ?? null;
        const cameraFrame = pair.camera?.toVideoFrame() ?? null;
        try {
          compositor.render({
            style,
            screen: trackFrame(screenFrame, sourceSize),
            camera:
              cameraTrack && style.camera.visible ? trackFrame(cameraFrame, cameraSize) : null,
            zoom: zoomAt(job.edit, sourceTimes[i] ?? 0),
            follow: autoZoomOf(job.edit).follow
              ? cursorFrames.focus(job.cursor ?? undefined, sourceTimes[i] ?? 0)
              : null,
            blurs: blursAt(job.edit, sourceTimes[i] ?? 0),
            cursor: cursorFrames.at(job.cursor ?? undefined, style.cursor, sourceTimes[i] ?? 0),
          });
        } finally {
          screenFrame?.close();
          cameraFrame?.close();
          pair.screen?.close();
          pair.camera?.close();
        }
        yield i;
        i += 1;
      }
    }

    try {
      if (settings.format === "gif") {
        return await renderGif();
      }
      return await renderVideo(settings.format);
    } finally {
      compositor.dispose();
    }

    async function renderGif(): Promise<ExportResult> {
      const writer = new GifWriter(size.width, size.height, gifDelays(times.length, settings.fps));
      const readback = new OffscreenCanvas(size.width, size.height);
      const ctx = readback.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new ExportError("This browser cannot read frames back for a GIF.");
      let frames = 0;
      for await (const i of rendered()) {
        throwIfAborted(signal);
        ctx.drawImage(canvas, 0, 0);
        writer.addFrame(ctx.getImageData(0, 0, size.width, size.height).data);
        frames = i + 1;
        onProgress?.({ frame: frames, frames: times.length });
      }
      return {
        file: writer.finish(),
        mimeType: "image/gif",
        width: size.width,
        height: size.height,
        frames,
        videoCodec: "gif",
        audioCodec: null,
      };
    }

    async function renderVideo(format: "mp4" | "webm"): Promise<ExportResult> {
      const sink = options.sink;
      if (!sink) throw new ExportError("A video export needs somewhere to write.");
      const outputFormat =
        format === "mp4"
          ? // Moov at the end keeps the writes streaming; every player reads it there.
            new Mp4OutputFormat({ fastStart: false })
          : new WebMOutputFormat();
      const preferred: VideoCodec[] = [...VIDEO_CODECS_BY_FORMAT[format]];
      if (format === "mp4" && settings.preferAv1) preferred.sort((a) => (a === "av1" ? -1 : 0));
      const quality = new Quality({
        bitrate: videoBitrate(size, settings.fps, settings.quality),
      });
      const videoCodec = await getFirstEncodableVideoCodec(preferred, {
        width: size.width,
        height: size.height,
        quality,
      });
      if (!videoCodec) {
        throw new ExportError(
          `This browser cannot encode ${format.toUpperCase()} video at ${size.width} × ${size.height}. Try WebM or a smaller size.`,
        );
      }

      const audioTrack: InputAudioTrack | null = await screenInput.getPrimaryAudioTrack();
      let audioCodec: AudioCodec | null = null;
      if (audioTrack) {
        audioCodec = await getFirstEncodableAudioCodec([...AUDIO_CODECS_BY_FORMAT[format]], {
          numberOfChannels: await audioTrack.getNumberOfChannels(),
          sampleRate: await audioTrack.getSampleRate(),
          quality: new Quality({ bitrate: 128_000 }),
        });
      }

      const output = new Output({
        format: outputFormat,
        target: new StreamTarget(sink.writable, { chunked: true }),
      });
      const video = new CanvasSource(canvas, {
        codec: videoCodec,
        quality,
        keyFrameInterval: 2,
        latencyMode: "quality",
      });
      output.addVideoTrack(video, { frameRate: settings.fps });
      const audio = audioCodec
        ? new AudioSampleSource({ codec: audioCodec, quality: new Quality({ bitrate: 128_000 }) })
        : null;
      if (audio) output.addAudioTrack(audio);
      await output.start();

      // Audio is pumped alongside the video, a little ahead of it, so the muxer can interleave without buffering.
      const audioIt = audio && audioTrack ? editedAudio(audioTrack, job.edit) : null;
      let audioDone = !audioIt;
      async function pumpAudio(until: number): Promise<void> {
        while (audioIt && audio && !audioDone) {
          const next = await audioIt.next();
          if (next.done) {
            audioDone = true;
            return;
          }
          const sample = next.value;
          try {
            await audio.add(sample);
          } finally {
            sample.close();
          }
          if (sample.timestamp >= until) return;
        }
      }

      let frames = 0;
      try {
        const frameDuration = 1 / settings.fps;
        for await (const i of rendered()) {
          throwIfAborted(signal);
          const t = times[i] ?? 0;
          await video.add(t, frameDuration, { keyFrame: i % (settings.fps * 2) === 0 });
          await pumpAudio(t + 0.5);
          frames = i + 1;
          onProgress?.({ frame: frames, frames: times.length });
        }
        await pumpAudio(Number.POSITIVE_INFINITY);
        await output.finalize();
      } catch (e) {
        await output.cancel();
        await audioIt?.return(undefined);
        throw e;
      }

      return {
        file: await sink.done(),
        mimeType: outputFormat.mimeType,
        width: size.width,
        height: size.height,
        frames,
        videoCodec,
        audioCodec,
      };
    }
  }
}
