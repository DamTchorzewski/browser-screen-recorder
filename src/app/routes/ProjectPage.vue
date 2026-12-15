<script setup lang="ts">
import { ArrowLeft, Trash2 } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLiveQuery } from "@/composables/useLiveQuery";
import DeleteProjectDialog from "@/features/projects/DeleteProjectDialog.vue";
import StudioPreview from "@/features/editor/StudioPreview.vue";
import StyleInspector from "@/features/editor/StyleInspector.vue";
import ExportDialog from "@/features/export/ExportDialog.vue";
import { useProjectStyle } from "@/features/editor/useProjectStyle";
import { projects } from "@/features/projects/services";
import { formatBytes } from "@/lib/format";

const props = defineProps<{ id: string }>();
const router = useRouter();
const { data: project, loaded } = useLiveQuery(() => projects.get(props.id), [() => props.id]);

const { data: assets } = useLiveQuery(() => projects.listAssets());
const { style, backgroundImage, addBackground, uploadError } = useProjectStyle(project);
const hasCamera = computed(() => project.value?.tracks.some((t) => t.kind === "camera") ?? false);

const name = ref("");
const nameError = ref<string | null>(null);
watch(
  () => project.value?.name,
  (value) => {
    if (value !== undefined) name.value = value;
  },
  { immediate: true },
);

async function saveName(): Promise<void> {
  if (!project.value || name.value === project.value.name) return;
  try {
    await projects.rename(project.value.id, name.value);
    nameError.value = null;
  } catch (e) {
    nameError.value = e instanceof Error ? e.message : "The name could not be saved.";
  }
}

async function remove(): Promise<void> {
  await projects.remove(props.id);
  await router.push("/");
}

const size = computed(() => (project.value ? formatBytes(project.value.sizeBytes) : ""));
</script>

<template>
  <div class="mx-auto flex max-w-7xl flex-col gap-6">
    <RouterLink
      to="/"
      class="flex items-center gap-2 self-start rounded-sm text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft class="size-4" aria-hidden="true" />All projects
    </RouterLink>

    <template v-if="project">
      <h1 class="sr-only">{{ project.name }}</h1>
      <div class="flex flex-wrap items-end justify-between gap-4">
        <form class="flex min-w-0 flex-1 flex-col gap-1.5" @submit.prevent="saveName">
          <Label for="project-name" class="text-muted-foreground">Project name</Label>
          <Input
            id="project-name"
            v-model="name"
            maxlength="120"
            class="font-expanded h-auto max-w-xl border-transparent bg-transparent px-2 py-1 text-2xl font-bold shadow-none hover:border-input md:text-3xl dark:bg-transparent"
            :aria-invalid="nameError ? 'true' : undefined"
            :aria-describedby="nameError ? 'name-error' : undefined"
            @blur="saveName"
          />
          <p v-if="nameError" id="name-error" role="alert" class="text-sm text-destructive">
            {{ nameError }}
          </p>
        </form>
        <div class="flex items-center gap-2">
          <DeleteProjectDialog :name="project.name" @confirm="remove">
            <Button variant="outline"><Trash2 aria-hidden="true" />Delete</Button>
          </DeleteProjectDialog>
          <ExportDialog v-if="style" :project="project" :style-value="style" />
        </div>
      </div>
      <p v-if="project.status === 'interrupted'" class="text-accent-text">
        This recording was interrupted. It plays up to the last second that was saved.
      </p>
      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div class="flex min-w-0 flex-col gap-3">
          <StudioPreview
            v-if="style"
            :project="project"
            :style-value="style"
            :background-image="backgroundImage"
          />
          <p class="font-timecode text-sm text-muted-foreground">
            Recorded {{ project.tracks.find((t) => t.kind === "screen")?.width }} ×
            {{ project.tracks.find((t) => t.kind === "screen")?.height }} / {{ size }} /
            {{ project.tracks.some((t) => t.hasAudio) ? "with sound" : "no sound" }}
          </p>
        </div>
        <aside
          v-if="style"
          class="rounded-lg border bg-card p-5 lg:sticky lg:top-6"
          aria-label="Look of the video"
        >
          <StyleInspector
            v-model="style"
            :has-camera="hasCamera"
            :assets="assets ?? []"
            @upload="addBackground"
          />
          <p v-if="uploadError" role="alert" class="mt-3 text-sm text-destructive">
            {{ uploadError }}
          </p>
        </aside>
      </div>
    </template>

    <div v-else-if="loaded" class="flex flex-col items-start gap-4">
      <h1 class="font-expanded text-3xl">This project is not here</h1>
      <p class="text-muted-foreground">
        It may have been deleted, or it was recorded in another browser.
      </p>
      <Button as-child><RouterLink to="/">Go to projects</RouterLink></Button>
    </div>
  </div>
</template>
