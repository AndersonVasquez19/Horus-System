<script setup lang="ts">
withDefaults(defineProps<{ conTrama?: boolean }>(), { conTrama: false });
</script>

<template>
  <div aria-hidden="true" class="w-full">
    <div class="listas-manta" />
    <div v-if="conTrama" class="trama-rombos h-3 w-full opacity-80" />
  </div>
</template>
