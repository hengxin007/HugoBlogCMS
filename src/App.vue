<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { Channel, invoke, isTauri } from '@tauri-apps/api/core'
import { ArrowUpRight, BookOpen, Check, CircleAlert, Columns2, Compass, Copy, Eye, EyeOff, Filter, FolderOpen, Fingerprint, ImagePlus, Link2, LoaderCircle, Lock, PanelLeftClose, PanelLeftOpen, Pencil, Plus, RefreshCw, Search, Send, Settings2, SlidersHorizontal, Trash2, X } from 'lucide-vue-next'
import { ContextMenuRoot, ContextMenuTrigger, ContextMenuPortal, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, SplitterGroup, SplitterPanel, SplitterResizeHandle } from 'reka-ui'
import Button from './components/ui/Button.vue'
import Dialog from './components/ui/Dialog.vue'
import Editor from './Editor.vue'
import EditorToolbar from './EditorToolbar.vue'
import PreviewPane from './PreviewPane.vue'
import SettingsDialog from './SettingsDialog.vue'
import TagField from './TagField.vue'
import { accentText, defaults, type Preferences } from './preferences'
import Onboarding from './Onboarding.vue'
import type { Site, Startup } from './onboarding'
import './onboarding.css'
import type { Format } from './markdown'
import { copyArticle, extractOutline, releaseMarkdown, removeField, defaultSlug, listItems, newArticle, parseArticle, readFields, serializeArticle, updateField } from './article'
import type { Article, OutlineItem } from './article'

type Picture = { id: string; path: string; hosted: boolean }
type ArticleImage = { name: string; relativePath: string; size: number; used: boolean; source: 'draft' | 'article'; draftImageId: string | null }
type Draft = { id: string; path: string; originalPath: string | null; originalHash: string | null; markdown: string; images: Picture[] }
type StoredArticle = { path: string; markdown: string; hash: string }
type Library = { articles: StoredArticle[]; drafts: Draft[]; warning?: string }
type RepositoryInfo = { remote: string; modules: { path: string; url: string }[] }
type RepositoryRefresh = { repository: RepositoryInfo; library: Library }
type Summary = { url: string; files: string[]; hostedFiles: string[]; approval: string; diff: string }
type ExternalMarkdown = { markdown: string; baseHash: string }
type Published = { path?: string; commit: string }
type PublishResult = Published & { article: StoredArticle }

type Entry = { key: string; title: string; meta: string; draft?: Draft; saved?: StoredArticle }
const articles = ref<StoredArticle[]>([])
const drafts = ref<Draft[]>([])
const active = ref<Draft>()
const startup = ref<Startup>()
const showWizard = ref(false)
const site = ref<Site>()
const deploymentState = ref('')
const checkingDeployment = ref(false)
const repoName = computed(() => site.value?.remote.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''))
const siteHost = computed(() => site.value ? new URL(site.value.website).host : '')
const postsDir = computed(() => site.value?.postsDir ?? 'content/post')
const articlePath = (slug: string) => postsDir.value + '/' + slug + '/index.md'
const supportsEditing = (source: string) => { try { readFields(parseArticle(source).header); return true } catch { return false } }
const editor = ref<InstanceType<typeof Editor>>()
const previewPane = ref<InstanceType<typeof PreviewPane>>()
const syncScroll = ref(true)
const coverDragOver = ref(false)
const coverPreviewError = ref(false)
const imageNotice = ref('')
let imageNoticeTimer: ReturnType<typeof setTimeout> | undefined
const query = ref('')
const filter = ref<'all' | 'draft' | 'modified'>('all')
const categoryFilter = ref('')
const tagFilter = ref('')
const sortOrder = ref<'date-desc' | 'date-asc' | 'title-asc'>('date-desc')
const filterPopOpen = ref(false)
const passwordReveal = ref(false)
const passwordPanelOpen = ref(false)
const articleImages = ref<ArticleImage[]>([])
const selectedOrphans = ref<string[]>([])
const loadingImages = ref(false)
const cleanOrphansOpen = ref(false)
const busy = ref('')
const error = ref('')
const previewError = ref('')
const saveState = ref('')
const previewUrl = ref('')
const previewPort = computed(() => previewUrl.value ? new URL(previewUrl.value).port : '')
const previewRevision = ref(0)
const previewing = ref(false)
const metaOpen = ref(false)
const tocOpen = ref(false)
const settingsOpen = ref(false)
const repositoryOpen = ref(false)
const repositoryInfo = ref<RepositoryInfo>()
const repositoryLoading = ref(false)
const repositoryRefreshing = ref(false)
const repositoryError = ref('')
const repositoryMessage = ref('')
const externalConflictId = ref<string>()
const externalConflictOpen = computed({
  get: () => externalConflictId.value !== undefined,
  set: open => { if (!open) externalConflictId.value = undefined },
})
let externalTimer: ReturnType<typeof setInterval> | undefined
let checkingExternal = false
let externalWarning = ''
const preferences = ref<Preferences>({ ...defaults })
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(systemTheme.matches)
const followSystemTheme = (event: MediaQueryListEvent) => { systemDark.value = event.matches }
const dark = computed(() => {
  const mode = preferences.value.theme === 'custom' ? preferences.value.customBase : preferences.value.theme
  return mode === 'dark' || (mode === 'system' && systemDark.value)
})
type ImageTarget = 'body' | 'cover'
const imageFile = ref<HTMLInputElement>()
const pendingImage = ref<{ id: string; target: ImageTarget }>()
const imageUrlOpen = ref(false)
const imageUrl = ref('')
const imageUrlError = ref('')
const viewMode = ref<'edit' | 'split' | 'preview'>('split')
const viewOptions = [
  { value: 'edit', label: '仅编辑', icon: Pencil },
  { value: 'split', label: '左右分栏', icon: Columns2 },
  { value: 'preview', label: '仅预览', icon: Eye },
] as const
const sidebarOpen = ref(true)
const deleteTarget = ref<StoredArticle>()
const deleteOpen = ref(false)
const discardTarget = ref<Entry>()
const discardOpen = ref(false)
const copiedLink = ref(false)
const publishOpen = ref(false)
const summary = ref<Summary>()
const published = ref<Published>()
const yamlOpen = ref(false)
const yamlBuffer = ref('')
const yamlError = ref('')
const slugInput = ref('')
let saveTimer: ReturnType<typeof setTimeout> | undefined
let previewTimer: ReturnType<typeof setTimeout> | undefined
let saveQueue: Promise<void> = Promise.resolve()
let previewGeneration = 0
let quitRequested = false

