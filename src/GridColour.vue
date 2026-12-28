<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { ChromePicker } from 'vue-color'
import 'vue-color/style.css'
import { Check, ChevronDown, Contrast } from '@lucide/vue'
import { useLanguage } from './language'

const { t } = useLanguage()
const colour = defineModel<string>('colour', { required: true })
const inverted = defineModel<boolean>('inverted', { required: true })
const presets = ['#ffffff', '#000000', '#f05252', '#ffc444', '#36c887', '#4185ee']
const expanded = ref(false)
const trigger = useTemplateRef('trigger')
const panel = useTemplateRef('panel')

async function togglePicker() {
  expanded.value = !expanded.value
  if (expanded.value) {
    await nextTick()
    panel.value?.scrollIntoView({ block: 'nearest' })
  }
}

function close() {
  expanded.value = false
  trigger.value?.focus()
}

function toggleInverted() {
  inverted.value = !inverted.value
  close()
}

function escape(event: KeyboardEvent) {
  if (!expanded.value) return
  event.stopPropagation()
  close()
}

function choose(value: string) {
  inverted.value = false
  colour.value = value.toLowerCase()
}
</script>

<template>
  <div class="grid-colour" ref="panel" @keydown.esc="escape">
    <button class="colour-trigger" ref="trigger" :aria-expanded="expanded"
      aria-controls="colour-picker" @click="togglePicker">
      {{ t.gridColour }}
      <span class="sample" :class="{ inverted }" :style="{ backgroundColor: colour }"
        :aria-label="inverted ? t.inverted : colour" role="img"></span>
      <ChevronDown aria-hidden="true" />
    </button>
    <div v-if="expanded" id="colour-picker" role="group" :aria-label="t.gridColour">
      <ChromePicker class="spectrum" :aria-label="t.customColour" disable-alpha
        :formats="['hex']" :model-value="colour" @update:model-value="choose" />
      <div class="presets">
        <button v-for="value in presets" :key="value" :aria-label="t.useColour + ' ' + value"
          :style="{ background: value, color: value === '#000000' ? 'white' : '#222' }" :aria-pressed="!inverted && colour === value"
          @click="choose(value); close()">
          <Check v-if="!inverted && colour === value" :size="15" :stroke-width="3" />
        </button>
      </div>
      <button class="invert" :aria-pressed="inverted" @click="toggleInverted">
        <Contrast />{{ t.inverted }}
        <Check v-if="inverted" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.grid-colour { border: 1px solid var(--line); border-radius: 8px }
.colour-trigger, .invert {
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
.inverted { background-image: linear-gradient(135deg, #222 50%, white 50%) }
[aria-expanded=true] svg { transform: rotate(180deg) }
.spectrum.vc-chrome-picker { width: 100%; box-shadow: none; border-radius: 0 }
.presets {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  padding: 10px 6px 4px;
  border-top: 1px solid var(--line);
}
.presets > * {
  margin: auto;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid #0002;
}
.presets button[aria-pressed=true], .presets button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.invert { margin-top: 6px }
.invert svg + svg { margin-left: auto }
.invert[aria-pressed=true] { background: var(--soft); color: var(--accent) }
</style>
