<script setup lang="ts">
import { Trash2 } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLiveQuery } from "@/composables/useLiveQuery";
import DeleteProjectDialog from "@/features/projects/DeleteProjectDialog.vue";
import StudioPreview from "@/features/editor/StudioPreview.vue";
import LibraryPanel from "@/features/editor/LibraryPanel.vue";
import StyleInspector from "@/features/editor/StyleInspector.vue";
import AutoZoomCard from "@/features/editor/AutoZoomCard.vue";
import PhoneStudio from "@/features/editor/phone/PhoneStudio.vue";
import { usePhone } from "@/composables/usePhone";
import TimelinePanel, { type TimelineSelection } from "@/features/editor/TimelinePanel.vue";
import { usePlayback } from "@/features/editor/usePlayback";
import { updateZoom } from "@/engine/timeline/edit";
import { useProjectEdit } from "@/features/editor/useProjectEdit";
import { useAutoZoom } from "@/features/editor/useAutoZoom";
import { useQuietCut } from "@/features/editor/useQuietCut";
import { useSmartBlur } from "@/features/editor/useSmartBlur";
import { addBlur, moveBlur, type BlurBox } from "@/engine/timeline/blur";
import ExportDialog from "@/features/export/ExportDialog.vue";
import { useProjectStyle } from "@/features/editor/useProjectStyle";
import { projects } from "@/features/projects/services";
import { formatBytes } from "@/lib/format";

const props = defineProps<{ id: string }>();
const phone = usePhone();
const router = useRouter();
const { data: project, loaded } = useLiveQuery(() => projects.get(props.id), [() => props.id]);

