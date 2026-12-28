<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useObjectUrl, useResizeObserver } from '@vueuse/core'
import { Image, Minus, Plus, Maximize, Move } from '@lucide/vue'
import { useLanguage } from './language'
import { invertedInk } from './inverted'
import { gridPath } from './grid'
import { layout, type Settings } from './layout'

const { t } = useLanguage()
const props = defineProps<{
  /** Decoded local image. */
  image: HTMLImageElement
  /** Display name of the current file. */
  name: string
  /** Current grid appearance and output settings. */
  settings: Settings
  /** Calculated sheet bounds and grid spacing. */
  plan: ReturnType<typeof layout>
}>()
const emit = defineEmits<{
  /** Move the grid to a source pixel offset. */
  move: [x: number, y: number]
}>()
const viewport = useTemplateRef('viewport')
const zoom = ref(1)
const available = ref({ width: 0, height: 0 })
useResizeObserver(viewport, ([entry]) => { available.value = entry.contentRect })
const width = computed(() => props.image.naturalWidth)
const height = computed(() => props.image.naturalHeight)
const ratio = computed(() => Math.min(available.value.width / width.value,
  available.value.height / height.value) * zoom.value)
const path = computed(() => !props.settings.gridEnabled || props.plan.error ? '' :
  gridPath(width.value, height.value, props.plan.cell, props.settings))
watch(() => props.image, () => { zoom.value = 1 })

// Reuse the same texture as the grid moves or changes shape.
const ink = ref<Blob>()
const inkUrl = useObjectUrl(ink)
watch(() => props.settings.gridEnabled && props.settings.inverted && props.image,
  (source, _, onCleanup) => {
    ink.value = undefined
    if (!source) return
    let cancelled = false
    onCleanup(() => { cancelled = true })
    invertedInk(source).toBlob(blob => {
      if (!cancelled && blob) ink.value = blob
    })
  }, { immediate: true })

let drag: { x: number, y: number, id: number } | undefined
function start(event: PointerEvent) {
  if (!props.settings.gridEnabled || event.button !== 0 || !event.isPrimary) return
  const target = event.currentTarget as SVGSVGElement
  target.setPointerCapture(event.pointerId)
  drag = { x: props.settings.x - event.clientX / ratio.value,
    y: props.settings.y - event.clientY / ratio.value, id: event.pointerId }
}

function move(event: PointerEvent) {
  if (props.settings.gridEnabled && drag?.id === event.pointerId) {
    emit('move', drag.x + event.clientX / ratio.value, drag.y + event.clientY / ratio.value)
  }
}

function nudge(event: KeyboardEvent) {
  if (!props.settings.gridEnabled) return
  const step = event.shiftKey ? 10 : 1
  const delta: Record<string, number[]> = {
    ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowDown: [0, step], ArrowUp: [0, -step],
  }
  if (event.key in delta) {
    event.preventDefault()
    const [x, y] = delta[event.key]
    emit('move', props.settings.x + x, props.settings.y + y)
  }
}
</script>

<template>
  <section class="workspace">
    <div class="file">
      <Image :size="17" /><strong>{{ name }}</strong><span>{{ width }} × {{ height }} px</span>
    </div>
    <div class="stage">
      <div ref="viewport" class="viewport">
        <svg class="art" :class="{ movable: settings.gridEnabled }" :tabindex="settings.gridEnabled ? 0 : -1"
          :aria-label="settings.gridEnabled ? t.moveKeys : name"
          :width="width * ratio" :height="height * ratio" :viewBox="`0 0 ${width} ${height}`"
          @pointerdown="start" @pointermove="move" @lostpointercapture="drag = undefined" @keydown="nudge">
          <image :href="image.src" :width :height />
          <defs v-if="inkUrl">
            <pattern id="inverted-ink" patternUnits="userSpaceOnUse" :width :height>
              <image :href="inkUrl" :width :height />
            </pattern>
          </defs>
          <path v-if="path" :d="path" :stroke="settings.inverted ? 'url(#inverted-ink) black' : settings.color" :stroke-width="settings.weight"
            :opacity="settings.opacity / 100" fill="none" />
          <g v-if="settings.format === 'PDF' && !plan.error" stroke="#ffb428"
            :stroke-width="2 / ratio" :stroke-dasharray="`${8 / ratio} ${5 / ratio}`">
            <line v-for="i in plan.columns - 1" :key="'x'+i"
              :x1="i * plan.tileWidth" :x2="i * plan.tileWidth" y1="0" :y2="height" />
            <line v-for="i in plan.rows - 1" :key="'y'+i"
              :y1="i * plan.tileHeight" :y2="i * plan.tileHeight" x1="0" :x2="width" />
          </g>
        </svg>
      </div>
    </div>
    <div class="toolbar">
      <span v-if="settings.gridEnabled"><Move :size="16" />{{ t.moveGrid }}</span>
      <div class="zoom">
        <button :aria-label="t.zoomOut" :disabled="zoom <= 0.5" @click="zoom -= 0.25"><Minus /></button>
        <output>{{ Math.round(zoom * 100) }}%</output>
        <button :aria-label="t.zoomIn" :disabled="zoom >= 4" @click="zoom += 0.25"><Plus /></button>
        <button :aria-label="t.fitImage" :title="t.fitImage" @click="zoom = 1"><Maximize /></button>
      </div>
    </div>
  </section>
</template>
