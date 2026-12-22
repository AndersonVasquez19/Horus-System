<script setup lang="ts">
import Label from './Label.vue';

defineProps<{
  label: string;
  forId?: string;
  error?: string;
  hint?: string;
  required?: boolean;
}>();
</script>

<template>
  <div class="space-y-1.5">
    <Label :for="forId" class="flex items-center gap-1">
      <span>{{ label }}</span>
      <span v-if="required" class="text-danger-solid" aria-hidden="true">*</span>
    </Label>
    <slot />
    <p v-if="error" class="text-xs font-medium text-danger-fg" role="alert">{{ error }}</p>
    <p v-else-if="hint" class="text-[11px] text-subtle-foreground">{{ hint }}</p>
  </div>
</template>
