<script setup lang="ts">
import { AudioWaveform, Camera, Mic, MonitorUp, Timer, Volume2 } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DUCKING_LEVELS } from "@/engine/audio/ducking";
import { storeToRefs } from "pinia";
import { onMounted, ref } from "vue";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { browserEnv, probeCapabilities } from "@/lib/capabilities";
import { useRecorderStore } from "@/stores/recorder";
import { listDevices } from "./capture";

const recorder = useRecorderStore();
const { options, useCountdown, busy, micCheck } = storeToRefs(recorder);
const cameras = ref<MediaDeviceInfo[]>([]);
const microphones = ref<MediaDeviceInfo[]>([]);
const DEFAULT = "default-device";
/** Firefox and Safari share no sound with the screen: the switch is off and says why. */
const screenAudio =
  probeCapabilities(browserEnv()).find((c) => c.id === "screen-audio")?.available ?? false;
if (!screenAudio) options.value.systemAudio = false;

onMounted(async () => {
  try {
    const devices = await listDevices();
    cameras.value = devices.cameras;
    microphones.value = devices.microphones;
  } catch {
    /* no device list (insecure context, old browser): the defaults are used */
  }
});

const deviceLabel = (d: MediaDeviceInfo, i: number, kind: string) => d.label || `${kind} ${i + 1}`;
</script>

<template>
  <fieldset :disabled="busy" class="flex flex-col gap-1">
    <legend class="mb-2 text-lg font-semibold">What to record</legend>

    <div class="flex items-center gap-3 rounded-md px-1 py-2 text-muted-foreground">
      <MonitorUp class="size-5 shrink-0" aria-hidden="true" />
      <span>A screen, window or tab: you choose it in the next step.</span>
    </div>

    <div class="flex items-center justify-between gap-3 px-1 py-2">
      <Label for="opt-system-audio" class="flex items-center gap-3 font-normal">
        <Volume2 class="size-5 shrink-0" aria-hidden="true" />
        Sound from the screen
      </Label>
      <Switch
        id="opt-system-audio"
        v-model="options.systemAudio"
        :disabled="!screenAudio"
        :aria-describedby="screenAudio ? undefined : 'opt-system-audio-note'"
      />
    </div>
    <p
      v-if="!screenAudio"
      id="opt-system-audio-note"
      class="-mt-1 px-1 text-sm text-muted-foreground"
    >
      This browser shares no sound with the screen; record it with the microphone, or use Chrome or
      Edge.
    </p>

    <div class="flex flex-col gap-2 px-1 py-2">
      <div class="flex items-center justify-between gap-3">
        <Label for="opt-mic" class="flex items-center gap-3 font-normal">
          <Mic class="size-5 shrink-0" aria-hidden="true" />
          Microphone
        </Label>
        <Switch id="opt-mic" v-model="options.microphone" />
      </div>
      <Select
        v-if="options.microphone && microphones.length > 1"
        :model-value="options.microphoneId ?? DEFAULT"
        @update:model-value="(v) => (options.microphoneId = v === DEFAULT ? null : String(v))"
      >
        <SelectTrigger class="w-full" aria-label="Microphone to use">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem :value="DEFAULT">System default</SelectItem>
          <SelectItem v-for="(d, i) in microphones" :key="d.deviceId" :value="d.deviceId">
            {{ deviceLabel(d, i, "Microphone") }}
          </SelectItem>
        </SelectContent>
      </Select>
      <Button
        v-if="options.microphone"
        variant="outline"
        size="sm"
        class="self-start"
        :aria-pressed="!!micCheck"
        @click="micCheck ? recorder.stopMicCheck() : recorder.startMicCheck()"
      >
        <Mic aria-hidden="true" />{{ micCheck ? "Stop the check" : "Check the level" }}
      </Button>
      <p v-if="micCheck" class="text-sm text-muted-foreground">
        Speak: the meter in the top bar moves with your voice.
      </p>
    </div>

    <div v-if="options.microphone && options.systemAudio" class="flex flex-col gap-2 px-1 py-2">
      <div class="flex items-center justify-between gap-3">
        <Label for="opt-ducking" class="flex items-center gap-3 font-normal">
          <AudioWaveform class="size-5 shrink-0" aria-hidden="true" />
          Audio ducking
        </Label>
        <Switch id="opt-ducking" v-model="options.ducking" aria-describedby="opt-ducking-note" />
      </div>
      <p id="opt-ducking-note" class="text-sm text-muted-foreground">
        Lowers the sound of the screen while you speak, so your voice stays on top.
      </p>
      <ToggleGroup
        v-if="options.ducking"
        type="single"
        :model-value="String(options.duckingAmount)"
        aria-label="How much quieter"
        @update:model-value="(v) => v && (options.duckingAmount = Number(v))"
      >
        <ToggleGroupItem
          v-for="d in DUCKING_LEVELS"
          :key="d.value"
          :value="String(d.value)"
          :aria-label="`${d.label}, ${d.hint}`"
        >
          {{ d.label }}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>

    <div class="flex flex-col gap-2 px-1 py-2">
      <div class="flex items-center justify-between gap-3">
        <Label for="opt-camera" class="flex items-center gap-3 font-normal">
          <Camera class="size-5 shrink-0" aria-hidden="true" />
          Camera bubble
        </Label>
        <Switch id="opt-camera" v-model="options.camera" />
      </div>
      <Select
        v-if="options.camera && cameras.length > 1"
        :model-value="options.cameraId ?? DEFAULT"
        @update:model-value="(v) => (options.cameraId = v === DEFAULT ? null : String(v))"
      >
        <SelectTrigger class="w-full" aria-label="Camera to use">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem :value="DEFAULT">System default</SelectItem>
          <SelectItem v-for="(d, i) in cameras" :key="d.deviceId" :value="d.deviceId">
            {{ deviceLabel(d, i, "Camera") }}
          </SelectItem>
        </SelectContent>
      </Select>
    </div>

    <div class="flex items-center justify-between gap-3 px-1 py-2">
      <Label for="opt-countdown" class="flex items-center gap-3 font-normal">
        <Timer class="size-5 shrink-0" aria-hidden="true" />
        3-second countdown
      </Label>
      <Switch id="opt-countdown" v-model="useCountdown" />
    </div>
  </fieldset>
</template>
