import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from "mediabunny";

/** Peak amplitude (0..1) of each of `bins` equal slices of `durationSeconds`, from timed sample blocks. */
export function peaksFromBlocks(
  blocks: Iterable<{ timestamp: number; channels: Float32Array[]; sampleRate: number }>,
  durationSeconds: number,
  bins: number,
): Float32Array {
  const peaks = new Float32Array(bins);
  if (durationSeconds <= 0 || bins <= 0) return peaks;
  for (const block of blocks) {
    const length = block.channels[0]?.length ?? 0;
    for (let i = 0; i < length; i++) {
      const t = block.timestamp + i / block.sampleRate;
      const bin = Math.floor((t / durationSeconds) * bins);
      if (bin < 0 || bin >= bins) continue;
      let v = 0;
      for (const channel of block.channels) v = Math.max(v, Math.abs(channel[i] ?? 0));
      if (v > (peaks[bin] ?? 0)) peaks[bin] = v;
    }
  }
  return peaks;
}

/** Evenly spaced times for `count` thumbnails, each at the middle of its slice. */
export function thumbnailTimes(durationSeconds: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * durationSeconds);
}

/**
 * The timeline's overview of a recording: small frames along it and the audio waveform. Decoded once with
 * WebCodecs; a few hundred milliseconds for a minute of video.
 */
export async function trackOverview(
  screen: Blob,
  durationSeconds: number,
  options: { thumbnails: number; thumbnailHeight: number; bins: number },
): Promise<{ thumbnails: (HTMLCanvasElement | OffscreenCanvas)[]; peaks: Float32Array | null }> {
  const input = new Input({ source: new BlobSource(screen), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    const thumbnails: (HTMLCanvasElement | OffscreenCanvas)[] = [];
    if (video) {
      const sink = new CanvasSink(video, {
        height: options.thumbnailHeight,
        fit: "contain",
        poolSize: 0,
      });
      for await (const wrapped of sink.canvasesAtTimestamps(
        thumbnailTimes(durationSeconds, options.thumbnails),
      )) {
        if (wrapped) thumbnails.push(wrapped.canvas);
      }
    }
    const audio = await input.getPrimaryAudioTrack();
    let peaks: Float32Array | null = null;
    if (audio) {
      const blocks: { timestamp: number; channels: Float32Array[]; sampleRate: number }[] = [];
      for await (const { buffer, timestamp } of new AudioBufferSink(audio).buffers(
        0,
        durationSeconds,
      )) {
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
          buffer.getChannelData(c),
        );
        blocks.push({ timestamp, channels, sampleRate: buffer.sampleRate });
      }
      peaks = peaksFromBlocks(blocks, durationSeconds, options.bins);
    }
    return { thumbnails, peaks };
  } finally {
    input.dispose();
  }
}
