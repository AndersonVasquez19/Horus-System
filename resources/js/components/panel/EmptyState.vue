<script setup lang="ts">
import type { Component } from 'vue';
import { Inbox } from 'lucide-vue-next';

defineProps<{
  title: string;
  description?: string;
  icon?: Component;
}>();
</script>

<template>
  <div class="flex flex-col items-center justify-center py-12 px-6 text-center">
    <div class="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <component :is="icon || Inbox" class="h-5 w-5" />
    </div>
    <p class="text-sm font-semibold text-foreground">{{ title }}</p>
    <p v-if="description" class="mt-1 max-w-sm text-xs text-muted-foreground leading-relaxed">{{ description }}</p>
    <div v-if="$slots.default" class="mt-4 flex items-center gap-2">
      <slot />
    </div>
  </div>
</template>
