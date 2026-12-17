<script setup lang="ts">
import { FileVideo } from "@lucide/vue";
import { ref } from "vue";
import { useRouter } from "vue-router";
import { Button, type ButtonVariants } from "@/components/ui/button";
import { IMPORT_ACCEPT, ImportError, importVideoFile } from "./import";

/** Imports a video file (MP4, WebM, MOV) as a project and opens it in the studio. */
withDefaults(
  defineProps<{ variant?: ButtonVariants["variant"]; size?: ButtonVariants["size"] }>(),
  {
    variant: "outline",
    size: "lg",
  },
);
const router = useRouter();
const input = ref<HTMLInputElement | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);

async function onFile(event: Event): Promise<void> {
  const el = event.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = "";
  if (!file) return;
  busy.value = true;
  error.value = null;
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
  <div class="flex flex-col gap-1.5">
    <Button
      :variant="variant"
      :size="size"
      :disabled="busy"
      :aria-busy="busy"
      @click="input?.click()"
    >
      <FileVideo aria-hidden="true" />{{ busy ? "Importing" : "Import a video" }}
    </Button>
    <input
      ref="input"
      type="file"
      :accept="IMPORT_ACCEPT"
      class="sr-only"
      tabindex="-1"
      aria-hidden="true"
      data-testid="import-file"
      @change="onFile"
    />
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
  </div>
</template>
