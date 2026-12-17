// The audio-thread half of Audio ducking (engine/audio/ducking.ts): input 0 is the sound of the screen, input 1
// the microphone, the output their mix. Loaded with audioWorklet.addModule (capture.ts).
import { DEFAULT_DUCKING, Ducker } from "@/engine/audio/ducking";

declare const sampleRate: number;
declare const AudioWorkletProcessor: new (options?: { processorOptions?: unknown }) => object;
declare function registerProcessor(
  name: string,
  processor: new (options: { processorOptions?: { amount?: number } }) => object,
): void;

class DuckingProcessor extends AudioWorkletProcessor {
  private readonly ducker: Ducker;

  constructor(options: { processorOptions?: { amount?: number } }) {
    super(options);
    const amount = options.processorOptions?.amount ?? DEFAULT_DUCKING.amount;
    this.ducker = new Ducker(sampleRate, { ...DEFAULT_DUCKING, amount });
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (out) this.ducker.process(inputs[0] ?? [], inputs[1] ?? [], out);
    return true;
  }
}

registerProcessor("framecraft-ducker", DuckingProcessor);
