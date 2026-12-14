<script setup lang="ts">
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
</script>

<template>
  <div class="mx-auto flex max-w-xl flex-col items-start gap-4">
    <h1 class="font-expanded text-3xl md:text-4xl">This page is not here</h1>
    <p class="text-muted-foreground">The address may be mistyped, or the page has moved.</p>
    <Button as-child>
      <RouterLink to="/">Go to projects</RouterLink>
    </Button>
  </div>
</template>
