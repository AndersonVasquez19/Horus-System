<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import type { Paginacion } from '@/types';

defineProps<{ paginacion: Paginacion<unknown> }>();
</script>

<template>
  <div v-if="paginacion.total > 0" class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 text-xs text-muted-foreground">
    <p class="tabular">{{ paginacion.from ?? 0 }}–{{ paginacion.to ?? 0 }} de {{ paginacion.total }}</p>
    <div class="flex flex-wrap gap-1">
      <template v-for="(link, idx) in paginacion.links" :key="idx">
        <Link
          v-if="link.url"
          :href="link.url"
          preserve-scroll
          :class="[
            'rounded-[6px] border px-2.5 py-1 transition-colors',
            link.active ? 'border-primary bg-primary text-white font-medium' : 'border-border bg-card text-foreground hover:bg-accent',
          ]"
        >
          {{ link.label.replace('&laquo; Previous', 'Anterior').replace('Next &raquo;', 'Siguiente') }}
        </Link>
        <span v-else class="rounded-[6px] border border-border px-2.5 py-1 opacity-50">
          {{ link.label.replace('&laquo; Previous', 'Anterior').replace('Next &raquo;', 'Siguiente') }}
        </span>
      </template>
    </div>
  </div>
</template>
