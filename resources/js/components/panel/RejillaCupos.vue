<script setup lang="ts">
const props = defineProps<{
  ocupados: number;
  maximos: number;
}>();

const asientos = () => Array.from({ length: Math.min(props.maximos, 20) }, (_, i) => i < props.ocupados);
</script>

<template>
  <div class="flex items-center gap-2">
    <div class="flex items-center gap-1" :aria-label="`${ocupados} de ${maximos} cupos ocupados`">
      <span
        v-for="(lleno, i) in asientos()"
        :key="i"
        :class="[
          'h-2.5 w-2.5 rounded-full border transition-colors',
          lleno ? 'bg-primary border-primary' : 'bg-transparent border-border-strong',
        ]"
      />
    </div>
    <span class="text-xs font-medium text-muted-foreground tabular">{{ ocupados }}/{{ maximos }}</span>
  </div>
</template>
