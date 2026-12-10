<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Plus, X } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  label: string
  values: string[]
  suggestions?: string[]
}>(), {
  suggestions: () => [],
})
const emit = defineEmits<{ change: [values: string[]] }>()
const id = useId()
const input = ref<HTMLInputElement>()
const query = ref('')
const expanded = ref(false)
const activeIndex = ref(0)

const candidates = computed(() =>
  [...new Set(query.value.split(/[,，]/).map(value => value.trim()).filter(Boolean))],
)

const matchedSuggestions = computed(() => {
  const term = query.value.trim().toLocaleLowerCase()
  const existing = new Set(props.values.map(v => v.toLocaleLowerCase()))
  return props.suggestions
    .filter(item => !existing.has(item.toLocaleLowerCase()))
    .filter(item => !term || item.toLocaleLowerCase().includes(term))
    .slice(0, 8)
})

type Option = { kind: 'create'; label: string; values: string[] } | { kind: 'existing'; label: string; values: string[] }
const options = computed<Option[]>(() => {
  const list: Option[] = []
  const existingAll = new Set([...props.values, ...props.suggestions].map(v => v.toLocaleLowerCase()))
  const newOnes = candidates.value.filter(c => !props.values.some(v => v.toLocaleLowerCase() === c.toLocaleLowerCase()))
  if (newOnes.length && (newOnes.length > 1 || !existingAll.has(newOnes[0].toLocaleLowerCase()))) {
    list.push({ kind: 'create', label: `添加「${newOnes.join('、')}」`, values: newOnes })
  }
  for (const item of matchedSuggestions.value) {
    list.push({ kind: 'existing', label: item, values: [item] })
  }
  return list
})

const showOptions = computed(() => expanded.value && options.value.length > 0)

function addValues(toAdd: string[]) {
  const next = [...new Set([...props.values, ...toAdd])]
  if (next.length !== props.values.length) emit('change', next)
  query.value = ''
  activeIndex.value = 0
  expanded.value = false
  input.value?.focus()
}

function remove(index: number) {
  emit('change', props.values.filter((_, current) => current !== index))
  input.value?.focus()
}

function keydown(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  if (event.key === 'Enter' && showOptions.value) {
    event.preventDefault()
    const picked = options.value[Math.min(activeIndex.value, options.value.length - 1)]
    if (picked) addValues(picked.values)
  } else if (event.key === 'Enter' && candidates.value.length) {
    event.preventDefault()
    addValues(candidates.value)
  } else if (event.key === 'ArrowDown') {
    if (!expanded.value) {
      expanded.value = true
      activeIndex.value = 0
    } else if (options.value.length) {
      event.preventDefault()
      activeIndex.value = (activeIndex.value + 1) % options.value.length
    }
  } else if (event.key === 'ArrowUp' && showOptions.value) {
    event.preventDefault()
    activeIndex.value = (activeIndex.value - 1 + options.value.length) % options.value.length
  } else if (event.key === 'Escape' && showOptions.value) {
    event.preventDefault()
    event.stopPropagation()
    expanded.value = false
  } else if (event.key === 'Backspace' && !query.value && props.values.length) {
    event.preventDefault()
    remove(props.values.length - 1)
  }
}
</script>

<template>
  <div class="tag-field">
    <label :for="id">{{ label }}</label>
    <div class="tag-input">
      <span v-for="(value, index) in values" :key="index" class="tag-chip">
        <span :title="value">{{ value }}</span>
        <button type="button" :aria-label="'移除' + label + ' ' + value" @click="remove(index)"><X :size="12" /></button>
      </span>
      <input :id="id" ref="input" v-model="query" role="combobox" type="text" autocomplete="off"
        placeholder="输入或选择…"
        :aria-expanded="showOptions" :aria-controls="id + '-options'" aria-autocomplete="list"
        @focus="expanded = true; activeIndex = 0" @input="expanded = true; activeIndex = 0" @blur="expanded = false" @keydown="keydown" />
    </div>
    <ul v-show="showOptions" :id="id + '-options'" role="listbox" :aria-label="'添加' + label" class="tag-options">
      <li v-for="(option, index) in options" :key="option.kind + '-' + option.label" role="option"
        :aria-selected="index === activeIndex" @mouseenter="activeIndex = index"
        @mousedown.prevent @click="addValues(option.values)">
        <span class="tag-option-left">
          <Plus v-if="option.kind === 'create'" :size="13" />
          <span>{{ option.label }}</span>
        </span>
        <span v-if="option.kind === 'existing'" class="tag-option-hint">已有</span>
      </li>
    </ul>
  </div>
</template>
