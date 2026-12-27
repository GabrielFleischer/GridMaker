<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { Check, ChevronDown, Globe } from '@lucide/vue'
import gb from 'flag-icons/flags/4x3/gb.svg'
import fr from 'flag-icons/flags/4x3/fr.svg'
import de from 'flag-icons/flags/4x3/de.svg'
import it from 'flag-icons/flags/4x3/it.svg'
import es from 'flag-icons/flags/4x3/es.svg'
import { languages, useLanguage } from './language'

const flags = { en: gb, fr, de, it, es }
const { choice, language, t } = useLanguage()
const picker = useTemplateRef('picker')
const trigger = useTemplateRef('trigger')
const open = ref(false)

onClickOutside(picker, () => { open.value = false })

function close() {
  open.value = false
  trigger.value?.focus()
}

function choose(code: string) {
  choice.value = code
  close()
}

function leave(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && !picker.value?.contains(event.relatedTarget)) {
    open.value = false
  }
}
</script>

<template>
  <div class="language" ref="picker" @keydown.esc.stop="close" @focusout="leave">
    <button ref="trigger" class="trigger" :aria-expanded="open" aria-controls="languages"
      :aria-label="t.language + ' · ' + languages[language].name"
      :title="t.language + ' · ' + languages[language].name" @click="open = !open">
      <img :src="flags[language]" alt="">
      <ChevronDown aria-hidden="true" />
    </button>
    <div v-show="open" class="choices" id="languages" role="group" :aria-label="t.language">
      <button :aria-pressed="choice === 'auto'" @click="choose('auto')">
        <Globe aria-hidden="true" />{{ t.automatic }}
        <Check v-if="choice === 'auto'" aria-hidden="true" />
      </button>
      <button v-for="(locale, code) in languages" :key="code" :lang="locale.tag"
        :aria-pressed="choice === code" @click="choose(code)">
        <img :src="flags[code]" alt="">{{ locale.name }}
        <Check v-if="choice === code" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.language { position: relative }
.trigger { width: 54px; height: 40px; color: var(--muted); gap: 6px }
.trigger[aria-expanded=true] { background: var(--soft); color: var(--accent) }
.trigger svg { width: 15px; height: 15px }
img { width: 24px; border-radius: 3px; box-shadow: 0 0 0 1px #0001 }
.choices {
  position: absolute;
  z-index: 2;
  top: calc(100% + 4px);
  right: 0;
  width: 238px;
  max-height: calc(100dvh - 86px);
  overflow-y: auto;
  padding: 6px;
  background: white;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 6px 20px #142e2a20;
}
.choices button {
  width: 100%;
  min-height: 40px;
  justify-content: flex-start;
  padding: 8px 10px;
  gap: 10px;
  text-align: left;
  white-space: normal;
}
.choices button:first-child { margin-bottom: 4px; font-size: 13px }
.choices button:focus-visible { outline-offset: -2px }
.choices button[aria-pressed=true] { background: var(--soft); color: var(--accent) }
.choices img { width: 20px }
.choices svg:last-child { margin-left: auto }
@media (max-width: 850px) {
  .trigger { width: 44px; height: 44px }
  .trigger svg { display: none }
  .choices button { min-height: 44px }
}
</style>
