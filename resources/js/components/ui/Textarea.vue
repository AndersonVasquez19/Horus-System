<script setup lang="ts">
import { cn } from '@/lib/utils';

interface Props {
  modelValue?: string | null;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  class?: string;
}

const props = withDefaults(defineProps<Props>(), {
  rows: 4,
  disabled: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();
</script>

<template>
  <textarea
    :id="props.id"
    :value="props.modelValue ?? ''"
    :placeholder="props.placeholder"
    :rows="props.rows"
    :disabled="props.disabled"
    :required="props.required"
    :class="
      cn(
        'flex w-full rounded-[8px] border border-input bg-card px-3 py-2 text-sm text-foreground shadow-card placeholder:text-subtle-foreground focus-visible:border-ring disabled:opacity-60',
        props.class
      )
    "
    @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  />
</template>
