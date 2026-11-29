<script setup lang="ts">
const { src, alt, loading = 'lazy' } = defineProps<{
  src: string
  alt: string
  loading?: 'eager' | 'lazy'
}>()

const emit = defineEmits<{
  enlarge: [payload: { src: string; alt: string }]
}>()
</script>

<template>
  <button
    type="button"
    class="hb-shot-enlarge"
    :aria-label="`View larger image: ${alt}`"
    @click="emit('enlarge', { src, alt })"
  >
    <img :src="src" width="1600" height="1000" :alt="alt" :loading="loading" decoding="async" />
  </button>
</template>