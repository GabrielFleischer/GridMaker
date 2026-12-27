<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { Download, Upload, RotateCcw, Hexagon, Grid2X2, Check, ChevronDown,
  SlidersHorizontal, FileDown, Palette, RectangleHorizontal, RectangleVertical,
  LoaderCircle, FileImage, X, Settings2 } from '@lucide/vue'
import Workspace from './Workspace.vue'
import Slider from './Slider.vue'
import { defaults, layout, papers, setPrintScale, tile, type Settings } from './layout'
import { download } from './export'
import blank from './blank.svg'

const blankName = 'Blank.png'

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
const filename = ref(blankName)
const settings = reactive(defaults(1536))
const message = ref('')
const busy = ref(false)
const dragging = ref(false)
const formats = ['PDF', 'PNG', 'JPEG'] as const
const colors = ['#ffffff', '#000000', '#f05252', '#ffc444', '#36c887', '#4185ee']
const width = computed(() => image.value?.naturalWidth || 1536)
const height = computed(() => image.value?.naturalHeight || 1024)
const pdf = computed(() => settings.format === 'PDF')
const plan = computed(() => layout(width.value, height.value, settings))
const printScale = computed({
  get: () => Math.round(plan.value.scale / plan.value.fit * 100),
  set: (percent: number) => setPrintScale(settings, plan.value, percent),
})
const pageCount = computed(() => plan.value.pages === 1 ? '1 page' : plan.value.pages + ' pages')
const firstSheet = computed(() => tile(plan.value, width.value, height.value, 0))
const maxPixels = computed(() => Math.max(width.value, height.value))
let request = 0

