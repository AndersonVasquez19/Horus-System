<script setup lang="ts">
import { cn } from '@/lib/utils';

const props = defineProps<{
  title?: string;
  description?: string;
  class?: string;
  bodyClass?: string;
}>();
</script>

<template>
  <section :class="cn('rounded-[12px] border border-border bg-card shadow-card overflow-hidden', props.class)">
    <div v-if="title || $slots.actions" class="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-5 py-3.5">
      <div class="min-w-0">
        <h2 v-if="title" class="text-sm font-semibold text-foreground">{{ title }}</h2>
        <p v-if="description" class="text-xs text-muted-foreground mt-0.5">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex items-center gap-2 shrink-0">
        <slot name="actions" />
      </div>
    </div>
    <div :class="cn('p-5', props.bodyClass)">
      <slot />
    </div>
  </section>
</template>
