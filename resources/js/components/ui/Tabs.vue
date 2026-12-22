<script setup lang="ts">
import { TabsRoot } from 'reka-ui';

const props = defineProps<{
  modelValue?: string;
  defaultValue?: string;
  class?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();
</script>

<template>
  <TabsRoot
    :model-value="props.modelValue"
    :default-value="props.defaultValue"
    :class="props.class"
    @update:model-value="(v) => emit('update:modelValue', String(v))"
  >
    <slot />
  </TabsRoot>
</template>
