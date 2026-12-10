<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { minimalSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor } from '@codemirror/view'
import { Annotation, Compartment } from '@codemirror/state'
import { HighlightStyle, syntaxHighlighting, bracketMatching } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { formatMarkdown, type Format } from './markdown'

const props = withDefaults(defineProps<{
  authoring: string
  dark: boolean
  showLineNumbers?: boolean
}>(), {
  showLineNumbers: false,
})

const emit = defineEmits<{
  change: [value: string]
  image: [file?: File]
  save: []
  scrollSync: [payload: { ratio: number; headingText?: string }]
}>()

const element = ref<HTMLElement>()
const fromVue = Annotation.define<boolean>()
let view: EditorView | undefined
const colorScheme = new Compartment()
const gutterCompartment = new Compartment()

const lightExtensions = [
  EditorView.theme({
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--accent) 18%, transparent)' },
  }, { dark: false }),
  syntaxHighlighting(HighlightStyle.define([
    { tag: tags.heading1, color: '#0f172a', fontWeight: '700', fontSize: '1.35em' },
    { tag: tags.heading2, color: '#0f172a', fontWeight: '700', fontSize: '1.18em' },
    { tag: tags.heading3, color: '#1e293b', fontWeight: '600', fontSize: '1.06em' },
    { tag: [tags.heading4, tags.heading5, tags.heading6, tags.heading], color: '#1e293b', fontWeight: '600' },
    { tag: tags.strong, color: '#0f172a', fontWeight: '700' },
    { tag: tags.emphasis, color: '#334155', fontStyle: 'italic' },
    { tag: [tags.link, tags.url], color: 'var(--accent)', textDecoration: 'underline' },
    { tag: tags.quote, color: '#475569' },
    { tag: tags.monospace, color: '#b45309' },
    { tag: [tags.processingInstruction, tags.meta, tags.comment], color: '#94a3b8' },
    { tag: [tags.keyword, tags.atom], color: '#7c3aed' },
    { tag: [tags.string, tags.number], color: '#0f766e' },
    { tag: tags.invalid, color: '#dc2626' },
  ])),
]

const darkExtensions = [
  EditorView.theme({
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--accent) 28%, transparent)' },
  }, { dark: true }),
  syntaxHighlighting(HighlightStyle.define([
    { tag: tags.heading1, color: '#f8fafc', fontWeight: '700', fontSize: '1.35em' },
    { tag: tags.heading2, color: '#f8fafc', fontWeight: '700', fontSize: '1.18em' },
    { tag: tags.heading3, color: '#e2e8f0', fontWeight: '600', fontSize: '1.06em' },
    { tag: [tags.heading4, tags.heading5, tags.heading6, tags.heading], color: '#e2e8f0', fontWeight: '600' },
    { tag: tags.strong, color: '#f8fafc', fontWeight: '700' },
    { tag: tags.emphasis, color: '#cbd5e1', fontStyle: 'italic' },
    { tag: [tags.link, tags.url], color: 'var(--accent)', textDecoration: 'underline' },
    { tag: tags.quote, color: '#94a3b8' },
    { tag: tags.monospace, color: '#fbbf24' },
    { tag: [tags.processingInstruction, tags.meta, tags.comment], color: '#64748b' },
    { tag: [tags.keyword, tags.atom], color: '#c4b5fd' },
    { tag: [tags.string, tags.number], color: '#5eead4' },
    { tag: tags.invalid, color: '#f87171' },
  ])),
]

function gutterExtensions(show: boolean) {
  return show ? [lineNumbers(), highlightActiveLineGutter()] : []
}

