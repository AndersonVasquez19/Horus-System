<script setup lang="ts">
import { cn } from '@/lib/utils';

interface Props {
  modelValue?: string | number | null;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  class?: string;
  id?: string;
  required?: boolean;
  autocomplete?: string;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  maxlength?: string | number;
}

const props = withDefaults(defineProps<Props>(), {
  type: 'text',
  disabled: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();
</script>

<template>
  <input
    :id="props.id"
    :type="props.type"
    :value="props.modelValue ?? ''"
    :placeholder="props.placeholder"
    :disabled="props.disabled"
    :required="props.required"
    :autocomplete="props.autocomplete"
    :min="props.min"
    :max="props.max"
    :step="props.step"
    :maxlength="props.maxlength"
    :class="
      cn(
        'flex h-9 w-full rounded-[8px] border border-input bg-card px-3 py-2 text-sm text-foreground shadow-card placeholder:text-subtle-foreground focus-visible:border-ring disabled:opacity-60',
        props.class
      )
    "
    @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  />
</template>
