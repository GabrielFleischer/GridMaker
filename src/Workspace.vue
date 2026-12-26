<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { Image, Minus, Plus, Maximize, Move, Eye, EyeOff } from '@lucide/vue'
import { gridPath } from './grid'
import { layout, ruler, type Settings } from './layout'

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
const visible = ref(true)
const available = ref({ width: 0, height: 0 })
useResizeObserver(viewport, ([entry]) => { available.value = entry.contentRect })
const width = computed(() => props.image.naturalWidth)
const height = computed(() => props.image.naturalHeight)
const ratio = computed(() => Math.min(available.value.width / width.value,
  available.value.height / height.value) * zoom.value)
const path = computed(() => props.plan.error ? '' :
  gridPath(width.value, height.value, props.plan.cell, props.settings))
const bar = computed(() => ruler(width.value, height.value, props.plan, props.settings))
watch(() => props.image, () => { zoom.value = 1; visible.value = true })

let drag: { x: number, y: number, id: number } | undefined
function start(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  const target = event.currentTarget as SVGSVGElement
  target.setPointerCapture(event.pointerId)
  drag = { x: props.settings.x - event.clientX / ratio.value,
    y: props.settings.y - event.clientY / ratio.value, id: event.pointerId }
  visible.value = true
}

function move(event: PointerEvent) {
  if (drag?.id === event.pointerId) {
    emit('move', drag.x + event.clientX / ratio.value, drag.y + event.clientY / ratio.value)
  }
}

function nudge(event: KeyboardEvent) {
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
      <button :aria-label="visible ? 'Hide grid preview' : 'Show grid preview'"
        :title="visible ? 'Hide grid preview' : 'Show grid preview'" @click="visible = !visible">
        <Eye v-if="visible" /><EyeOff v-else />
      </button>
    </div>
    <div class="stage">
      <div ref="viewport" class="viewport">
        <svg class="art" tabindex="0" aria-label="Drag or use arrow keys to move the grid"
          :width="width * ratio" :height="height * ratio" :viewBox="`0 0 ${width} ${height}`"
          @pointerdown="start" @pointermove="move" @lostpointercapture="drag = undefined" @keydown="nudge">
          <image :href="image.src" :width :height />
          <path v-if="visible" :d="path" :stroke="settings.color" :stroke-width="settings.weight"
            :opacity="settings.opacity / 100" fill="none" />
          <g v-if="bar" :transform="`translate(${bar.x} ${bar.y}) scale(${bar.font})`">
            <rect :width="bar.box / bar.font" height="3" fill="black" opacity=".75" />
            <text :x="bar.box / bar.font / 2" y="1.35" fill="white" font-size="1"
              font-weight="bold" text-anchor="middle">{{ bar.label }}</text>
            <path :d="`M1 2v.5M1 2.25h${bar.length / bar.font}M${1 + bar.length / bar.font} 2v.5`"
              stroke="white" stroke-width=".125" />
          </g>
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
      <span><Move :size="16" />Drag to move the grid</span>
      <div class="zoom">
        <button aria-label="Zoom out" :disabled="zoom <= 0.5" @click="zoom -= 0.25"><Minus /></button>
        <output>{{ Math.round(zoom * 100) }}%</output>
        <button aria-label="Zoom in" :disabled="zoom >= 4" @click="zoom += 0.25"><Plus /></button>
        <button aria-label="Fit image" title="Fit image" @click="zoom = 1"><Maximize /></button>
      </div>
    </div>
  </section>
</template>
