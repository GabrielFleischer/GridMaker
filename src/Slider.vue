<script setup lang="ts">
const value = defineModel<number>({ required: true })
const props = defineProps<{
  /** Visible control name. */
  label: string
  /** Smallest valid input. */
  min: number
  /** Largest valid input. */
  max: number
  /** Slider and keyboard increment. */
  step: number
  /** Unit displayed beside the number. */
  unit: string
}>()

function commit(event: Event) {
  const input = event.target as HTMLInputElement
  if (Number.isFinite(input.valueAsNumber)) {
    value.value = Math.max(props.min, Math.min(props.max, input.valueAsNumber))
  }
  input.value = String(value.value)
}
</script>

<template>
  <div class="slider">
    <span>{{ label }}</span>
    <input type="range" :aria-label="label" :min :max :step v-model.number="value"
      :style="{ '--fill': (value - min) / (max - min) * 100 + '%' }">
    <label class="number">
      <input type="number" :aria-label="label + ' (' + unit + ')'" :min :max :step :value
        @change="commit" @keydown.enter="($event.target as HTMLInputElement).blur()">
      {{ unit }}
    </label>
  </div>
</template>