function fieldsOf(source: string) {
  try { return readFields(parseArticle(source).header) } catch { return {} }
}
function text(value: unknown) { return typeof value === 'string' || typeof value === 'number' ? String(value) : '' }
function itemTitle(source: string, path: string) { return text(fieldsOf(source).title) || path.split('/').at(-1) || '未命名文章' }
const document = computed(() => {
  try { return active.value ? parseArticle(active.value.markdown) : undefined } catch { return undefined }
})
const fields = computed(() => active.value ? fieldsOf(active.value.markdown) : {})
const words = computed(() => (document.value?.body.match(/[\p{Script=Han}]|[\p{L}\p{N}]+/gu) ?? []).length)
const readingMinutes = computed(() => Math.max(1, Math.ceil(words.value / 300)))
const outline = computed<OutlineItem[]>(() => extractOutline(document.value?.body ?? ''))
const hasPassword = (source: string) => Boolean(text(fieldsOf(source).password).trim())
const itemTags = (source: string) => {
  const meta = fieldsOf(source)
  return [...listItems(meta.categories), ...listItems(meta.tags)].slice(0, 2)
}
const allCategories = computed(() => {
  const set = new Set<string>()
  for (const item of [...drafts.value, ...articles.value]) {
    for (const cat of listItems(fieldsOf(item.markdown).categories)) set.add(cat)
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'))
})
const allTags = computed(() => {
  const set = new Set<string>()
  for (const item of [...drafts.value, ...articles.value]) {
    for (const tag of listItems(fieldsOf(item.markdown).tags)) set.add(tag)
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'))
})
const modifiedCount = computed(() => drafts.value.filter(d => Boolean(d.originalPath)).length)
const draftOnlyCount = computed(() => {
  const localNew = drafts.value.filter(d => !d.originalPath).length
  const stagedPaths = new Set(drafts.value.flatMap(d => d.originalPath ? [d.originalPath] : []))
  const repoDrafts = articles.value.filter(a => !stagedPaths.has(a.path) && fieldsOf(a.markdown).draft === true).length
  return localNew + repoDrafts
})
const entries = computed<Entry[]>(() => {
  type RichEntry = Entry & { sortDate: string; isDraft: boolean; isModified: boolean; categories: string[]; tags: string[]; searchBlob: string }
  const local: RichEntry[] = drafts.value.map(draft => {
    const meta = fieldsOf(draft.markdown)
    const date = text(meta.date).slice(0, 10)
    const categories = listItems(meta.categories)
    const tags = listItems(meta.tags)
    const title = itemTitle(draft.markdown, draft.path)
    return {
      key: draft.id, draft, title,
      meta: date || (draft.originalPath ? '本地修改' : '本地草稿'),
      sortDate: text(meta.date) || '9999',
      isDraft: !draft.originalPath || meta.draft === true,
      isModified: Boolean(draft.originalPath),
      categories, tags,
      searchBlob: [title, draft.path, ...categories, ...tags, draft.markdown].join(' ').toLocaleLowerCase(),
    }
  })
  const stagedPaths = new Set(drafts.value.flatMap(draft => draft.originalPath ? [draft.originalPath] : []))
  const publishedArticles: RichEntry[] = articles.value.filter(article => !stagedPaths.has(article.path)).map(saved => {
    const meta = fieldsOf(saved.markdown)
    const date = text(meta.date).slice(0, 10)
    const categories = listItems(meta.categories)
    const tags = listItems(meta.tags)
    const title = itemTitle(saved.markdown, saved.path)
    return {
      key: saved.path, saved, title,
      meta: date || (meta.draft === true ? '仓库草稿' : '已发布'),
      sortDate: text(meta.date) || '',
      isDraft: meta.draft === true,
      isModified: false,
      categories, tags,
      searchBlob: [title, saved.path, ...categories, ...tags, saved.markdown].join(' ').toLocaleLowerCase(),
    }
  })
  let list = [...local, ...publishedArticles]
  if (filter.value === 'draft') list = list.filter(item => item.isDraft)
  else if (filter.value === 'modified') list = list.filter(item => item.isModified)
  if (categoryFilter.value) list = list.filter(item => item.categories.includes(categoryFilter.value))
  if (tagFilter.value) list = list.filter(item => item.tags.includes(tagFilter.value))
  const term = query.value.trim().toLocaleLowerCase()
  if (term) list = list.filter(item => item.searchBlob.includes(term))
  list.sort((a, b) => {
    if (sortOrder.value === 'date-asc') return a.sortDate.localeCompare(b.sortDate)
    if (sortOrder.value === 'title-asc') return a.title.localeCompare(b.title, 'zh-CN')
    return b.sortDate.localeCompare(a.sortDate)
  })
  return list
})
const activeDateValue = computed(() => text(fields.value.date).slice(0, 10))
const orphanDraftImages = computed(() => articleImages.value.filter(img => !img.used && img.source === 'draft' && img.draftImageId))
const orphanTotalCount = computed(() => articleImages.value.filter(img => !img.used).length)

function clone(draft: Draft) { return JSON.parse(JSON.stringify(draft)) as Draft }
function applyLibrary(library: Library) {
  articles.value = library.articles
  drafts.value = library.drafts
  if (library.warning) error.value = library.warning
  if (!active.value && library.drafts.length) activate(clone(library.drafts[0]))
}
async function refresh(sync: boolean) {
  busy.value = sync ? '正在同步 GitHub…' : '正在读取文章…'
  error.value = ''
  try {
    applyLibrary(await invoke<Library>('library', { sync }))
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
async function showRepository() {
  repositoryOpen.value = true
  if (repositoryLoading.value || repositoryRefreshing.value) return
  repositoryLoading.value = true
  repositoryError.value = ''
  repositoryMessage.value = ''
  repositoryInfo.value = undefined
  try { repositoryInfo.value = await invoke<RepositoryInfo>('repository_info') }
  catch (reason) { repositoryError.value = String(reason) }
  finally { repositoryLoading.value = false }
}
async function refreshRepository() {
  if (busy.value || repositoryLoading.value) return
  busy.value = '正在刷新仓库和子模块…'
  repositoryRefreshing.value = true
  repositoryError.value = ''
  repositoryMessage.value = ''
  try {
    await flush()
    const result = await invoke<RepositoryRefresh>('refresh_repository')
    repositoryInfo.value = result.repository
    applyLibrary(result.library)
    clearTimeout(previewTimer)
    const generation = ++previewGeneration
    if (active.value) {
      await renderPreview(generation, true)
      if (previewError.value) repositoryError.value = '仓库已刷新，Hugo 预览失败。\n' + previewError.value
      else repositoryMessage.value = '仓库和本地预览已刷新。'
    } else {
      repositoryMessage.value = '仓库已刷新。打开一篇文章即可查看预览。'
    }
  } catch (reason) { repositoryError.value = String(reason) }
  finally { repositoryRefreshing.value = false; busy.value = '' }
}
function activate(draft: Draft) {
  previewGeneration++
  clearTimeout(previewTimer)
  previewUrl.value = ''
  previewError.value = ''
  previewing.value = false
  active.value = draft
  externalWarning = ''
  tocOpen.value = false
  passwordReveal.value = false
  passwordPanelOpen.value = Boolean(text(fieldsOf(draft.markdown).password).trim())
  slugInput.value = text(fieldsOf(draft.markdown).slug) || draft.path.split('/').at(-1)?.replace(/\.md$/, '') || ''
  saveState.value = drafts.value.some(item => item.id === draft.id) ? '已保存草稿' : ''
  schedulePreview(0)
  if (metaOpen.value) void refreshArticleImages()
}
function flush() {
  clearTimeout(saveTimer)
  const draft = active.value
  if (!draft || !['保存中…', '保存失败'].includes(saveState.value)) return saveQueue
  const snapshot = clone(draft)
  saveQueue = saveQueue.catch(() => {}).then(async () => {
    await invoke('save_draft', { draft: snapshot })
    const index = drafts.value.findIndex(item => item.id === snapshot.id)
    if (index >= 0) drafts.value[index] = snapshot
    else drafts.value.unshift(snapshot)
    if (active.value?.id === snapshot.id && JSON.stringify(active.value) === JSON.stringify(snapshot)) saveState.value = '已保存草稿'
  }).catch(reason => {
    error.value = String(reason)
    if (active.value?.id === snapshot.id) saveState.value = '保存失败'
    throw reason
  })
  return saveQueue
}
function saveDraft() {
  if (!busy.value) void flush().catch(() => {})
}
function apply(source: string) {
  if (!active.value || source === active.value.markdown) return
  active.value.markdown = source
  markChanged()
}
async function markdownHash(markdown: string) {
  const normalized = markdown.replace(/^\uFEFF+/, '').replace(/\r\n?|\n/g, '\r\n')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}
async function openExternalMarkdown() {
  const draft = active.value
  if (!draft || busy.value) return
  busy.value = '正在打开外部 Markdown 编辑器…'
  try {
    if (!drafts.value.some(item => item.id === draft.id)) saveState.value = '保存中…'
    await flush()
    await invoke('open_external_markdown', { draft: clone(draft) })
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
async function refreshExternalMarkdown(manual = false, confirmed = false) {
  const draft = active.value
  if (!draft || busy.value || showWizard.value || publishOpen.value || yamlOpen.value || checkingExternal) return
  if (!manual && externalConflictOpen.value) return
  checkingExternal = true
  try {
    const incoming = await invoke<ExternalMarkdown | null>('read_external_markdown', { id: draft.id })
    if (active.value !== draft || busy.value || publishOpen.value || yamlOpen.value || showWizard.value) return
    if (!incoming) { externalWarning = ''; return }
    const parsed = parseArticle(incoming.markdown)
    const updatedFields = readFields(parsed.header)
    if (JSON.stringify(updatedFields.slug) !== JSON.stringify(fields.value.slug) || JSON.stringify(updatedFields.url) !== JSON.stringify(fields.value.url)) {
      throw new Error('外部文件修改了 slug 或 url。请在外部文件中恢复这两个字段，再保存。')
    }
    const local = draft.markdown
    const localHash = await markdownHash(local)
    if (active.value !== draft || draft.markdown !== local || busy.value || publishOpen.value || yamlOpen.value || showWizard.value) return
    if (!confirmed && localHash !== incoming.baseHash) {
      if (manual) externalConflictId.value = draft.id
      throw new Error('CMS 和外部文件都有改动。可在 Markdown 右键菜单选择「刷新外部修改」并确认是否导入。')
    }
    if (error.value === externalWarning) error.value = ''
    externalWarning = ''
    apply(incoming.markdown)
    await flush()
    await invoke('read_external_markdown', { id: draft.id })
    if (active.value === draft) schedulePreview(0, true)
  } catch (reason) {
    const message = String(reason).replace(/^Error: /, '')
    if (active.value === draft && (manual || externalWarning !== message)) {
      externalWarning = message
      error.value = message
    }
  } finally { checkingExternal = false }
}
function confirmExternalMarkdown() {
  if (active.value?.id === externalConflictId.value) void refreshExternalMarkdown(true, true)
  externalConflictOpen.value = false
}
function markChanged() {
  saveState.value = '保存中…'
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { void flush().catch(() => {}) }, 250)
  schedulePreview()
}
function schedulePreview(delay = 650, refreshPage = false) {
  clearTimeout(previewTimer)
  const generation = ++previewGeneration
  if (!active.value) return
  previewTimer = setTimeout(() => { void renderPreview(generation, refreshPage) }, delay)
}
async function renderPreview(generation: number, refreshPage: boolean) {
  const draft = active.value
  if (!draft || generation !== previewGeneration) return
  previewing.value = true
  try {
    const url = await invoke<string>('preview_article', { draft: clone(draft) })
    if (generation === previewGeneration) {
      if (refreshPage && previewUrl.value === url) previewRevision.value++
      previewUrl.value = url
      previewError.value = ''
    }
  } catch (reason) { if (generation === previewGeneration) previewError.value = String(reason) }
  finally { if (generation === previewGeneration) previewing.value = false }
}
async function openPreviewBrowser(url: string) {
  try { await invoke('open_preview', { url }) }
  catch (reason) { error.value = String(reason) }
}
function fromStored(saved: StoredArticle): Draft {
  return { id: crypto.randomUUID(), path: saved.path, originalPath: saved.path, originalHash: saved.hash, markdown: saved.markdown, images: [] }
}
function hasPublishedLink(item: Entry) {
  const path = item.draft?.originalPath ?? item.saved?.path
  const original = articles.value.find(article => article.path === path)
  if (!original) return false
  const meta = fieldsOf(original.markdown)
  const publishDate = Date.parse(text(meta.publishDate ?? meta.publishdate ?? meta.date))
  const expiryDate = Date.parse(text(meta.expiryDate ?? meta.expirydate))
  return meta.draft !== true && !(publishDate > Date.now()) && !(expiryDate <= Date.now())
}
async function copyLink(item: Entry) {
  const path = item.draft?.originalPath ?? item.saved?.path
  if (!path) return
  error.value = ''
  copiedLink.value = false
  try { await invoke<string>('copy_article_link', { path }); copiedLink.value = true }
  catch (reason) { error.value = String(reason) }
}
async function openArticleDirectory(item: Entry) {
  const path = item.saved?.path ?? item.draft?.originalPath ?? null
  const draftId = path ? null : item.draft?.id ?? null
  error.value = ''
  try { await invoke('open_article_directory', { path, draftId }) }
  catch (reason) { error.value = String(reason) }
}
async function duplicate(item: Entry) {
  if (busy.value) return
  busy.value = '正在复制为新草稿…'
  error.value = ''
  try {
    await flush()
    const original = item.key === active.value?.id ? active.value : item.draft ?? (item.saved && fromStored(item.saved))
    if (!original) return
    const slug = defaultSlug() + '-' + crypto.randomUUID().slice(0, 6)
    const copy = { id: crypto.randomUUID(), path: articlePath(slug), originalPath: null, originalHash: null, markdown: copyArticle(original.markdown, slug), images: [] }
    const saved = await invoke<Draft>('duplicate_draft', { original: clone(original), copy })
    drafts.value.unshift(saved)
    filter.value = 'all'
    query.value = ''
    viewMode.value = 'split'
    activate(clone(saved))
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
function requestDiscard(item: Entry) {
  discardTarget.value = item
  discardOpen.value = true
}
async function discard() {
  const draft = discardTarget.value?.draft
  if (!draft || busy.value) return
  discardOpen.value = false
  busy.value = '正在移除本地草稿…'
  error.value = ''
  const wasActive = active.value?.id === draft.id
  if (wasActive) { clearTimeout(saveTimer); clearTimeout(previewTimer); previewGeneration++ }
  try {
    if (wasActive) await saveQueue.catch(() => {})
    else await flush()
    await invoke('discard_draft', { id: draft.id })
    drafts.value = drafts.value.filter(item => item.id !== draft.id)
    if (wasActive) {
      const original = articles.value.find(article => article.path === draft.originalPath)
      if (original) {
        filter.value = 'all'
        query.value = ''
        activate(fromStored(original))
      } else {
        active.value = undefined
        previewUrl.value = ''
        previewError.value = ''
        previewing.value = false
        saveState.value = ''
      }
    }
  } catch (reason) {
    error.value = String(reason)
    if (wasActive) markChanged()
  } finally { busy.value = '' }
}
async function select(item: Entry) {
  if (active.value && (active.value.id === item.key || active.value.originalPath === item.key)) return
  try { await flush() } catch { return }
  error.value = ''
  if (item.draft) activate(clone(item.draft))
  if (item.saved) activate(fromStored(item.saved))
}
async function create() {
  try { await flush() } catch { return }
  const slug = defaultSlug()
  if (viewMode.value === 'preview') viewMode.value = 'split'
  filter.value = 'all'
  query.value = ''
  activate({ id: crypto.randomUUID(), path: articlePath(slug), originalPath: null, originalHash: null, markdown: newArticle(slug), images: [] })
  markChanged()
}
function body(value: string) {
  if (document.value) apply(serializeArticle({ ...document.value, body: value }))
  else apply(value)
}
function field(key: string, value: unknown) {
  if (!document.value || fields.value[key] === value) return
  try { apply(serializeArticle(updateField(document.value, key, value))) }
  catch (reason) { error.value = String(reason) }
}
function clearField(key: string) {
  if (!document.value || fields.value[key] === undefined) return
  try { apply(serializeArticle(removeField(document.value, key))) }
  catch (reason) { error.value = String(reason) }
}
function updateDate(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return
  const existing = text(fields.value.date)
  const suffix = existing.length > 10 ? existing.slice(10) : 'T00:00:00+08:00'
  field('date', trimmed + suffix)
}
function togglePasswordProtection() {
  if (passwordPanelOpen.value) {
    passwordPanelOpen.value = false
    passwordReveal.value = false
    if (document.value) {
      try {
        let next = removeField(document.value, 'password')
        next = removeField(next, 'password_hint')
        apply(serializeArticle(next))
      } catch (reason) { error.value = String(reason) }
    }
  } else {
    passwordPanelOpen.value = true
  }
}
function updatePassword(value: string) {
  const trimmed = value.trim()
  if (!trimmed) {
    clearField('password')
    clearField('password_hint')
  } else {
    field('password', trimmed)
  }
}
function updatePasswordHint(value: string) {
  const trimmed = value.trim()
  if (!trimmed) clearField('password_hint')
  else field('password_hint', trimmed)
}
function jumpToOutline(item: OutlineItem) {
  editor.value?.scrollToLine(item.line)
  if (syncScroll.value && viewMode.value === 'split') {
    previewPane.value?.syncTo({ ratio: 0, headingText: item.text })
  }
  tocOpen.value = false
}
async function refreshArticleImages() {
  const draft = active.value
  if (!draft) { articleImages.value = []; selectedOrphans.value = []; return }
  loadingImages.value = true
  try {
    const list = await invoke<ArticleImage[]>('list_article_images', { draft: clone(draft) })
    if (active.value?.id === draft.id) {
      articleImages.value = list
      selectedOrphans.value = list.filter(i => !i.used && i.source === 'draft' && i.draftImageId).map(i => i.draftImageId!)
    }
  } catch {
    // Non-fatal: inspector still remains usable even if image scan fails.
  } finally {
    loadingImages.value = false
  }
}
function toggleOrphanSelection(id: string) {
  if (selectedOrphans.value.includes(id)) {
    selectedOrphans.value = selectedOrphans.value.filter(item => item !== id)
  } else {
    selectedOrphans.value = [...selectedOrphans.value, id]
  }
}
async function confirmCleanOrphans() {
  const draft = active.value
  if (!draft || !selectedOrphans.value.length || busy.value) return
  cleanOrphansOpen.value = false
  busy.value = '正在清理未引用图片…'
  error.value = ''
  try {
    await flush()
    const count = selectedOrphans.value.length
    const updated = await invoke<Draft>('clean_orphan_images', { draft: clone(draft), ids: [...selectedOrphans.value] })
    if (active.value?.id === draft.id) {
      active.value.images = updated.images
      const index = drafts.value.findIndex(item => item.id === updated.id)
      if (index >= 0) drafts.value[index] = clone(updated)
    }
    showImageNotice(`已安全清理 ${count} 张未引用的草稿图片`)
    await refreshArticleImages()
  } catch (reason) {
    error.value = String(reason)
  } finally {
    busy.value = ''
  }
}
watch(metaOpen, open => {
  if (open) void refreshArticleImages()
})
function updateSlug(value: string) {
  if (!active.value || active.value.originalPath || !document.value) return
  const slug = value.trim()
  if (slug === fields.value.slug) return
  if (!/^[a-z0-9](?:[a-z0-9-]{0,88}[a-z0-9])?$/.test(slug) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(slug)) {
    error.value = 'Slug 请使用小写字母、数字和连字符，长度不超过 90 个字符。'
    slugInput.value = text(fields.value.slug)
    return
  }
  active.value.path = articlePath(slug)
  field('slug', slug)
}
function format(command: Format) {
  if (!busy.value) editor.value?.format(command)
}
const coverPreviewUrl = computed(() => {
  const raw = text(fields.value.image).trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw) || raw.startsWith('data:') || raw.startsWith('blob:')) return raw
  if (previewUrl.value) {
    try { return new URL(raw, previewUrl.value).href } catch { return '' }
  }
  return ''
})
watch(coverPreviewUrl, () => { coverPreviewError.value = false })

function showImageNotice(message: string) {
  imageNotice.value = message
  clearTimeout(imageNoticeTimer)
  imageNoticeTimer = setTimeout(() => { imageNotice.value = '' }, 4200)
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function encodeImageBlob(blob: Blob, optimize: boolean): Promise<{ bytes: number[]; label: string }> {
  if (blob.size > 24 * 1024 * 1024) throw new Error('图片超过 24 MB。')
  if (blob.type === 'image/gif') {
    const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()))
    return { bytes, label: `GIF 动图已保留原格式（${formatBytes(bytes.length)}）` }
  }
  const bitmap = await createImageBitmap(blob)
  try {
    if (bitmap.width > 8192 || bitmap.height > 8192 || bitmap.width * bitmap.height > 24_000_000) {
      throw new Error('图片尺寸超出支持范围。')
    }
    let width = bitmap.width
    let height = bitmap.height
    const maxEdge = 2560
    if (optimize && Math.max(width, height) > maxEdge) {
      const scale = maxEdge / Math.max(width, height)
      width = Math.max(1, Math.round(width * scale))
      height = Math.max(1, Math.round(height * scale))
    }
    const canvas = window.document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
    let encoded: Blob | null = null
    if (optimize) {
      encoded = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.85))
    }
    if (!encoded || (optimize && encoded.type !== 'image/webp')) {
      encoded = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    }
    if (!encoded || encoded.size > 24 * 1024 * 1024) throw new Error('转换后的图片超过 24 MB。')
    const bytes = Array.from(new Uint8Array(await encoded.arrayBuffer()))
    const isWebp = encoded.type === 'image/webp'
    const label = isWebp
      ? `已优化为 WebP（${formatBytes(blob.size)} → ${formatBytes(bytes.length)}）`
      : `已导入 PNG（${formatBytes(bytes.length)}）`
    return { bytes, label }
  } finally {
    bitmap.close()
  }
}

async function importBlobImage(blob: Blob, target: ImageTarget) {
  const draft = active.value
  if (!draft || busy.value) return
  error.value = ''
  busy.value = preferences.value.optimizeImages ? '正在优化并导入图片…' : '正在导入图片…'
  let encoded: { bytes: number[]; label: string } | undefined
  try {
    encoded = await encodeImageBlob(blob, preferences.value.optimizeImages)
  } catch (reason) {
    error.value = String(reason)
  } finally {
    busy.value = ''
  }
  if (encoded && draft.id === active.value?.id) {
    await attachImage(target, encoded.bytes, encoded.label)
  }
}

async function handleEditorImage(file?: File) {
  if (file) {
    await importBlobImage(file, 'body')
  } else {
    await imageAction('clipboard', 'body')
  }
}

async function handleCoverDrop(event: DragEvent) {
  coverDragOver.value = false
  const file = Array.from(event.dataTransfer?.files ?? []).find(item => item.type.startsWith('image/'))
  if (file) await importBlobImage(file, 'cover')
}

function handleEditorScrollSync(payload: { ratio: number; headingText?: string }) {
  if (syncScroll.value && viewMode.value === 'split') {
    previewPane.value?.syncTo(payload)
  }
}

async function attachImage(target: ImageTarget, png?: number[], notice?: string) {
  const draft = active.value
  if (!draft || busy.value) return
  busy.value = png ? '正在保存图片…' : '正在读取剪贴板…'
  error.value = ''
  try {
    const picture = await invoke<Picture>(png ? 'import_image' : 'insert_image', {
      draft: clone(draft), hosted: !!site.value?.hostedImages && !!preferences.value.hostedImages, ...(png && { png }),
    })
    draft.images.push(picture)
    if (target === 'cover') field('image', picture.path)
    else editor.value?.insert('![图片说明](' + picture.path + ')')
    markChanged()
    if (notice) showImageNotice(notice)
    if (metaOpen.value) void refreshArticleImages()
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
  if (target === 'body') { await nextTick(); editor.value?.focus() }
}
async function readClipboardImageBlob(): Promise<Blob | null> {
  try {
    if (!navigator.clipboard?.read) return null
    const items = await navigator.clipboard.read()
    for (const item of items) {
      const imageType = item.types.find(type => type.startsWith('image/'))
      if (imageType) return await item.getType(imageType)
    }
  } catch {
    // Fallback to native Rust clipboard reader when Web Clipboard API is unavailable.
  }
  return null
}
async function imageAction(source: 'clipboard' | 'file' | 'url', target: ImageTarget = 'body') {
  if (!active.value || busy.value) return
  if (source === 'clipboard') {
    const blob = preferences.value.optimizeImages ? await readClipboardImageBlob() : null
    if (blob) await importBlobImage(blob, target)
    else await attachImage(target)
  } else if (source === 'file') {
    pendingImage.value = { id: active.value.id, target }
    imageFile.value?.click()
  } else {
    imageUrl.value = ''
    imageUrlError.value = ''
    imageUrlOpen.value = true
  }
}
async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const pending = pendingImage.value
  input.value = ''
  pendingImage.value = undefined
  if (!pending || !file || pending.id !== active.value?.id || busy.value) return
  await importBlobImage(file, pending.target)
}
function insertImageUrl() {
  try {
    const url = new URL(imageUrl.value.trim())
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error()
    const encoded = url.href.replaceAll('(', '%28').replaceAll(')', '%29')
    editor.value?.insert('![图片说明](' + encoded + ')')
    imageUrlOpen.value = false
  } catch { imageUrlError.value = '请输入有效的 HTTP 或 HTTPS 图片网址。' }
}
function openYaml() {
  yamlBuffer.value = active.value?.markdown ?? ''
  yamlError.value = ''
  yamlOpen.value = true
}
function saveYaml() {
  try {
    const updated = parseArticle(yamlBuffer.value)
    const next = readFields(updated.header)
    const wasEditable = active.value ? supportsEditing(active.value.markdown) : false
    if (wasEditable && (JSON.stringify(next.slug) !== JSON.stringify(fields.value.slug) || JSON.stringify(next.url) !== JSON.stringify(fields.value.url))) {
      throw new Error('请保留 YAML 中的 slug 和 url。新文章可通过 Slug 表单调整地址。')
    }
    apply(serializeArticle(updated as Article))
    if (!wasEditable && active.value) {
      slugInput.value = text(next.slug) || active.value.path.split('/').at(-1)?.replace(/\.md$/, '') || ''
      passwordPanelOpen.value = Boolean(text(next.password).trim())
    }
    yamlOpen.value = false
  } catch (reason) { yamlError.value = String(reason) }
}
async function prepare() {
  if (!active.value) return
  if (!text(fields.value.title).trim()) { error.value = '请输入文章标题。'; return }
  busy.value = '正在准备发布摘要…'
  error.value = ''
  try {
    await flush()
    summary.value = await invoke<Summary>('prepare_publish', { draft: clone(active.value), releaseMarkdown: releaseMarkdown(active.value.markdown) })
    publishOpen.value = true
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
async function publish() {
  if (!active.value || !summary.value) return
  publishOpen.value = false
  busy.value = '正在构建并推送…'
  error.value = ''
  clearTimeout(saveTimer)
  clearTimeout(previewTimer)
  previewGeneration++
  const draft = clone(active.value)
  try {
    const result = await invoke<PublishResult>('publish_article', { draft, approval: summary.value.approval, releaseMarkdown: releaseMarkdown(draft.markdown) })
    const { article, ...deployment } = result
    published.value = deployment
    drafts.value = drafts.value.filter(item => item.id !== draft.id)
    await refresh(true)
    const stored = articles.value.find(item => item.path === article.path)
    const current = stored && !error.value ? stored : article
    if (current !== stored) articles.value = [...articles.value.filter(item => item.path !== article.path), current]
    activate({ ...fromStored(current), id: draft.id })
    if (!entries.value.some(item => item.key === current.path)) {
      filter.value = 'all'
      if (!entries.value.some(item => item.key === current.path)) query.value = ''
    }
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
function repositoryArticle(item: Entry) {
  return item.saved ?? articles.value.find(article => article.path === item.draft?.originalPath)
}
function requestDelete(item: Entry) {
  deleteTarget.value = repositoryArticle(item)
  deleteOpen.value = !!deleteTarget.value
}
async function removeArticle() {
  const target = deleteTarget.value
  if (!target || busy.value) return
  deleteOpen.value = false
  busy.value = '正在构建并推送删除提交…'
  error.value = ''
  try {
    await flush()
    const commit = await invoke<string>('delete_article', { path: target.path, hash: target.hash })
    if (active.value?.originalPath === target.path) {
      clearTimeout(previewTimer)
      previewGeneration++
      active.value = undefined
      previewUrl.value = ''
      previewError.value = ''
      previewing.value = false
      saveState.value = ''
    }
    published.value = { commit }
    await refresh(true)
    articles.value = articles.value.filter(article => article.path !== target.path)
    if (active.value) schedulePreview(0, true)
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
function applySettings(next: Preferences) {
  const previous = preferences.value
  preferences.value = next
  if (next.hugoPath !== previous.hugoPath || next.previewPort !== previous.previewPort || next.proxy !== previous.proxy) {
    previewUrl.value = ''
    previewError.value = ''
    schedulePreview(0)
  }
}
watch(() => published.value?.commit, commit => { deploymentState.value = ''; if (commit) void refreshDeployment(commit) })
watch([preferences, dark], ([settings, isDark]) => {
  const root = window.document.documentElement
  root.dataset.theme = isDark ? 'dark' : 'light'
  root.dataset.motion = settings.disableAnimations ? 'off' : 'on'
  root.style.setProperty('--ui-font-size', settings.interfaceFontSize + 'px')
  root.style.setProperty('--editor-font-size', settings.editorFontSize + 'px')
  if (settings.theme === 'custom') {
    root.style.setProperty('--custom-accent', settings.accentColor)
    const onAccent = accentText(settings.accentColor)
    root.style.setProperty('--on-accent', onAccent)
    root.style.setProperty('--custom-on-accent', onAccent)
  } else {
    root.style.removeProperty('--custom-accent')
    root.style.removeProperty('--on-accent')
    root.style.removeProperty('--custom-on-accent')
  }
}, { immediate: true })
async function loadEditor(next: Site) {
  const returning = !!site.value
  site.value = next
  showWizard.value = false
  try {
    preferences.value = await invoke<Preferences>('settings')
    await refresh(!returning)
    if (returning && active.value) schedulePreview(0)
  } catch (reason) { error.value = String(reason) }
}
async function openSiteWizard() {
  if (busy.value) return
  busy.value = '正在打开站点向导…'
  try {
    await flush()
    startup.value = await invoke<Startup>('startup')
    clearTimeout(previewTimer)
    previewGeneration++
    previewUrl.value = ''
    showWizard.value = true
  } catch (reason) { error.value = String(reason) }
  finally { busy.value = '' }
}
async function refreshDeployment(commit: string, explicit = false) {
  checkingDeployment.value = true
  try {
    const status = await invoke<string | null>('deployment_status', { commit })
    if (published.value?.commit === commit) deploymentState.value = status ?? (explicit ? '请在 Cloudflare 控制台查看部署状态' : '')
  } catch (reason) {
    if (explicit && published.value?.commit === commit) deploymentState.value = String(reason)
  } finally { checkingDeployment.value = false }
}
async function openPage(page: string, path?: string) {
  try { await invoke('open_page', { page, path }) } catch (reason) { error.value = String(reason) }
}
async function quitWhenIdle() {
  if (!quitRequested || busy.value) return
  quitRequested = false
  busy.value = '正在保存草稿并退出…'
  try {
    await flush()
    await invoke('quit_application')
  } catch (reason) {
    quitRequested = false
    busy.value = ''
    error.value = String(reason)
    void invoke('show_main_window').catch(() => {})
  }
}
watch(busy, () => { void quitWhenIdle() })
function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (filterPopOpen.value) { filterPopOpen.value = false; return }
    if (tocOpen.value) { tocOpen.value = false; return }
    if (metaOpen.value) { metaOpen.value = false }
  }
}
onMounted(async () => {
  window.addEventListener('keydown', handleGlobalKeydown)
  systemTheme.addEventListener('change', followSystemTheme)
  if (!isTauri()) { error.value = '请使用 Windows 客户端打开博客 CMS。'; return }
  externalTimer = setInterval(() => { void refreshExternalMarkdown() }, 1250)
  const quitChannel = new Channel<null>(() => {
    quitRequested = true
    void quitWhenIdle()
  })
  try {
    await invoke('register_tray_quit', { channel: quitChannel })
    preferences.value = await invoke<Preferences>('settings')
    const legacyHostedImages = localStorage.getItem('hosted-images')
    if (legacyHostedImages !== null) {
      if (preferences.value.hostedImages === null) {
        preferences.value = await invoke<Preferences>('settings', { changes: { ...preferences.value, hostedImages: legacyHostedImages === 'true' } })
      }
      localStorage.removeItem('hosted-images')
    }
    startup.value = await invoke<Startup>('startup')
    if (startup.value.site && !startup.value.showWelcome) await loadEditor(startup.value.site)
  } catch (reason) { error.value = String(reason) }
})
onBeforeUnmount(() => { window.removeEventListener('keydown', handleGlobalKeydown); systemTheme.removeEventListener('change', followSystemTheme); clearTimeout(saveTimer); clearTimeout(previewTimer); clearTimeout(imageNoticeTimer); clearInterval(externalTimer) })
</script>

<template>
  <Onboarding v-if="startup && (!site || showWizard)" :initial="startup" @finished="loadEditor" />
  <div v-else-if="!site" class="setup-shell"><main class="setup-welcome"><p v-if="error" role="alert" class="setup-error">{{ error }}</p><p v-else role="status">正在加载博客 CMS…</p></main></div>
  <div v-else class="shell">
    <header class="appbar">
      <div class="topbar-left">
        <Button variant="ghost" class="button-icon" :title="sidebarOpen ? '收起文章列表' : '展开文章列表'" :aria-label="sidebarOpen ? '收起文章列表' : '展开文章列表'" :aria-expanded="sidebarOpen" aria-controls="article-sidebar" @click="sidebarOpen = !sidebarOpen">
          <PanelLeftClose v-if="sidebarOpen" :size="16" /><PanelLeftOpen v-else :size="16" />
        </Button>
        <div class="site-pill" :title="site.title + ' · ' + site.branch">
          <span class="site-pill-dot" aria-hidden="true" />
          <strong>{{ siteHost }}</strong>
          <span class="site-pill-sep">/</span>
          <span class="site-pill-branch">{{ site.branch }}</span>
        </div>
        <span v-if="active && viewMode === 'preview'" class="topbar-doc-title">{{ text(fields.title) || '未命名文章' }}</span>
        <span v-if="active && saveState" class="save-state" :class="{ saved: saveState === '已保存草稿' }" aria-live="polite">
          <Check v-if="saveState === '已保存草稿'" :size="12" />{{ saveState }}
        </span>
      </div>
      <div class="topbar-center">
        <div v-if="active && supportsEditing(active.markdown)" class="view-segment" role="group" aria-label="视图模式">
          <button v-for="option in viewOptions" :key="option.value" type="button" :title="option.label" :aria-label="option.label" :aria-pressed="viewMode === option.value" @click="viewMode = option.value">
            <component :is="option.icon" :size="14" /><span>{{ option.label }}</span>
          </button>
        </div>
      </div>
      <div class="topbar-right">
        <Button v-if="active && supportsEditing(active.markdown)" variant="outline" title="打开右侧文章属性设置" :aria-pressed="metaOpen" @click="metaOpen = !metaOpen">
          <SlidersHorizontal :size="14" /> 文章设置
        </Button>
        <Button variant="ghost" class="button-icon" title="站点向导" aria-label="站点向导" :disabled="!!busy" @click="openSiteWizard"><Compass :size="16" /></Button>
        <Button variant="ghost" class="button-icon" title="应用设置" aria-label="应用设置" :disabled="!!busy" @click="settingsOpen = true"><Settings2 :size="16" /></Button>
        <Button v-if="active && supportsEditing(active.markdown)" :disabled="!!busy" @click="prepare"><Send :size="14" /> 发布</Button>
      </div>
    </header>
    <div class="layout" :class="{ 'sidebar-collapsed': !sidebarOpen }">
      <aside :inert="!sidebarOpen" id="article-sidebar" class="sidebar" aria-label="文章列表">
        <div class="sidebar-head">
          <div class="sidebar-title">
            <h1>文章库 · {{ entries.length }}</h1>
            <div class="sidebar-head-actions">
              <Button variant="ghost" class="button-icon button-sm" title="同步 GitHub" aria-label="同步 GitHub" :disabled="!!busy" @click="refresh(true)"><RefreshCw :size="14" /></Button>
              <Button class="button-sm" :disabled="!!busy" @click="create"><Plus :size="14" /> 新建</Button>
            </div>
          </div>
          <label class="search"><Search :size="14" /><input v-model="query" placeholder="搜标题、标签或正文…" aria-label="搜索文章" /></label>
          <div class="sidebar-filter-row">
            <div class="filters">
              <button :class="{ selected: filter === 'all' }" @click="filter = 'all'">全部</button>
              <button :class="{ selected: filter === 'draft' }" @click="filter = 'draft'">草稿 <span>{{ draftOnlyCount }}</span></button>
              <button :class="{ selected: filter === 'modified' }" @click="filter = 'modified'">有修改 <span>{{ modifiedCount }}</span></button>
            </div>
            <Button variant="ghost" class="button-icon button-sm" :aria-pressed="filterPopOpen || !!categoryFilter || !!tagFilter" title="按分类/标签筛选与排序" aria-label="按分类/标签筛选与排序" @click="filterPopOpen = !filterPopOpen">
              <Filter :size="13" />
            </Button>
            <div v-if="filterPopOpen" class="filter-popover" role="dialog" aria-label="筛选与排序">
              <div>
                <div class="filter-group-label">按分类筛选</div>
                <div class="filter-pill-list">
                  <button type="button" class="filter-pill" :class="{ active: !categoryFilter }" @click="categoryFilter = ''">全部</button>
                  <button v-for="cat in allCategories" :key="cat" type="button" class="filter-pill" :class="{ active: categoryFilter === cat }" @click="categoryFilter = categoryFilter === cat ? '' : cat">{{ cat }}</button>
                </div>
              </div>
              <div v-if="allTags.length">
                <div class="filter-group-label">按标签筛选</div>
                <div class="filter-pill-list">
                  <button type="button" class="filter-pill" :class="{ active: !tagFilter }" @click="tagFilter = ''">全部</button>
                  <button v-for="tag in allTags" :key="tag" type="button" class="filter-pill" :class="{ active: tagFilter === tag }" @click="tagFilter = tagFilter === tag ? '' : tag">{{ tag }}</button>
                </div>
              </div>
              <div>
                <div class="filter-group-label">排序方式</div>
                <select v-model="sortOrder" class="filter-select" aria-label="排序方式">
                  <option value="date-desc">发布日期（最新优先）</option>
                  <option value="date-asc">发布日期（最早优先）</option>
                  <option value="title-asc">标题 A → Z</option>
                </select>
              </div>
            </div>
          </div>
          <div v-if="categoryFilter || tagFilter" class="active-filters">
            <span v-if="categoryFilter" class="filter-chip">分类：{{ categoryFilter }} <button type="button" aria-label="清除分类筛选" @click="categoryFilter = ''"><X :size="11" /></button></span>
            <span v-if="tagFilter" class="filter-chip">标签：{{ tagFilter }} <button type="button" aria-label="清除标签筛选" @click="tagFilter = ''"><X :size="11" /></button></span>
          </div>
        </div>
        <div class="post-list">
          <ContextMenuRoot v-for="item in entries" :key="item.key">
            <ContextMenuTrigger as-child :disabled="!!busy">
              <button class="post-item" :class="{ current: active?.id === item.key || active?.originalPath === item.key }" :disabled="!!busy" @click="select(item)">
                <div class="post-item-row1">
                  <strong>{{ item.title }}</strong>
                  <span class="post-item-badges">
                    <span v-if="item.draft && !item.draft.originalPath" class="post-badge">草稿</span>
                    <span v-else-if="item.draft?.originalPath" class="post-badge-mod" title="有本地修改" />
                    <span v-if="hasPassword(item.draft?.markdown ?? item.saved?.markdown ?? '')" class="post-badge-lock" title="已启用访问密码"><Lock :size="12" /></span>
                  </span>
                </div>
                <div class="post-item-row2">
                  <span class="post-item-date">{{ item.meta }}</span>
                  <span class="post-item-tags">
                    <span v-for="tag in itemTags(item.draft?.markdown ?? item.saved?.markdown ?? '')" :key="tag" class="post-mini-tag">{{ tag }}</span>
                  </span>
                </div>
              </button>
            </ContextMenuTrigger>
            <ContextMenuPortal>
              <ContextMenuContent class="menu-content">
                <ContextMenuItem class="menu-item" @select="select(item)"><Pencil :size="15" />继续编辑</ContextMenuItem>
                <ContextMenuItem v-if="supportsEditing(item.draft?.markdown ?? item.saved?.markdown ?? '')" class="menu-item" @select="duplicate(item)"><Copy :size="15" />复制为新草稿</ContextMenuItem>
                <ContextMenuItem v-if="hasPublishedLink(item)" class="menu-item" @select="copyLink(item)"><Link2 :size="15" />复制文章链接</ContextMenuItem>
                <ContextMenuItem class="menu-item" @select="openArticleDirectory(item)"><FolderOpen :size="15" />打开文章目录</ContextMenuItem>
                <template v-if="item.draft || repositoryArticle(item)">
                  <ContextMenuSeparator class="menu-separator" />
                  <ContextMenuItem v-if="item.draft" class="menu-item menu-danger" @select="requestDiscard(item)"><Trash2 :size="15" />{{ item.draft.originalPath ? '放弃本地修改' : '删除草稿' }}</ContextMenuItem>
                  <ContextMenuItem v-if="repositoryArticle(item)" class="menu-item menu-danger" @select="requestDelete(item)"><Trash2 :size="15" />删除文章</ContextMenuItem>
                </template>
              </ContextMenuContent>
            </ContextMenuPortal>
          </ContextMenuRoot>
          <p v-if="!entries.length && !busy" class="no-entries">{{ query ? '没有匹配的文章' : '暂无文章' }}</p>
        </div>
      </aside>
      <main class="main">
        <div v-if="busy || error || published || copiedLink || imageNotice" class="notices" aria-live="polite">
          <div v-if="busy" class="notice info"><LoaderCircle class="spinner" :size="15" />{{ busy }}</div>
          <div v-if="error" class="notice danger"><CircleAlert :size="16" /><span>{{ error }}</span><button class="dismiss" @click="error = ''" aria-label="关闭错误">×</button></div>
          <div v-if="imageNotice" class="notice success"><Check :size="16" /><span>{{ imageNotice }}</span><button class="dismiss" @click="imageNotice = ''" aria-label="关闭通知">×</button></div>
          <div v-if="copiedLink" class="notice success"><Check :size="16" /><span>文章链接已复制</span><button class="dismiss" @click="copiedLink = false" aria-label="关闭通知">×</button></div>
          <div v-if="published" class="notice success"><Check :size="16" /><span>已推送 {{ published.commit.slice(0, 7) }} · {{ deploymentState || '等待 Cloudflare 部署' }}</span><Button variant="ghost" class="button-sm" :disabled="checkingDeployment" @click="refreshDeployment(published.commit, true)">刷新部署状态</Button><Button variant="ghost" class="button-sm" @click="openPage('cloudflare')">部署记录 <ArrowUpRight :size="13" /></Button><Button v-if="published.path" variant="ghost" class="button-sm" @click="openPage('article', published.path)">打开文章 <ArrowUpRight :size="13" /></Button><button class="dismiss" @click="published = undefined" aria-label="关闭通知">×</button></div>
        </div>
        <article v-if="active && !supportsEditing(active.markdown)" class="read-only-article">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:10px;">
            <h2 style="margin:0;">查看文章原文</h2>
            <Button variant="outline" :disabled="!!busy" @click="openYaml"><Fingerprint :size="14" /> 编辑源文修复 YAML</Button>
          </div>
          <p class="setup-note">这篇文章的元数据为非 YAML 格式或解析失败。原文件保持原样，可点击右上角按钮直接修复 YAML 元数据。</p>
          <pre>{{ active.markdown }}</pre>
        </article>
        <template v-else-if="active">
          <SplitterGroup direction="horizontal" class="split" :class="{ 'single-pane': viewMode !== 'split' }">
            <Transition name="pane-reveal">
              <SplitterPanel v-show="viewMode !== 'preview'" :default-size="50" :min-size="28" class="pane editor-pane">
                <EditorToolbar :disabled="!!busy" :toc-open="tocOpen" @format="format" @image="imageAction" @toggle-toc="tocOpen = !tocOpen" @open-external="openExternalMarkdown" />
                <div v-if="tocOpen" class="toc-popover" role="navigation" aria-label="文章大纲">
                  <div class="toc-head">
                    <span>文章大纲 · {{ outline.length }}</span>
                    <button type="button" class="tool-button" style="height:22px; min-width:22px;" aria-label="关闭大纲" @click="tocOpen = false"><X :size="12" /></button>
                  </div>
                  <div v-if="outline.length" class="toc-list">
                    <button v-for="item in outline" :key="item.line + '-' + item.text" type="button" class="toc-item" :class="'toc-level-' + item.level" :title="item.text" @click="jumpToOutline(item)">{{ item.text }}</button>
                  </div>
                  <div v-else class="toc-empty">正文暂未检测到 Markdown 标题（##）</div>
                </div>
                <div class="doc-canvas">
                  <div class="doc-head">
                    <input :value="text(fields.title)" aria-label="文章标题" :disabled="!!busy" placeholder="输入文章标题…" @input="field('title', ($event.target as HTMLInputElement).value)" />
                    <div class="doc-submeta">
                      <span class="doc-path">{{ active.path }}</span>
                      <span v-if="text(fields.password).trim()" class="doc-pill doc-pill-lock"><Lock :size="11" /> 已启用密码</span>
                      <span v-if="fields.draft === true" class="doc-pill doc-pill-draft">草稿</span>
                    </div>
                  </div>
                  <ContextMenuRoot>
                    <ContextMenuTrigger as-child :disabled="!!busy">
                      <div class="editor-body" :inert="!!busy"><Editor :key="active.id" ref="editor" :dark="dark" :show-line-numbers="preferences.showLineNumbers" :authoring="document?.body ?? active.markdown" @change="body" @save="saveDraft" @image="handleEditorImage" @scroll-sync="handleEditorScrollSync" /></div>
                    </ContextMenuTrigger>
                    <ContextMenuPortal>
                      <ContextMenuContent class="menu-content">
                        <ContextMenuItem class="menu-item" @select="refreshExternalMarkdown(true)"><RefreshCw :size="15" />刷新外部修改</ContextMenuItem>
                        <ContextMenuItem class="menu-item" @select="openExternalMarkdown"><ArrowUpRight :size="15" />用默认应用程序打开</ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenuPortal>
                  </ContextMenuRoot>
                </div>
              </SplitterPanel>
            </Transition>
            <SplitterResizeHandle v-show="viewMode === 'split'" class="resize-handle" aria-label="调整分栏宽度" />
            <Transition name="pane-reveal">
              <SplitterPanel v-show="viewMode !== 'edit'" :default-size="50" :min-size="28" class="pane preview-pane">
                <PreviewPane :key="active.id" ref="previewPane" :url="previewUrl" :revision="previewRevision" :loading="previewing" :busy="!!busy"
                  :error="previewError" :sync-scroll="syncScroll" @refresh="schedulePreview(0, true)" @open-browser="openPreviewBrowser" @toggle-sync-scroll="syncScroll = !syncScroll" />
              </SplitterPanel>
            </Transition>
          </SplitterGroup>

          <!-- Right Overlay Inspector Drawer (zero reflow) -->
          <Transition name="inspector-fade">
            <div v-if="metaOpen" class="inspector-backdrop" @click="metaOpen = false" />
          </Transition>
          <Transition name="inspector-slide">
            <aside v-if="metaOpen" class="inspector-drawer" :inert="!!busy" aria-label="文章属性设置">
              <div class="inspector-head">
                <div class="inspector-head-title">
                  <strong>文章设置</strong>
                  <span class="inspector-tag">Front Matter</span>
                </div>
                <Button variant="ghost" class="button-icon button-sm" title="关闭 (Esc)" aria-label="关闭文章设置" @click="metaOpen = false"><X :size="15" /></Button>
              </div>
              <div class="inspector-body">
                <section class="inspector-section">
                  <label class="inspector-field">Slug（文章地址）<input v-model="slugInput" :readonly="!!active.originalPath" @change="updateSlug(slugInput)" /></label>
                  <div class="inspector-grid-2">
                    <label class="inspector-field">发布日期<input type="date" :value="activeDateValue" @change="updateDate(($event.target as HTMLInputElement).value)" /></label>
                    <div class="inspector-field">
                      <span>草稿状态</span>
                      <div class="inspector-switch-box">
                        <span>{{ fields.draft === true ? '草稿' : '公开' }}</span>
                        <button type="button" class="cms-switch" role="switch" :aria-checked="fields.draft === true" aria-label="切换草稿状态" @click="field('draft', fields.draft !== true)" />
                      </div>
                    </div>
                  </div>
                </section>
                <section class="inspector-section">
                  <TagField :key="active.id + '-categories'" label="分类" :values="listItems(fields.categories)" :suggestions="allCategories" @change="field('categories', $event)" />
                  <TagField :key="active.id + '-tags'" label="标签" :values="listItems(fields.tags)" :suggestions="allTags" @change="field('tags', $event)" />
                  <label class="inspector-field">摘要<textarea rows="2" :value="text(fields.description)" placeholder="选填，展示在首页和搜索结果" @change="field('description', ($event.target as HTMLTextAreaElement).value)" /></label>
                </section>
                <section class="inspector-section">
                  <div class="inspector-row-between">
                    <span class="inspector-label-inline">封面</span>
                    <span class="cover-actions-inline">
                      <button type="button" :disabled="!!busy" @click="imageAction('file', 'cover')">选图</button>
                      <button type="button" :disabled="!!busy" @click="imageAction('clipboard', 'cover')">粘贴</button>
                      <button v-if="text(fields.image)" type="button" class="muted-btn" :disabled="!!busy" @click="field('image', '')">清除</button>
                    </span>
                  </div>
                  <div class="cover-card" :class="{ 'drag-over': coverDragOver }" @dragover.prevent="coverDragOver = true" @dragleave="coverDragOver = false" @drop.prevent="handleCoverDrop">
                    <img v-if="coverPreviewUrl && !coverPreviewError" :src="coverPreviewUrl" alt="封面预览" class="cover-thumb" @error="coverPreviewError = true" />
                    <div v-else class="cover-placeholder">
                      <ImagePlus :size="18" />
                      <span>{{ text(fields.image) ? '等待本地预览加载封面…' : '拖拽图片到此处，或点上方选图/粘贴' }}</span>
                    </div>
                  </div>
                  <label class="inspector-field"><input :value="text(fields.image)" placeholder="图片路径或网址" @change="field('image', ($event.target as HTMLInputElement).value)" /></label>
                </section>
                <section class="inspector-section">
                  <div class="inspector-row-between">
                    <span class="inspector-label-inline"><Lock :size="13" /> 访问密码（可选）</span>
                    <button type="button" class="cms-switch" role="switch" :aria-checked="passwordPanelOpen" aria-label="启用访问密码" @click="togglePasswordProtection" />
                  </div>
                  <div v-if="passwordPanelOpen" class="inspector-subcard">
                    <label class="inspector-field">访问密码（password）
                      <span class="inspector-pwd-wrap">
                        <input :type="passwordReveal ? 'text' : 'password'" :value="text(fields.password)" placeholder="输入文章访问密码，留空则公开" @change="updatePassword(($event.target as HTMLInputElement).value)" />
                        <button type="button" class="inspector-pwd-eye" :title="passwordReveal ? '隐藏密码' : '显示密码'" :aria-label="passwordReveal ? '隐藏密码' : '显示密码'" @click="passwordReveal = !passwordReveal">
                          <EyeOff v-if="passwordReveal" :size="14" /><Eye v-else :size="14" />
                        </button>
                      </span>
                    </label>
                    <label class="inspector-field">提示语（password_hint）
                      <input type="text" :value="text(fields.password_hint)" placeholder="选填，如：联系作者获取访问密码" @change="updatePasswordHint(($event.target as HTMLInputElement).value)" />
                    </label>
                    <p class="inspector-hint">关闭开关或密码留空会自动从 YAML 清理这两个字段，不污染普通文章；需站点构建流程配合加密生效。</p>
                  </div>
                </section>
                <section class="inspector-section">
                  <div class="inspector-row-between">
                    <span class="inspector-label-inline">文章图片管理</span>
                    <span class="cover-actions-inline">
                      <span class="inspector-hint">{{ articleImages.length ? `${articleImages.length} 张 · ${orphanTotalCount} 未引用` : '无图片' }}</span>
                      <button type="button" :disabled="loadingImages" @click="refreshArticleImages">刷新</button>
                    </span>
                  </div>
                  <div v-if="loadingImages" class="inspector-hint">正在扫描文章图片…</div>
                  <div v-else-if="articleImages.length" class="asset-list">
                    <label v-for="img in articleImages" :key="img.source + ':' + img.relativePath" class="asset-item" :class="{ orphan: !img.used }">
                      <span class="asset-item-left">
                        <input v-if="!img.used && img.source === 'draft' && img.draftImageId" type="checkbox" :checked="selectedOrphans.includes(img.draftImageId)" @change="toggleOrphanSelection(img.draftImageId)" />
                        <Check v-else-if="img.used" :size="13" style="color: var(--success); flex: none;" />
                        <span class="asset-name" :title="img.relativePath">{{ img.name }}</span>
                      </span>
                      <span class="asset-item-right">
                        <span>{{ formatBytes(img.size) }}</span>
                        <span v-if="!img.used" class="asset-orphan-badge">{{ img.source === 'draft' ? '未引用' : '仓库未引用' }}</span>
                      </span>
                    </label>
                  </div>
                  <p v-else class="inspector-hint">当前文章目录与草稿暂无本地图片。</p>
                  <Button v-if="orphanDraftImages.length" class="button-danger-soft" :disabled="!!busy || !selectedOrphans.length" @click="cleanOrphansOpen = true">
                    <Trash2 :size="14" /> 清理勾选的未引用草稿图（{{ selectedOrphans.length }}）
                  </Button>
                </section>
              </div>
              <div class="inspector-foot">
                <Button variant="ghost" class="button-sm" @click="openYaml"><Fingerprint :size="14" /> YAML 源文</Button>
                <span class="inspector-hint">按 Esc 关闭</span>
              </div>
            </aside>
          </Transition>
        </template>
        <div v-else class="empty-workspace"><div class="empty-card"><span class="empty-symbol"><BookOpen :size="28" /></span><h2>打开一篇文章</h2><p>从左侧选择文章，或开始一篇新的 Markdown 草稿。</p><Button :disabled="!!busy" @click="create"><Plus :size="16" /> 新建文章</Button></div></div>
      </main>
    </div>
    <footer class="statusbar">
      <div class="status-group repository-status">
        <button type="button" class="repository-trigger" aria-haspopup="dialog" :aria-expanded="repositoryOpen" :title="'查看仓库与子模块 · ' + repoName" :disabled="!!busy && !repositoryRefreshing" @click="showRepository">
          <span class="repository-dot" aria-hidden="true" /><span class="status-repository">{{ repoName }}</span>
        </button>
        <template v-if="active && supportsEditing(active.markdown)">
          <span class="status-sep">|</span>
          <span>{{ words }} 字 · 约 {{ readingMinutes }} 分钟阅读</span>
        </template>
      </div>
      <div v-if="active && supportsEditing(active.markdown)" class="status-group">
        <span>同步滚动：{{ syncScroll ? '开' : '关' }}</span>
        <span class="status-sep">|</span>
        <span class="status-mono">Hugo<span v-if="previewPort"> · :{{ previewPort }}</span></span>
      </div>
    </footer>
    <SettingsDialog v-model:open="settingsOpen" :preferences="preferences" :hosted-available="site.hostedImages" :preview-port="previewPort" @saved="applySettings" />
    <input ref="imageFile" hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" @change="importFile" @cancel="pendingImage = undefined" />
    <Dialog v-model:open="repositoryOpen" title="站点仓库" description="刷新会同步博客和子模块，并用子模块的远端版本更新本地 Hugo 预览。">
      <section class="repository-details" aria-label="博客仓库">
        <strong>博客仓库</strong><code>{{ repositoryInfo?.remote ?? site.remote }}</code>
      </section>
      <section class="repository-details" aria-label="Git 子模块">
        <strong>Git 子模块</strong>
        <span v-if="repositoryLoading" role="status">正在读取子模块…</span>
        <span v-else-if="repositoryInfo && !repositoryInfo.modules.length">此仓库没有 Git 子模块。</span>
        <ul v-else-if="repositoryInfo" class="repository-modules">
          <li v-for="module in repositoryInfo.modules" :key="module.path"><span>{{ module.path }}</span><code>{{ module.url }}</code></li>
        </ul>
      </section>
      <p v-if="repositoryError" class="danger-text repository-feedback" role="alert">{{ repositoryError }}</p>
      <p v-else-if="repositoryMessage || repositoryRefreshing" class="repository-feedback" role="status">{{ repositoryRefreshing ? '正在刷新仓库和 Hugo 预览…' : repositoryMessage }}</p>
      <div class="dialog-actions">
        <Button :disabled="!!busy || repositoryLoading" title="刷新(包含子模块)" @click="refreshRepository">
          <LoaderCircle v-if="repositoryRefreshing" class="spinner" :size="15" /><RefreshCw v-else :size="15" />刷新(包含子模块)
        </Button>
      </div>
    </Dialog>
    <Dialog v-model:open="externalConflictOpen" title="导入外部修改？" description="CMS 草稿和外部 Markdown 都有改动。导入会用外部文件内容替换当前草稿。">
      <div class="dialog-actions"><Button variant="outline" @click="externalConflictOpen = false">取消</Button><Button @click="confirmExternalMarkdown">导入外部修改</Button></div>
    </Dialog>
    <Dialog v-model:open="imageUrlOpen" title="插入图片网址" description="将在线图片插入正文光标处。">
      <label class="dialog-field">图片网址<input v-model="imageUrl" type="url" placeholder="https://example.com/photo.png" @keydown.enter="insertImageUrl" /></label>
      <p v-if="imageUrlError" class="danger-text">{{ imageUrlError }}</p>
      <div class="dialog-actions"><Button variant="outline" @click="imageUrlOpen = false">取消</Button><Button @click="insertImageUrl">插入图片</Button></div>
    </Dialog>
    <Dialog v-model:open="discardOpen"
      :title="discardTarget?.draft?.originalPath ? '放弃本地修改？' : '删除草稿？'"
      :description="discardTarget?.draft?.originalPath ? '《' + discardTarget.title + '》将恢复为原文。' : '《' + (discardTarget?.title ?? '') + '》及草稿图片将从本地草稿列表移除。'">
      <div class="dialog-actions"><Button variant="outline" @click="discardOpen = false">取消</Button><Button class="button-danger" @click="discard">{{ discardTarget?.draft?.originalPath ? '放弃本地修改' : '删除草稿' }}</Button></div>
    </Dialog>
    <Dialog v-model:open="deleteOpen" title="删除文章？" :description="'将从 GitHub 的 ' + site.branch + ' 分支删除文章文件。Cloudflare 重新部署后，线上文章会下线。'">
      <p v-if="deleteTarget" class="delete-article-target"><strong>{{ itemTitle(deleteTarget.markdown, deleteTarget.path) }}</strong><code>{{ deleteTarget.path }}</code></p>
      <p v-if="drafts.some(draft => draft.originalPath === deleteTarget?.path)" class="setup-note">这篇文章的本地修改仍保存在草稿中。</p>
      <div class="dialog-actions"><Button variant="outline" @click="deleteOpen = false">取消</Button><Button class="button-danger" @click="removeArticle">删除并推送</Button></div>
    </Dialog>
    <Dialog v-model:open="yamlOpen" title="文章源文" description="编辑 YAML 元数据与 Markdown 正文。">
      <textarea v-model="yamlBuffer" class="yaml-source" aria-label="YAML 和 Markdown 源文" /><p v-if="yamlError" class="danger-text">{{ yamlError }}</p>
      <div class="dialog-actions"><Button variant="outline" @click="yamlOpen = false">取消</Button><Button @click="saveYaml">应用</Button></div>
    </Dialog>
    <Dialog v-model:open="cleanOrphansOpen" title="清理未引用的草稿图片？" :description="`将从本地草稿目录移除勾选的 ${selectedOrphans.length} 张正文未引用图片。已被正文或封面引用的图片会自动跳过，不会被删除。`">
      <div class="dialog-actions"><Button variant="outline" @click="cleanOrphansOpen = false">取消</Button><Button class="button-danger" @click="confirmCleanOrphans">确认清理</Button></div>
    </Dialog>
    <Dialog v-model:open="publishOpen" title="确认发布" :description="'推送 ' + site.branch + ' 后，Cloudflare 将开始构建网站。'">
      <div v-if="summary" class="publish-summary"><p>{{ summary.url }}</p><ul><li v-for="file in summary.files" :key="file">{{ file }}</li><li v-for="file in summary.hostedFiles" :key="file">图床 · {{ file }}</li></ul><details v-if="summary.diff"><summary>查看文章改动</summary><pre>{{ summary.diff }}</pre></details></div>
      <div class="dialog-actions"><Button variant="outline" @click="publishOpen = false">取消</Button><Button @click="publish"><Send :size="15" /> 推送 {{ site.branch }}</Button></div>
    </Dialog>
  </div>
</template>
