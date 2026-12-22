<script setup lang="ts">
import Breadcrumb, { type BreadcrumbItem } from '@/components/ui/Breadcrumb.vue';

defineProps<{
  titulo: string;
  descripcion?: string;
  breadcrumbs?: BreadcrumbItem[];
}>();
</script>

<template>
  <div class="mb-6 space-y-2">
    <Breadcrumb v-if="breadcrumbs && breadcrumbs.length > 0" :items="breadcrumbs" />
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div class="min-w-0">
        <h1 class="text-[1.6rem] font-semibold tracking-[-0.02em] text-foreground leading-tight truncate">
          {{ titulo }}
        </h1>
        <p v-if="descripcion" class="text-sm text-muted-foreground mt-0.5">{{ descripcion }}</p>
      </div>
      <div v-if="$slots.default" class="flex flex-wrap items-center gap-2 shrink-0">
        <slot />
      </div>
    </div>
  </div>
</template>
