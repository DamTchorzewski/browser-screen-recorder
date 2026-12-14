<script setup lang="ts">
import { CircleCheck, CircleMinus, CircleX } from "@lucide/vue";
import { computed } from "vue";
import { browserEnv, canRecord, probeCapabilities } from "@/lib/capabilities";

const capabilities = probeCapabilities(browserEnv());
const ready = computed(() => canRecord(capabilities));
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-8">
    <div class="flex flex-col gap-2">
      <h1 class="font-expanded text-3xl md:text-4xl">Record</h1>
      <p class="max-w-[60ch] text-muted-foreground">
        <template v-if="ready">
          This browser has what FrameCraft needs. Recording opens here in the next release.
        </template>
        <template v-else>
          This browser is missing a feature recording needs. Use a current Chrome, Edge or another
          Chromium browser on a computer.
        </template>
      </p>
    </div>

    <section aria-labelledby="caps-title" class="flex flex-col gap-3">
      <h2 id="caps-title" class="text-lg">What this browser can do</h2>
      <ul class="divide-y divide-border rounded-lg border border-border bg-card">
        <li v-for="cap in capabilities" :key="cap.id" class="flex items-start gap-3 px-4 py-3">
          <CircleCheck
            v-if="cap.available"
            class="mt-0.5 size-5 shrink-0 text-foreground"
            aria-hidden="true"
          />
          <CircleX
            v-else-if="cap.required"
            class="mt-0.5 size-5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <CircleMinus
            v-else
            class="mt-0.5 size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <div class="flex flex-col">
            <span class="font-medium">
              {{ cap.label }}
              <span class="sr-only">{{ cap.available ? ": available" : ": missing" }}</span>
            </span>
            <span v-if="!cap.available" class="text-sm text-muted-foreground">{{
              cap.without
            }}</span>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
