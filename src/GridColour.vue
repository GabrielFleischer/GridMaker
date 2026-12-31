<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { ChromePicker } from 'vue-color'
import 'vue-color/style.css'
import { Check, ChevronDown, Palette } from '@lucide/vue'
import { dynamicHues, fixedPresets, hueDegrees, swatches, type DynamicHue, type FixedPreset } from './colours'
import { useLanguage } from './language'
import type { Settings } from './layout'

const { t } = useLanguage()
const props = defineProps<{
  /** Current grid colours and the last selection in each mode. */
  settings: Settings
}>()
const emit = defineEmits<{
  /** Apply a mode change or swatch selection together with its stroke colour. */
  change: [changes: Partial<Pick<Settings,
    'color' | 'fixedPreset' | 'customColour' | 'customHue' | 'highContrast' | 'dynamicHue'>>]
}>()

const expanded = ref(false)
const trigger = useTemplateRef('trigger')
const panel = useTemplateRef('panel')
const dynamic = computed(() => props.settings.highContrast)
const selected = computed(() => dynamic.value ? props.settings.dynamicHue : props.settings.fixedPreset)
const automatic = 'conic-gradient(#ff1744, #ffc444, #39ff14, #00bfff, #8048ff, #ff1493, #ff1744)'
const colours = computed(() => ({
  ...swatches,
  auto: automatic,
  custom: dynamic.value ? props.settings.customHue : props.settings.customColour,
}))
const presets = computed(() => {
  if (dynamic.value) {
    return dynamicHues.map(code => ({
      code,
      background: colours.value[code],
      change: { dynamicHue: code },
    }))
  }
  return fixedPresets.map(code => {
    const color = colours.value[code]
    return { code, background: color, change: { fixedPreset: code, color } }
  })
})
const custom = computed(() => selected.value === 'custom')

function label(code: FixedPreset | DynamicHue) {
  if (code === 'white' && dynamic.value) return t.value.greyscale
  if (code === 'custom') return t.value.customColour
  return t.value[code]
}

const sample = computed(() => {
  if (!dynamic.value) return props.settings.color
  const hue = props.settings.dynamicHue
  if (hue === 'auto') return automatic
  const color = colours.value[hue]
  const degrees = hueDegrees(color)
  if (degrees === undefined) return 'linear-gradient(120deg, black, white)'
  return `linear-gradient(120deg, hsl(${degrees} 100% 20%), hsl(${degrees} 100% 50%), hsl(${degrees} 100% 80%))`
})

async function reveal() {
  await nextTick()
  panel.value?.scrollIntoView({ block: 'nearest' })
}

function togglePicker() {
  expanded.value = !expanded.value
  if (expanded.value) void reveal()
}

function escape(event: KeyboardEvent) {
  if (!expanded.value) return
  event.stopPropagation()
  expanded.value = false
  trigger.value?.focus()
}

function choose(preset: typeof presets.value[number]) {
  emit('change', preset.change)
  if (preset.code === 'custom') void reveal()
}

function customColour(value: string) {
  const color = value.toLowerCase()
  if (dynamic.value) emit('change', { customHue: color })
  else emit('change', { color, customColour: color })
}
</script>

<template>
  <div class="grid-colour" ref="panel" @keydown.esc="escape">
    <button class="colour-trigger" ref="trigger" :aria-expanded="expanded"
      aria-controls="colour-picker" @click="togglePicker">
      {{ t.gridColour }}
      <span class="sample" :style="{ background: sample }" role="img"
        :aria-label="custom ? colours.custom : label(selected)"></span>
      <ChevronDown aria-hidden="true" />
    </button>
    <div v-if="expanded" id="colour-picker">
      <div class="options" role="group" :aria-label="t.gridColour">
        <button :aria-pressed="!dynamic" @click="emit('change', { highContrast: false })">{{ t.fixed }}</button>
        <button :aria-pressed="dynamic" @click="emit('change', { highContrast: true })">{{ t.dynamic }}</button>
      </div>
      <div class="presets" role="group" :aria-label="dynamic ? t.dynamic : t.fixed">
        <button v-for="preset in presets" :key="preset.code" :aria-label="label(preset.code)" :title="label(preset.code)"
          :aria-pressed="selected === preset.code" @click="choose(preset)">
          <span class="dot" :style="{ background: preset.background }">
            <Palette v-if="preset.code === 'custom'" :size="16" />
            <Check v-else-if="selected === preset.code" :size="16" :stroke-width="3" />
          </span>
        </button>
      </div>
      <div class="selection" aria-live="polite">{{ label(selected) }}</div>
      <ChromePicker v-if="custom" class="spectrum" :aria-label="t.customColour" disable-alpha
        :formats="['hex']" :model-value="colours.custom" @update:model-value="customColour" />
    </div>
  </div>
</template>

<style scoped>
.grid-colour { border: 1px solid var(--line); border-radius: 8px }
.colour-trigger {
  width: 100%;
  min-height: 42px;
  justify-content: flex-start;
  padding: 8px 12px;
  font-size: 13px;
}
.sample {
  margin-left: auto;
  width: 30px;
  height: 18px;
  border-radius: 5px;
  border: 1px solid #0002;
}
[aria-expanded=true] svg { transform: rotate(180deg) }
#colour-picker { border-top: 1px solid var(--line); padding: 12px }
.options { padding: 3px; gap: 2px; background: #eff3f3; border-radius: 9px }
.options button { border: 0; min-height: 34px; color: var(--muted) }
.options button[aria-pressed=true] {
  color: var(--accent);
  background: white;
  box-shadow: 0 1px 4px #142f2a1a;
}
.presets { display: flex; gap: 2px; margin: 10px -6px 1px }
.presets button { flex: 1; padding: 0; min-height: 44px }
.dot {
  display: grid;
  place-items: center;
  width: 29px;
  height: 29px;
  border-radius: 50%;
  border: 1px solid #0002;
}
.dot svg { color: white; mix-blend-mode: difference }
.presets button[aria-pressed=true] .dot { outline: 2px solid var(--accent); outline-offset: 2px }
.selection { font-size: 13px; text-align: center; font-weight: 600; color: var(--muted) }
.spectrum.vc-chrome-picker { width: 100%; margin-top: 12px; box-shadow: none; border-radius: 0 }
</style>
