<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";

const props = defineProps<{ blob: Blob | undefined }>();
const url = ref<string | null>(null);

watch(
  () => props.blob,
  (blob) => {
    if (url.value) URL.revokeObjectURL(url.value);
    url.value = blob ? URL.createObjectURL(blob) : null;
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value);
});
</script>

<template>
  <img v-if="url" :src="url" alt="" class="h-full w-full object-cover" />
  <div v-else class="h-full w-full bg-stage" />
</template>
