<script setup lang="ts">
import { ChevronDown, FileJson, Upload } from "@lucide/vue";
import { ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLiveQuery } from "@/composables/useLiveQuery";
import PresetCard from "@/features/presets/PresetCard.vue";
import { usePresets, type PresetEntry } from "@/features/presets/usePresets";
import { projects } from "@/features/projects/services";

const router = useRouter();
const gallery = usePresets();
const { data: recent } = useLiveQuery(() => projects.list());
const fileInput = ref<HTMLInputElement | null>(null);

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) await gallery.importFile(file);
}

/** Gives a project the preset's look (and the Export dialog its settings), then opens it. */
async function applyTo(entry: PresetEntry, projectId: string): Promise<void> {
  await projects.setStyle(projectId, gallery.apply(entry.preset));
  await router.push({ name: "project", params: { id: projectId } });
}
</script>

<template>
  <div class="mx-auto flex max-w-6xl flex-col gap-8 pt-4">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex max-w-[62ch] flex-col gap-2">
        <h1 class="text-3xl md:text-4xl">Presets</h1>
        <p class="text-muted-foreground">
          A preset is a saved look (aspect, backdrop, frame, camera bubble, cursor) and the export
          that suits where the video goes. Apply one to a project here or from the editor's library,
          or share it as a small JSON file.
        </p>
      </div>
      <Button size="lg" @click="fileInput?.click()">
        <Upload aria-hidden="true" />Import preset
      </Button>
      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        data-testid="preset-file"
        @change="onFile"
      />
    </div>

    <p v-if="gallery.error.value" role="alert" class="-mt-4 text-sm text-destructive">
      {{ gallery.error.value }}
    </p>
    <p v-else-if="gallery.message.value" role="status" class="-mt-4 text-sm text-success">
      {{ gallery.message.value }}
    </p>

    <template v-for="group in ['own', 'builtIn'] as const" :key="group">
      <section
        v-if="group === 'builtIn' || gallery.own.value.length"
        :aria-labelledby="`group-${group}`"
      >
        <h2 :id="`group-${group}`" class="mb-4 text-xl">
          {{ group === "own" ? "Yours" : "Built in" }}
        </h2>
        <ul class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4 md:gap-5">
          <PresetCard
            v-for="entry in gallery[group].value"
            :key="entry.key"
            :entry="entry"
            @download="gallery.downloadPreset(entry.preset)"
            @remove="gallery.remove(entry)"
          >
            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <Button variant="outline" size="sm" :disabled="!recent?.length">
                  Apply to<ChevronDown aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" class="max-w-72">
                <DropdownMenuLabel>Give a project this look</DropdownMenuLabel>
                <DropdownMenuItem
                  v-for="p in (recent ?? []).slice(0, 8)"
                  :key="p.id"
                  @select="applyTo(entry, p.id)"
                >
                  <span class="truncate">{{ p.name }}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </PresetCard>
        </ul>
      </section>
    </template>

    <section
      v-if="!gallery.own.value.length"
      class="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-input p-4 text-sm text-muted-foreground"
      aria-label="Your presets"
    >
      <FileJson class="size-5 shrink-0" aria-hidden="true" />
      <p class="min-w-0 flex-1">
        Your own presets show here: save a look with
        <strong class="text-foreground">Save this look</strong> in the editor's library, or import a
        <code>.framecraft.json</code> file. The format is described by a
        <a class="text-link underline underline-offset-2" href="/schemas/preset-v1.json"
          >JSON Schema</a
        >.
      </p>
      <Button v-if="!recent?.length" as-child variant="link">
        <RouterLink to="/record">Record something first</RouterLink>
      </Button>
    </section>
  </div>
</template>
