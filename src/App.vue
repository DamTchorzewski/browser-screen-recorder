<script setup lang="ts">
import AppShell from "@/app/AppShell.vue";
import { usePreferencesStore } from "@/stores/preferences";

usePreferencesStore();
</script>

<template>
  <AppShell />
</template>
