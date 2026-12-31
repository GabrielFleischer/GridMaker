<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { Download, Upload, RotateCcw, Hexagon, Grid2X2, Check, ChevronDown,
  SlidersHorizontal, FileDown, RectangleHorizontal, RectangleVertical,
  LoaderCircle, FileImage, X, Settings2 } from '@lucide/vue'
import GridColour from './GridColour.vue'
import LanguagePicker from './LanguagePicker.vue'
import { useLanguage } from './language'
import Workspace from './Workspace.vue'
import Slider from './Slider.vue'
import { defaults, layout, papers, setPrintScale, tile, type Settings } from './layout'
import { useContrast } from './useContrast'
import { describeError, download } from './export'
import blank from './blank.svg'

const { t } = useLanguage()

const compact = useMediaQuery('(max-width: 850px)')
const optionsOpen = ref(false)
const optionsButton = useTemplateRef('optionsButton')
watch(compact, () => { optionsOpen.value = false })

function closeOptions() {
  if (!optionsOpen.value) return
  optionsOpen.value = false
  optionsButton.value?.focus()
}

const picker = useTemplateRef('picker')
const image = shallowRef<HTMLImageElement>()
const filename = ref('')
const displayName = computed(() => filename.value || t.value.blank)
const settings = reactive(defaults(1536))
const message = ref<'' | 'unsupported' | 'openFailed' | 'downloadFailed'>('')
const busy = ref(false)
const dragging = ref(false)
const formats = ['PDF', 'PNG', 'JPEG'] as const
const width = computed(() => image.value?.naturalWidth || 1536)
const height = computed(() => image.value?.naturalHeight || 1024)
const pdf = computed(() => settings.format === 'PDF')
const plan = computed(() => layout(width.value, height.value, settings))
const { overlay, pending, failed, diagnostics, retry } = useContrast(image, settings,
  computed(() => plan.value.error ? 0 : plan.value.cell))
const preparing = computed(() => busy.value || (pending.value && !failed.value))
const exportDisabled = computed(() => preparing.value || failed.value || !image.value || !!plan.value.error)
const printScale = computed({
  get: () => Math.round(plan.value.scale / plan.value.fit * 100),
  set: (percent: number) => setPrintScale(settings, plan.value, percent),
})
const pageCount = computed(() => plan.value.pages + ' ' + (plan.value.pages === 1 ? t.value.page : t.value.pages))
const firstSheet = computed(() => tile(plan.value, width.value, height.value, 0))
const maxPixels = computed(() => Math.max(width.value, height.value))
let request = 0

async function openImage(file?: File) {
  const id = ++request
  message.value = ''
  if (file && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    message.value = 'unsupported'
    return
  }
  const next = new Image()
  next.src = file ? URL.createObjectURL(file) : blank
  try {
    await next.decode()
    if (id !== request) return
    if (image.value) URL.revokeObjectURL(image.value.src)
    const previousScale = printScale.value
    image.value = next
    filename.value = file?.name || ''
    if (file) closeOptions()
    if (pdf.value && settings.tiled) printScale.value = previousScale
    else settings.pixels = defaults(width.value).pixels
    settings.x = settings.y = 0
  } catch {
    if (id === request) message.value = 'openFailed'
  } finally {
    if (image.value !== next) URL.revokeObjectURL(next.src)
  }
}
void openImage()
onUnmounted(() => {
  request++
  if (image.value) URL.revokeObjectURL(image.value.src)
})

function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.[0]) void openImage(input.files[0])
  input.value = ''
}

function drop(event: DragEvent) {
  dragging.value = false
  if (event.dataTransfer?.files[0]) void openImage(event.dataTransfer.files[0])
}

function setFormat(format: Settings['format']) {
  if (pdf.value && !settings.tiled) settings.pixels = Math.max(1, Number(plan.value.cell.toFixed(2)))
  settings.format = format
}

function startTiling() {
  if (!settings.tiled) printScale.value = 200
}

function move(x: number, y: number) {
  settings.x = x
  settings.y = y
}