async function openImage(file?: File) {
  const id = ++request
  message.value = ''
  if (file && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    message.value = 'Choose a PNG, JPEG or WebP image.'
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
    filename.value = file?.name || blankName
    if (file) closeOptions()
    if (pdf.value && settings.tiled) printScale.value = previousScale
    else settings.pixels = defaults(width.value).pixels
    settings.x = settings.y = 0
  } catch {
    if (id === request) message.value = 'Could not open this image. Try another PNG, JPEG or WebP file.'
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
  if (!image.value || busy.value || plan.value.error) return
  busy.value = true
  message.value = ''
  try {
    await download(image.value, filename.value, { ...settings })
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Download failed. Try a smaller image.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="editor" @dragover.prevent="dragging = true" @drop.prevent="drop"
    @dragleave.self="dragging = false" @keydown.esc="closeOptions">
    <div v-if="dragging" class="drop" @dragleave="dragging = false">Drop image here</div>
    <header>
      <h1><img src="./logo.svg" alt="">Grid Maker</h1>
      <input hidden ref="picker" type="file" accept="image/png,image/jpeg,image/webp" @change="selectFile">
      <button class="action" @click="picker?.click()"><Upload />Import image</button>
      <button v-if="compact" ref="optionsButton" class="action" aria-controls="options"
        :aria-expanded="optionsOpen" @click="optionsOpen ? closeOptions() : (optionsOpen = true)">
        <Check v-if="optionsOpen" /><Settings2 v-else />{{ optionsOpen ? 'Done' : 'Options' }}
      </button>
    </header>

    <aside id="options" aria-label="Options" v-show="!compact || optionsOpen">
      <section>
        <div class="title">
          <h2><SlidersHorizontal />Grid options</h2>
          <button class="reset" @click="Object.assign(settings, defaults(width))">
            <RotateCcw :size="14" />Reset
          </button>
        </div>
        <label class="grid-switch">
          Grid
          <input type="checkbox" role="switch" v-model="settings.gridEnabled">
        </label>
        <template v-if="settings.gridEnabled">
          <div class="options" aria-label="Grid type" role="group">
            <button :aria-pressed="settings.shape === 'square'" @click="settings.shape = 'square'">
              <Grid2X2 />Square
            </button>
            <button :aria-pressed="settings.shape !== 'square'" @click="settings.shape = 'pointy'">
              <Hexagon />Hexagonal
            </button>
          </div>
          <div v-if="settings.shape !== 'square'" class="options">
            <button :aria-pressed="settings.shape === 'pointy'" @click="settings.shape = 'pointy'">Pointy top</button>
            <button :aria-pressed="settings.shape === 'flat'" @click="settings.shape = 'flat'">Flat top</button>
          </div>
          <Slider v-if="pdf" label="Cell size" v-model="settings.cm" :min="0.1" :max="10" :step="0.1" unit="cm" />
          <Slider v-else label="Cell size" v-model="settings.pixels" :min="1" :max="maxPixels" :step="1" unit="px" />
          <small v-if="settings.shape !== 'square'" class="hex-note">Measure between opposite parallel sides.</small>
          <Slider label="Line width" v-model="settings.weight" :min="0.5" :max="10" :step="0.5" unit="px" />
          <Slider label="Opacity" v-model="settings.opacity" :min="0" :max="100" :step="1" unit="%" />
          <div class="colors">
            Line color
            <div class="swatches">
              <button v-for="color in colors" :key="color" :aria-label="'Use ' + color"
                :style="{ background: color, color: color === '#ffffff' ? '#222' : 'white' }"
                :aria-pressed="settings.color === color" @click="settings.color = color">
                <Check v-if="settings.color === color" :size="15" :stroke-width="3" />
              </button>
              <label :style="{ background: colors.includes(settings.color) ? 'white' : settings.color }">
                <Palette :size="16" /><input type="color" aria-label="Custom line color" v-model="settings.color">
              </label>
            </div>
          </div>
        </template>
      </section>
      <section>
        <h2><FileDown />Export options</h2>
        <div class="options formats" aria-label="File format" role="group">
          <button v-for="format in formats" :key="format" :aria-pressed="settings.format === format"
            @click="setFormat(format)">{{ format }}</button>
        </div>
        <template v-if="pdf">
          <div class="paper">
            <label>Paper size
              <span><select v-model="settings.paper">
                <option v-for="(_, paper) in papers" :key="paper">{{ paper }}</option>
              </select><ChevronDown :size="16" /></span>
            </label>
            <div>Orientation
              <div class="options">
                <button aria-label="Portrait" title="Portrait" :aria-pressed="!settings.landscape"
                  @click="settings.landscape = false"><RectangleVertical /></button>
                <button aria-label="Landscape" title="Landscape" :aria-pressed="settings.landscape"
                  @click="settings.landscape = true"><RectangleHorizontal /></button>
              </div>
            </div>
          </div>
          <div class="options">
            <button :aria-pressed="!settings.tiled" @click="settings.tiled = false">Fit to page</button>
            <button :aria-pressed="settings.tiled" @click="startTiling">Tile across pages</button>
          </div>
          <Slider v-if="settings.tiled" label="Print scale" v-model="printScale"
            :min="100" :max="Math.max(500, printScale)" :step="1" unit="%" />
          <div v-if="!plan.error && image" class="sheet">
            <svg :viewBox="`0 0 ${plan.pageWidth} ${plan.pageHeight}`" aria-label="First sheet preview">
              <svg :x="firstSheet.left" :y="firstSheet.top" :width="firstSheet.width * plan.scale"
                :height="firstSheet.height * plan.scale" overflow="hidden">
                <image :href="image.src" :width="width * plan.scale" :height="height * plan.scale" />
              </svg>
            </svg>
            <div>
              <strong>{{ pageCount }} · {{ settings.paper }} · 1 cm margins</strong>
              <small v-if="settings.tiled && plan.pages === 1">Increase print scale to add sheets.</small>
              <small v-else-if="plan.pages > 1">{{ plan.columns }} across × {{ plan.rows }} down</small>
              <small>Print at 100% scale</small>
            </div>
          </div>
        </template>
        <small v-else><FileImage :size="16" />{{ width }} × {{ height }} px</small>
      </section>
    </aside>

    <footer>
      <div v-if="message" class="notice" role="alert">
        {{ message }}<button aria-label="Dismiss" @click="message = ''"><X /></button>
      </div>
      <p v-if="plan.error" role="alert">{{ plan.error }}</p>
      <button class="action primary" :disabled="busy || !image || !!plan.error" @click="save">
        <LoaderCircle v-if="busy" class="spin" /><Download v-else />
        {{ busy ? 'Preparing…' : 'Export ' + settings.format }}
      </button>
    </footer>

    <Workspace v-if="image" :inert="optionsOpen" :image :name="filename" :settings :plan @move="move" />
    <section v-else class="workspace loading">Opening image…</section>
  </main>
</template>
