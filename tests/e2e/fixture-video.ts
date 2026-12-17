import type { Page } from "@playwright/test";

/**
 * A short WebM made in the page itself (a canvas with a moving square and a tone, through MediaRecorder): a video
 * file to import, as a phone's own screen recording would be. Returns the bytes.
 */
export async function makeVideo(page: Page, seconds = 3): Promise<Buffer> {
  const base64 = await page.evaluate(async (ms) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    const stream = canvas.captureStream(30);
    const audio = new AudioContext();
    const osc = audio.createOscillator();
    const dest = audio.createMediaStreamDestination();
    osc.connect(dest);
    osc.start();
    for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
    const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
      ? "video/webm;codecs=vp8,opus"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType: type });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const start = performance.now();
    let frame = 0;
    const draw = () => {
      const t = (performance.now() - start) / 1000;
      ctx.fillStyle = "#f3f4f8";
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = "#4f46e5";
      ctx.fillRect(40 + t * 120, 140, 80, 80);
      frame = requestAnimationFrame(draw);
    };
    draw();
    recorder.start(250);
    await new Promise((r) => setTimeout(r, ms));
    await new Promise<void>((r) => {
      recorder.onstop = () => {
        r();
      };
      recorder.stop();
    });
    cancelAnimationFrame(frame);
    osc.stop();
    await audio.close();
    const buffer = await new Blob(chunks, { type: "video/webm" }).arrayBuffer();
    let s = "";
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] ?? 0);
    return btoa(s);
  }, seconds * 1000);
  return Buffer.from(base64, "base64");
}
