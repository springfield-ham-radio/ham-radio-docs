<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'

export type LightboxPayload = { src: string; alt: string }

const props = defineProps<{
  modelValue: LightboxPayload | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: LightboxPayload | null]
}>()

const open = computed(() => props.modelValue)

const panelRef = ref<HTMLElement | null>(null)

function close() {
  emit('update:modelValue', null)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close()
  }
}

watch(open, async (value) => {
  if (value) {
    document.body.style.overflow = 'hidden'
    await nextTick()
    panelRef.value?.querySelector<HTMLButtonElement>('[data-hb-lightbox-close]')?.focus()
  } else {
    document.body.style.overflow = ''
  }
})

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <Transition name="hb-lightbox-fade">
      <div v-if="open" class="hb-lightbox" data-testid="hb-lightbox">
        <button
          type="button"
          class="hb-lightbox__backdrop"
          aria-label="Close enlarged image"
          @click="close"
        />
        <div
          ref="panelRef"
          class="hb-lightbox__panel"
          role="dialog"
          aria-modal="true"
          :aria-label="open.alt"
          @click.stop
        >
          <button
            type="button"
            class="hb-lightbox__close"
            data-hb-lightbox-close
            aria-label="Close"
            @click="close"
          >
            <span aria-hidden="true">×</span>
          </button>
          <img
            class="hb-lightbox__img"
            :src="open.src"
            width="1600"
            height="1000"
            :alt="open.alt"
            decoding="async"
          />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>