let scrollRaf = 0
function handleEditorScroll() {
  if (!view || scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    if (!view) return
    const scroller = view.scrollDOM
    const maxScroll = scroller.scrollHeight - scroller.clientHeight
    const ratio = maxScroll > 0 ? scroller.scrollTop / maxScroll : 0
    // Find nearest Markdown heading at or above the top of the viewport
    const topPos = view.lineBlockAtHeight(scroller.scrollTop + 24).from
    const topLine = view.state.doc.lineAt(topPos).number
    let headingText: string | undefined
    for (let n = topLine; n >= 1; n--) {
      const text = view.state.doc.line(n).text
      const match = /^#{1,6}\s+(.+?)\s*#*$/.exec(text)
      if (match) {
        headingText = match[1].trim()
        break
      }
    }
    emit('scrollSync', { ratio, headingText })
  })
}

onMounted(() => {
  view = new EditorView({
    parent: element.value,
    doc: props.authoring,
    extensions: [
      minimalSetup,
      drawSelection(),
      dropCursor(),
      bracketMatching(),
      highlightActiveLine(),
      markdown(),
      EditorView.lineWrapping,
      colorScheme.of(props.dark ? darkExtensions : lightExtensions),
      gutterCompartment.of(gutterExtensions(props.showLineNumbers)),
      keymap.of([
        { key: 'Mod-s', run: () => { emit('save'); return true } },
        { key: 'Mod-b', run: () => { format('bold'); return true } },
        { key: 'Mod-i', run: () => { format('italic'); return true } },
        { key: 'Mod-k', run: () => { format('link'); return true } },
        { key: 'Mod-Shift-c', run: () => { format('code'); return true } },
      ]),
      EditorView.contentAttributes.of({ 'aria-label': 'Markdown 正文', 'aria-keyshortcuts': 'Control+S' }),
      EditorView.updateListener.of(update => {
        if (update.docChanged && !update.transactions.some(transaction => transaction.annotation(fromVue))) {
          emit('change', update.state.doc.toString())
        }
      }),
      EditorView.domEventHandlers({
        paste(event) {
          const items = Array.from(event.clipboardData?.items ?? [])
          const imageItem = items.find(item => item.type.startsWith('image/'))
          if (!imageItem) return false
          event.preventDefault()
          const file = imageItem.getAsFile() ?? undefined
          emit('image', file)
          return true
        },
        dragover(event) {
          if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) {
            event.preventDefault()
            return true
          }
          return false
        },
        drop(event) {
          const files = Array.from(event.dataTransfer?.files ?? [])
          const imageFile = files.find(file => file.type.startsWith('image/'))
          if (!imageFile) return false
          event.preventDefault()
          emit('image', imageFile)
          return true
        },
      }),
    ],
  })
  view.scrollDOM.addEventListener('scroll', handleEditorScroll, { passive: true })
})

watch(() => props.authoring, text => {
  if (!view || view.state.doc.toString() === text) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: fromVue.of(true) })
})
watch(() => props.dark, dark => {
  view?.dispatch({ effects: colorScheme.reconfigure(dark ? darkExtensions : lightExtensions) })
})
watch(() => props.showLineNumbers, show => {
  view?.dispatch({ effects: gutterCompartment.reconfigure(gutterExtensions(!!show)) })
})
onBeforeUnmount(() => {
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  view?.scrollDOM.removeEventListener('scroll', handleEditorScroll)
  view?.destroy()
})

function insert(text: string) {
  if (!view) return
  const { from, to } = view.state.selection.main
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true })
  view.focus()
}

function format(command: Format) {
  if (!view) return
  const { from, to } = view.state.selection.main
  const edit = formatMarkdown(view.state.doc.toString(), from, to, command)
  view.dispatch({
    changes: { from: edit.from, to: edit.to, insert: edit.insert },
    selection: { anchor: edit.selectFrom, head: edit.selectTo },
    scrollIntoView: true,
  })
  view.focus()
}

function scrollToLine(lineNumber: number) {
  if (!view) return
  const clamped = Math.max(1, Math.min(lineNumber, view.state.doc.lines))
  const line = view.state.doc.line(clamped)
  view.dispatch({
    selection: { anchor: line.from },
    effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 28 }),
  })
  view.focus()
}

function focus() { view?.focus() }

defineExpose({ insert, format, focus, scrollToLine })
</script>
<template><div ref="element" class="editor-mount" /></template>
