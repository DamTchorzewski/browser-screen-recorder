<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import type { Asset } from "@/db/schema";

/** A background image from the assets table, shown small. */
const props = defineProps<{ asset: Asset }>();
const url = ref<string | null>(null);

watch(
  () => props.asset.blob,
  (blob) => {
    if (url.value) URL.revokeObjectURL(url.value);
    url.value = URL.createObjectURL(blob);
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value);
});
</script>

<template>
  <img v-if="url" :src="url" alt="" class="h-full w-full object-cover" />
</template>
