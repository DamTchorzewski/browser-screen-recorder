<script setup lang="ts">
import { Clapperboard, Trash2 } from "@lucide/vue";
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import StageFrame from "@/components/StageFrame.vue";
import { Button } from "@/components/ui/button";
import { useLiveQuery } from "@/composables/useLiveQuery";
import DeleteProjectDialog from "@/features/projects/DeleteProjectDialog.vue";
import { projects } from "@/features/projects/services";
import ThumbImage from "@/features/projects/ThumbImage.vue";
import ImportVideoButton from "@/features/projects/ImportVideoButton.vue";
import { browserEnv, probeCapabilities } from "@/lib/capabilities";
import { formatBytes, formatTimecode } from "@/lib/format";
import { useRecorderStore } from "@/stores/recorder";

const recorder = useRecorderStore();
/** Phones and tablets cannot capture the screen: there, importing is the way in. */
const canCapture =
  probeCapabilities(browserEnv()).find((c) => c.id === "display-capture")?.available ?? false;
const { data: list, loaded } = useLiveQuery(() => projects.list());
const storage = ref<{ usage: number; quota: number } | null>(null);
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

async function refreshStorage(): Promise<void> {
  // Missing in some embedded browsers even though the type says otherwise.
  if (!("storage" in navigator)) return;
  const estimate = await navigator.storage.estimate();
  if (estimate.quota) storage.value = { usage: estimate.usage ?? 0, quota: estimate.quota };
}

onMounted(async () => {
  await projects.recoverInterrupted(recorder.projectId ?? undefined);
  await refreshStorage();
});

async function remove(id: string): Promise<void> {
  await projects.remove(id);
  await refreshStorage();
}
</script>

<template>
  <div class="mx-auto flex max-w-6xl flex-col gap-8 pt-4">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-3xl md:text-4xl">Projects</h1>
        <p v-if="storage" class="font-timecode text-sm text-muted-foreground">
          {{ formatBytes(storage.usage) }} used of {{ formatBytes(storage.quota) }} this browser
          allows
        </p>
      </div>
      <div class="flex flex-wrap items-start gap-2">
        <ImportVideoButton :variant="canCapture ? 'outline' : 'default'" />
        <Button v-if="canCapture" as-child size="lg">
          <RouterLink to="/record"><Clapperboard aria-hidden="true" />New recording</RouterLink>
        </Button>
      </div>
    </div>

    <section v-if="loaded && list?.length" aria-labelledby="list-title">
      <h2 id="list-title" class="sr-only">Your recordings</h2>
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4 md:gap-5">
        <li
          v-for="project in list"
          :key="project.id"
          class="panel group relative flex flex-col gap-3 p-2 transition-colors focus-within:ring-2 focus-within:ring-ring hover:border-primary/50"
        >
          <div class="relative aspect-video overflow-hidden rounded-xl bg-stage">
            <ThumbImage
              :blob="project.thumbnail"
              class="transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
            <span
              class="font-timecode absolute right-2 bottom-2 rounded-md bg-[#16131d]/80 px-1.5 py-0.5 text-xs text-white"
            >
              {{ formatTimecode(project.durationMs / 1000, 0) }}
            </span>
            <span
              v-if="project.status === 'recording'"
              class="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-[#16131d]/80 px-2 py-0.5 text-xs font-medium text-white"
            >
              <span class="size-1.5 rounded-full bg-[#ff3b4e]" aria-hidden="true" />Recording now
            </span>
          </div>
          <div class="flex items-start gap-2 px-1.5 pb-1.5">
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <RouterLink
                :to="{ name: 'project', params: { id: project.id } }"
                class="truncate font-semibold after:absolute after:inset-0 after:rounded-[inherit] focus-visible:outline-none"
              >
                {{ project.name }}
              </RouterLink>
              <p class="font-timecode truncate text-xs text-muted-foreground">
                {{ dateFormat.format(project.createdAt) }}
                <span aria-hidden="true">/</span>
                {{ formatBytes(project.sizeBytes) }}
              </p>
              <p v-if="project.status === 'interrupted'" class="text-sm text-link">
                Interrupted: saved up to the last second before the tab closed.
              </p>
            </div>
            <DeleteProjectDialog :name="project.name" @confirm="remove(project.id)">
              <Button
                variant="ghost"
                size="icon"
                class="relative z-10 -mr-1 shrink-0"
                :aria-label="`Delete ${project.name}`"
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </DeleteProjectDialog>
          </div>
        </li>
      </ul>
    </section>

    <section v-else-if="loaded" aria-labelledby="empty-title">
      <StageFrame>
        <div class="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
          <h2 id="empty-title" class="text-xl md:text-2xl">Nothing recorded yet</h2>
          <p class="max-w-[46ch] text-muted-foreground">
            <template v-if="canCapture">
              Record a screen, a window or a tab, or import a video. The video and every edit stay
              in this browser; nothing is uploaded.
            </template>
            <template v-else>
              This browser cannot capture the screen. Record with your device's own screen recorder,
              then import the video to edit and export it here. Nothing is uploaded.
            </template>
          </p>
          <Button as-child variant="link">
            <RouterLink to="/privacy">How your recordings are stored</RouterLink>
          </Button>
        </div>
      </StageFrame>
    </section>
  </div>
</template>