const { data: assets } = useLiveQuery(() => projects.listAssets());
const { data: recordings } = useLiveQuery(() => projects.list());
const history = useProjectEdit(project);
const playback = usePlayback(project, history.edit);
const selection = ref<TimelineSelection>(null);
const aimed = computed(() =>
  selection.value?.kind === "zoom"
    ? (history.edit.value?.zooms.find((z) => z.id === selection.value?.id) ?? null)
    : null,
);
function aim(x: number, y: number, done: boolean): void {
  const e = history.edit.value;
  const z = aimed.value;
  if (!e || !z) return;
  history.apply(updateZoom(e, z.id, { x, y }, playback.duration.value), `aim-${z.id}`);
  if (done) history.endGroup();
}
const selectedBlur = computed(() =>
  selection.value?.kind === "blur"
    ? (history.edit.value?.blurs.find((b) => b.id === selection.value?.id) ?? null)
    : null,
);
function placeBlur(box: BlurBox, done: boolean): void {
  const e = history.edit.value;
  const b = selectedBlur.value;
  if (!e || !b) return;
  history.apply(moveBlur(e, b.id, playback.time.value, box), `place-${b.id}`);
  if (done) history.endGroup();
}
const smartBlur = useSmartBlur(project, history, playback);
function addBlurAtPlayhead(): void {
  const e = history.edit.value;
  if (!e) return;
  const added = addBlur(e, playback.time.value, playback.duration.value);
  if (history.apply(added.edit)) selection.value = { kind: "blur", id: added.id };
}
async function hideText(): Promise<void> {
  const ids = await smartBlur.hideText(playback.screen.value);
  const first = ids[0];
  if (first) selection.value = { kind: "blur", id: first };
}
const { style, backgroundImage, addBackground, uploadError } = useProjectStyle(project);
const autoZoom = useAutoZoom(project, style, history);
const quietCut = useQuietCut(project, history);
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
  <PhoneStudio
    v-if="project && phone && style"
    v-model:style-value="style"
    v-model:selection="selection"
    :project="project"
    :background-image="backgroundImage"
    :playback="playback"
    :history="history"
    :auto-zoom="autoZoom"
    :quiet-cut="quietCut"
    :smart-blur="smartBlur"
    :assets="assets ?? []"
    :aim="aimed"
    :blur="selectedBlur"
    :has-camera="hasCamera"
    :can-hide-text="smartBlur.canHideText"
    @aim="aim"
    @blur-box="placeBlur"
    @upload="addBackground"
    @hide-text="hideText"
  />
  <template v-else-if="project">
    <Teleport v-if="style && history.edit.value" to="#topbar-actions" defer>
      <span
        class="hidden items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-medium md:flex"
        role="status"
      >
        <span
          class="size-2 rounded-full"
          :class="project.status === 'interrupted' ? 'bg-warning' : 'bg-success'"
          aria-hidden="true"
        />
        {{ project.status === "interrupted" ? "Interrupted" : "Ready" }}
      </span>
      <ExportDialog :project="project" :style-value="style" :edit="history.edit.value" />
    </Teleport>

    <h1 class="sr-only">{{ project.name }}</h1>
    <div
      class="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[15rem_minmax(0,1fr)_19rem]"
    >
      <aside
        v-if="style"
        class="panel order-3 p-4 lg:col-span-2 xl:sticky xl:top-[5.25rem] xl:order-none xl:col-span-1"
        aria-label="Library"
      >
        <LibraryPanel
          v-model="style"
          :current="project"
          :recordings="recordings ?? []"
          :assets="assets ?? []"
          :can-hide-text="smartBlur.canHideText"
          :blur-busy="smartBlur.running.value"
          @upload="addBackground"
          @add-blur="addBlurAtPlayhead"
          @hide-text="hideText"
        />
      </aside>

      <div class="flex min-w-0 flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <form class="flex min-w-0 flex-1 flex-col" @submit.prevent="saveName">
            <Label for="project-name" class="sr-only">Project name</Label>
            <Input
              id="project-name"
              v-model="name"
              maxlength="120"
              class="h-9 max-w-xl border-transparent bg-transparent px-2 text-base font-semibold shadow-none hover:border-input dark:bg-transparent"
              :aria-invalid="nameError ? 'true' : undefined"
              :aria-describedby="nameError ? 'name-error' : undefined"
              @blur="saveName"
            />
            <p v-if="nameError" id="name-error" role="alert" class="px-2 text-sm text-destructive">
              {{ nameError }}
            </p>
          </form>
          <span class="font-timecode hidden text-xs text-muted-foreground sm:inline">
            {{ project.tracks.find((t) => t.kind === "screen")?.width }} ×
            {{ project.tracks.find((t) => t.kind === "screen")?.height }} / {{ size }} /
            {{ project.tracks.some((t) => t.hasAudio) ? "with sound" : "no sound" }}
          </span>
          <DeleteProjectDialog :name="project.name" @confirm="remove">
            <Button variant="ghost" size="icon-sm" aria-label="Delete this project">
              <Trash2 aria-hidden="true" />
            </Button>
          </DeleteProjectDialog>
        </div>
        <p
          v-if="project.status === 'interrupted'"
          class="rounded-md bg-secondary px-3 py-2 text-sm text-warning"
        >
          This recording was interrupted. It plays up to the last second that was saved.
        </p>
        <StudioPreview
          v-if="style"
          :project="project"
          :style-value="style"
          :background-image="backgroundImage"
          :playback="playback"
          :aim="aimed"
          :blur="selectedBlur"
          @aim="aim"
          @blur-box="placeBlur"
        />
        <TimelinePanel
          v-model:selection="selection"
          :project="project"
          :playback="playback"
          :history="history"
          :auto-zoom="autoZoom"
          :quiet-cut="quietCut"
          :smart-blur="smartBlur"
        />
      </div>

      <aside
        v-if="style"
        class="panel p-4 lg:sticky lg:top-[5.25rem]"
        aria-label="Look of the video"
      >
        <StyleInspector
          v-model="style"
          :has-camera="hasCamera"
          :has-cursor="!!project.cursor"
          :assets="assets ?? []"
          @upload="addBackground"
        />
        <p v-if="uploadError" role="alert" class="mt-3 text-sm text-destructive">
          {{ uploadError }}
        </p>
        <section class="mt-5 border-t border-border pt-5" aria-labelledby="insp-auto">
          <h2 id="insp-auto" class="mb-3 text-sm font-semibold">Auto-zoom and redact</h2>
          <AutoZoomCard
            :project="project"
            :history="history"
            :auto-zoom="autoZoom"
            @select-blur="(id) => (selection = { kind: 'blur', id })"
          />
        </section>
      </aside>
    </div>
  </template>

  <div v-else-if="loaded" class="mx-auto flex max-w-xl flex-col items-start gap-4 py-16">
    <h1 class="text-2xl">This project is not here</h1>
    <p class="text-muted-foreground">
      It may have been deleted, or it was recorded in another browser.
    </p>
    <Button as-child><RouterLink to="/">Go to projects</RouterLink></Button>
  </div>
</template>
