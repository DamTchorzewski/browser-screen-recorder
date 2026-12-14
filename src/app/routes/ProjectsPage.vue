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
import { formatBytes, formatTimecode } from "@/lib/format";
import { useRecorderStore } from "@/stores/recorder";

const recorder = useRecorderStore();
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
  <div class="mx-auto flex max-w-5xl flex-col gap-10">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="font-expanded text-3xl md:text-4xl">Projects</h1>
        <p v-if="storage" class="font-timecode text-sm text-muted-foreground">
          {{ formatBytes(storage.usage) }} used of {{ formatBytes(storage.quota) }} this browser
          allows
        </p>
      </div>
      <Button as-child size="lg">
        <RouterLink to="/record"><Clapperboard aria-hidden="true" />New recording</RouterLink>
      </Button>
    </div>

    <section v-if="loaded && list?.length" aria-labelledby="list-title">
      <h2 id="list-title" class="sr-only">Your recordings</h2>
      <ul class="flex flex-col divide-y divide-border border-y border-border">
        <li
          v-for="project in list"
          :key="project.id"
          class="group relative flex items-center gap-4 py-3 focus-within:bg-secondary/60 hover:bg-secondary/60 md:gap-6 md:px-2"
        >
          <div
            class="aspect-video w-28 shrink-0 overflow-hidden rounded-sm border border-border md:w-40"
          >
            <ThumbImage :blob="project.thumbnail" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <RouterLink
              :to="{ name: 'project', params: { id: project.id } }"
              class="truncate font-semibold after:absolute after:inset-0 focus-visible:outline-none"
            >
              {{ project.name }}
            </RouterLink>
            <p class="font-timecode text-sm text-muted-foreground">
              {{ formatTimecode(project.durationMs / 1000, 0) }}
              <span aria-hidden="true">/</span>
              {{ dateFormat.format(project.createdAt) }}
              <span aria-hidden="true">/</span>
              {{ formatBytes(project.sizeBytes) }}
            </p>
            <p v-if="project.status === 'interrupted'" class="text-sm text-accent-text">
              Interrupted: saved up to the last second before the tab closed.
            </p>
            <p v-else-if="project.status === 'recording'" class="text-sm text-record">
              Recording now
            </p>
          </div>
          <DeleteProjectDialog :name="project.name" @confirm="remove(project.id)">
            <Button
              variant="ghost"
              size="icon"
              class="relative z-10"
              :aria-label="`Delete ${project.name}`"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </DeleteProjectDialog>
        </li>
      </ul>
    </section>

    <section v-else-if="loaded" aria-labelledby="empty-title" class="px-2 md:px-3">
      <StageFrame>
        <div class="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
          <h2 id="empty-title" class="font-expanded text-xl md:text-2xl">Nothing recorded yet</h2>
          <p class="max-w-[46ch] text-muted-foreground">
            Record a screen, a window or a tab. The video and every edit stay in this browser;
            nothing is uploaded.
          </p>
          <Button as-child variant="link">
            <RouterLink to="/privacy">How your recordings are stored</RouterLink>
          </Button>
        </div>
      </StageFrame>
    </section>
  </div>
</template>
