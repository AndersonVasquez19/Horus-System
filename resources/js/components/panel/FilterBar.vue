<script setup lang="ts">
import { Search, X } from 'lucide-vue-next';
import Button from '@/components/ui/Button.vue';

defineProps<{
  modelValue?: string;
  placeholder?: string;
  hasActiveFilters?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  submit: [];
  clear: [];
}>();
</script>

<template>
  <form
    class="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 border-b border-border bg-muted/30 px-4 py-3"
    @submit.prevent="emit('submit')"
  >
    <div v-if="modelValue !== undefined" class="relative flex-1 min-w-[200px] max-w-sm">
      <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        :value="modelValue"
        type="text"
        :placeholder="placeholder || 'Buscar...'"
        class="flex h-9 w-full rounded-[8px] border border-border-strong bg-card pl-9 pr-3 text-sm text-foreground shadow-card placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      />
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <slot />
    </div>

    <div class="flex items-center gap-2 sm:ml-auto">
      <Button v-if="modelValue !== undefined" type="submit" variant="outline" size="sm">Filtrar</Button>
      <Button v-if="hasActiveFilters" type="button" variant="ghost" size="sm" @click="emit('clear')">
        <X class="h-3.5 w-3.5" /> Limpiar
      </Button>
    </div>
  </form>
</template>
