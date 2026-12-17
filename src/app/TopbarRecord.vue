<script setup lang="ts">
import { ChevronDown, FileVideo, MonitorUp } from "@lucide/vue";
import { ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IMPORT_ACCEPT } from "@/features/projects/import-accept";

/** The record button of the top bar, with a chevron for the other ways in: record the screen or import a video. */
const route = useRoute();
const router = useRouter();
const input = ref<HTMLInputElement | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);

async function onFile(event: Event): Promise<void> {
  const el = event.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = "";
  if (!file) return;
  busy.value = true;
  error.value = null;
  // The importer brings the demuxer: loaded only when a file is picked.
  const { ImportError, importVideoFile } = await import("@/features/projects/import");
  try {
    const id = await importVideoFile(file);
    await router.push({ name: "project", params: { id } });
  } catch (e) {
    error.value = e instanceof ImportError ? e.message : "The video could not be imported.";
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="relative flex h-10 items-stretch rounded-xl border border-input bg-background/40">
    <RouterLink
      to="/record"
      class="grid w-11 place-items-center rounded-l-xl hover:bg-hover aria-[current=page]:bg-secondary"
      :aria-current="route.name === 'record' ? 'page' : undefined"
      aria-label="Record"
      title="Record"
    >
      <!-- The record ring: the signature around the red dot. -->
      <span class="bg-ember grid size-6 place-items-center rounded-full" aria-hidden="true">
        <span class="grid size-[1.125rem] place-items-center rounded-full bg-card">
          <span class="size-2.5 rounded-full bg-record" />
        </span>
      </span>
    </RouterLink>
    <DropdownMenu>
      <DropdownMenuTrigger
        class="grid w-8 place-items-center rounded-r-xl border-l border-input text-muted-foreground hover:bg-hover hover:text-foreground"
        aria-label="More ways to start"
        :aria-busy="busy"
      >
        <ChevronDown class="size-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" class="w-52">
        <DropdownMenuItem as-child>
          <RouterLink to="/record"><MonitorUp aria-hidden="true" />Record the screen</RouterLink>
        </DropdownMenuItem>
        <DropdownMenuItem :disabled="busy" @select="input?.click()">
          <FileVideo aria-hidden="true" />{{ busy ? "Importing" : "Import a video" }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <input
      ref="input"
      type="file"
      :accept="IMPORT_ACCEPT"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      data-testid="topbar-import-file"
      @change="onFile"
    />
    <p
      v-if="error"
      role="alert"
      class="absolute top-full left-1/2 mt-2 w-64 -translate-x-1/2 rounded-md bg-popover p-2 text-sm text-destructive shadow-md"
    >
      {{ error }}
    </p>
  </div>
</template>
