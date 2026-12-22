<script setup lang="ts">
import { CLASES_TONO, estado } from '@/lib/estados';
import { cn } from '@/lib/utils';

const props = defineProps<{
  dominio: string;
  valor: string;
  class?: string;
}>();

const info = () => estado(props.dominio, props.valor);
</script>

<template>
  <span
    :class="
      cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        CLASES_TONO[info().tono].wrap,
        props.class
      )
    "
  >
    <span :class="cn('h-1.5 w-1.5 rounded-full', CLASES_TONO[info().tono].dot)" aria-hidden="true" />
    {{ info().etiqueta }}
  </span>
</template>