async function save() {
  if (!image.value || exportDisabled.value) return
  busy.value = true
  message.value = ''
  try {
    await download(image.value, displayName.value, { ...settings }, overlay.value?.blob)
  } catch (error) {
    console.error('[Grid Maker] Export failed', settings.format, describeError(error))
    message.value = 'downloadFailed'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="editor" @dragover.prevent="dragging = true" @drop.prevent="drop"
    @dragleave.self="dragging = false" @keydown.esc="closeOptions">
    <div v-if="dragging" class="drop" @dragleave="dragging = false">{{ t.drop }}</div>
    <header>
      <div class="brand">
        <h1><img src="./logo.svg" alt="">Grid Maker</h1>
        <LanguagePicker />
      </div>
      <input hidden ref="picker" type="file" accept="image/png,image/jpeg,image/webp" @change="selectFile">
      <button class="action" @click="picker?.click()"><Upload />{{ t.importImage }}</button>
      <button v-if="compact" ref="optionsButton" class="action" aria-controls="options"
        :aria-expanded="optionsOpen" @click="optionsOpen ? closeOptions() : (optionsOpen = true)">
        <Check v-if="optionsOpen" /><Settings2 v-else />{{ optionsOpen ? t.done : t.options }}
      </button>
    </header>

    <aside id="options" :aria-label="t.options" v-show="!compact || optionsOpen">
      <section>
        <div class="title">
          <h2><SlidersHorizontal />{{ t.gridOptions }}</h2>
          <button class="reset" @click="Object.assign(settings, defaults(width))">
            <RotateCcw :size="14" />{{ t.reset }}
          </button>
        </div>
        <label class="grid-switch">
          {{ t.grid }}
          <input type="checkbox" role="switch" v-model="settings.gridEnabled">
        </label>
        <template v-if="settings.gridEnabled">
          <div class="options" :aria-label="t.gridType" role="group">
            <button :aria-pressed="settings.shape === 'square'" @click="settings.shape = 'square'">
              <Grid2X2 />{{ t.square }}
            </button>
            <button :aria-pressed="settings.shape !== 'square'" @click="settings.shape = 'pointy'">
              <Hexagon />{{ t.hexagonal }}
            </button>
          </div>
          <div v-if="settings.shape !== 'square'" class="options">
            <button :aria-pressed="settings.shape === 'pointy'" @click="settings.shape = 'pointy'">{{ t.pointy }}</button>
            <button :aria-pressed="settings.shape === 'flat'" @click="settings.shape = 'flat'">{{ t.flat }}</button>
          </div>
          <Slider v-if="pdf" :label="t.cellSize" v-model="settings.cm" :min="0.1" :max="10" :step="0.1" unit="cm" />
          <Slider v-else :label="t.cellSize" v-model="settings.pixels" :min="1" :max="maxPixels" :step="1" unit="px" />
          <small v-if="settings.shape !== 'square'" class="hex-note">{{ t.hexNote }}</small>
          <Slider :label="t.lineWidth" v-model="settings.weight" :min="0.5" :max="10" :step="0.5" unit="px" />
          <Slider :label="t.opacity" v-model="settings.opacity" :min="0" :max="100" :step="1" unit="%" />
          <GridColour :settings @change="Object.assign(settings, $event)" />
          <Slider v-if="settings.highContrast" :label="t.lumaWeight" v-model="settings.lumaWeight"
            :min="0" :max="10" :step="0.1" unit="σ" />
        </template>
      </section>
      <section>
        <h2><FileDown />{{ t.exportOptions }}</h2>
        <div class="options formats" :aria-label="t.format" role="group">
          <button v-for="format in formats" :key="format" :aria-pressed="settings.format === format"
            @click="setFormat(format)">{{ format }}</button>
        </div>
        <template v-if="pdf">
          <div class="paper">
            <label>{{ t.paper }}
              <span><select v-model="settings.paper">
                <option v-for="(_, paper) in papers" :key="paper">{{ paper }}</option>
              </select><ChevronDown :size="16" /></span>
            </label>
            <div>{{ t.orientation }}
              <div class="options">
                <button :aria-label="t.portrait" :title="t.portrait" :aria-pressed="!settings.landscape"
                  @click="settings.landscape = false"><RectangleVertical /></button>
                <button :aria-label="t.landscape" :title="t.landscape" :aria-pressed="settings.landscape"
                  @click="settings.landscape = true"><RectangleHorizontal /></button>
              </div>
            </div>
          </div>
          <div class="options">
            <button :aria-pressed="!settings.tiled" @click="settings.tiled = false">{{ t.fitPage }}</button>
            <button :aria-pressed="settings.tiled" @click="startTiling">{{ t.tile }}</button>
          </div>
          <Slider v-if="settings.tiled" :label="t.printScale" v-model="printScale"
            :min="100" :max="Math.max(500, printScale)" :step="1" unit="%" />
          <div v-if="!plan.error && image" class="sheet">
            <svg :viewBox="`0 0 ${plan.pageWidth} ${plan.pageHeight}`" :aria-label="t.firstSheet">
              <svg :x="firstSheet.left" :y="firstSheet.top" :width="firstSheet.width * plan.scale"
                :height="firstSheet.height * plan.scale" overflow="hidden">
                <image :href="image.src" :width="width * plan.scale" :height="height * plan.scale" />
              </svg>
            </svg>
            <div>
              <strong>{{ pageCount }} · {{ settings.paper }} · {{ t.margins }}</strong>
              <small v-if="settings.tiled && plan.pages === 1">{{ t.increaseScale }}</small>
              <small v-else-if="plan.pages > 1">{{ plan.columns }} {{ t.across }} × {{ plan.rows }} {{ t.down }}</small>
              <small>{{ t.actualSize }}</small>
            </div>
          </div>
        </template>
        <small v-else><FileImage :size="16" />{{ width }} × {{ height }} px</small>
      </section>
    </aside>

    <footer>
      <div v-if="message" class="notice" role="alert">
        {{ t[message] }}<button :aria-label="t.dismiss" @click="message = ''"><X /></button>
      </div>
      <p v-if="plan.error" role="alert">{{ t[plan.error] }}</p>
      <div v-if="failed" class="notice" role="alert">
        {{ t.contrastFailed }}<button @click="retry">{{ t.retry }}</button>
      </div>
      <details v-if="failed" class="diagnostics">
        <summary>{{ t.errorDetails }}</summary>
        <pre>{{ diagnostics }}</pre>
      </details>
      <button class="action primary" :disabled="exportDisabled" @click="save">
        <LoaderCircle v-if="preparing" class="spin" /><Download v-else />
        {{ preparing ? t.preparing : t.exportFile.replace('{format}', settings.format) }}
      </button>
    </footer>

    <Workspace v-if="image" :inert="optionsOpen" :image :name="displayName" :settings :plan :overlay @move="move" />
    <section v-else class="workspace loading">{{ t.opening }}</section>
  </main>
</template>
