<script setup lang="ts">
import { EllipsisVertical, Pencil, Trash2 } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Project } from "@/db/schema";
import { formatBytes } from "@/lib/format";
import DeleteProjectDialog from "./DeleteProjectDialog.vue";
import { projects } from "./services";

/** The project's own menu in the studio: its name and facts, rename and delete. */
const props = defineProps<{ project: Project }>();
const router = useRouter();

const screen = computed(() => props.project.tracks.find((t) => t.kind === "screen"));
const facts = computed(() =>
  [
    screen.value ? `${screen.value.width} × ${screen.value.height}` : null,
    formatBytes(props.project.sizeBytes),
    props.project.tracks.some((t) => t.hasAudio) ? "with sound" : "no sound",
  ]
    .filter(Boolean)
    .join(" / "),
);

const renaming = ref(false);
const deleting = ref(false);
const name = ref("");
const nameError = ref<string | null>(null);
watch(renaming, (open) => {
  if (open) {
    name.value = props.project.name;
    nameError.value = null;
  }
});

async function saveName(): Promise<void> {
  try {
    if (name.value !== props.project.name) await projects.rename(props.project.id, name.value);
    renaming.value = false;
  } catch (e) {
    nameError.value = e instanceof Error ? e.message : "The name could not be saved.";
  }
}

async function remove(): Promise<void> {
  await projects.remove(props.project.id);
  await router.push("/");
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon" aria-label="Project options">
        <EllipsisVertical aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <DropdownMenuLabel class="flex flex-col gap-0.5">
        <span class="truncate">{{ project.name }}</span>
        <span class="font-timecode text-xs font-normal text-muted-foreground">{{ facts }}</span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem @select="renaming = true"
        ><Pencil aria-hidden="true" />Rename</DropdownMenuItem
      >
      <DropdownMenuItem variant="destructive" @select="deleting = true">
        <Trash2 aria-hidden="true" />Delete this project
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>

  <Dialog v-model:open="renaming">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>Rename the project</DialogTitle>
        <DialogDescription>The name is used for the exported files too.</DialogDescription>
      </DialogHeader>
      <form class="flex flex-col gap-2" @submit.prevent="saveName">
        <Label for="project-name">Project name</Label>
        <Input
          id="project-name"
          v-model="name"
          maxlength="120"
          :aria-invalid="nameError ? 'true' : undefined"
          :aria-describedby="nameError ? 'name-error' : undefined"
        />
        <p v-if="nameError" id="name-error" role="alert" class="text-sm text-destructive">
          {{ nameError }}
        </p>
        <DialogFooter class="mt-2">
          <Button type="submit">Save the name</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
  <DeleteProjectDialog v-model:open="deleting" :name="project.name" @confirm="remove" />
</template>
