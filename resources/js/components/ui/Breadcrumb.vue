<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { ChevronRight } from 'lucide-vue-next';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

defineProps<{ items: BreadcrumbItem[] }>();
</script>

<template>
  <nav aria-label="Ruta de navegación" class="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
    <template v-for="(item, idx) in items" :key="`${item.label}-${idx}`">
      <ChevronRight v-if="idx > 0" class="h-3.5 w-3.5 shrink-0 text-subtle-foreground/60" />
      <Link
        v-if="item.href && idx < items.length - 1"
        :href="item.href"
        class="truncate hover:text-foreground transition-colors"
      >
        {{ item.label }}
      </Link>
      <span v-else class="truncate font-medium text-foreground">{{ item.label }}</span>
    </template>
  </nav>
</template>
