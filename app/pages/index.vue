<script setup lang="ts">
import {
  ref,
  shallowRef,
  toRaw,
  computed,
  watch,
  onMounted,
  onUnmounted,
  defineAsyncComponent,
} from 'vue'
import { useInfiniteList } from '~/composables/useInfiniteList'
import { useBreakpoint } from '~/composables/useBreakpoint'
import { useGallerySelection } from '~/composables/useGallerySelection'
import { useMarqueeSelection, type ViewportRect } from '~/composables/useMarqueeSelection'
import type { GalleryFilters, SelectedTag } from '~/types/gallery-filters'
import { emptyFilters } from '~/types/gallery-filters'
import type {
  GalleryQuery,
  ImageResponseDto,
  PatchTagAdd,
  ImageSortType,
  ImageSortDirection,
  RetagMode,
} from '~/types/image'
import type { ImageView, TagView } from '~/types/view'
import { ALL_SORTS, BASIC_SORTS, IMAGE_SORTS } from '~/utils/imageSorts'

const GalleryVirtual = defineAsyncComponent(() => import('~/components/gallery/GalleryVirtual.vue'))
const GalleryTable = defineAsyncComponent(() => import('~/components/gallery/GalleryTable.vue'))
const PAGE_SIZE = 60
const API_MAX_PAGE_SIZE = 100

const BatchTagsModal = defineAsyncComponent(() => import('~/components/gallery/BatchTagsModal.vue'))
const AssignEpisodeModal = defineAsyncComponent(
  () => import('~/components/gallery/AssignEpisodeModal.vue'),
)

const { t } = useI18n()
const { api } = useApi()
const { toImageView } = useAdapters()
const { isMobile } = useBreakpoint()
const route = useRoute()
const selection = useGallerySelection()

useSeoMeta({
  title: () => t('seo.galleryTitle'),
  description: () => t('seo.galleryDescription'),
})

function queryString(value: unknown): string | null {
  return typeof value === 'string' && value.length ? value : null
}
function queryList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean)
  if (typeof value === 'string' && value.length) return value.split(',').filter(Boolean)
  return []
}
function filtersFromQuery(): GalleryFilters {
  const base = emptyFilters()
  const q = route.query
  const tagFromName =
    (exclude: boolean) =>
    (name: string): SelectedTag => ({ name, category: 'general', exclude })
  base.tags = [
    ...queryList(q.tags).map(tagFromName(false)),
    ...queryList(q.excludeTags).map(tagFromName(true)),
  ]
  base.seriesId = queryString(q.seriesId)
  base.seriesTitle = queryString(q.seriesTitle)
  base.seasonId = queryString(q.seasonId)
  base.seasonLabel = queryString(q.seasonLabel)
  base.episodeId = queryString(q.episodeId)
  base.episodeLabel = queryString(q.episodeLabel)
  base.characterTag = queryString(q.characterTag)
  base.characterLabel = queryString(q.characterLabel)
  base.authorId = queryString(q.authorId)
  base.authorLabel = queryString(q.authorLabel)
  base.withoutEpisodeLink = q.withoutEpisodeLink === 'true'
  base.onlyFavorites = q.onlyFavorites === 'true'
  return base
}

const filters = ref<GalleryFilters>(filtersFromQuery())
const { layout, change: changeLayout, reset: resetLayout } = useGalleryLayout()
const gridWidth = ref(0)

const { moreSorts, retag: hasRetag } = useBackendFeatures()
const sorts = computed(() => (moreSorts.value ? ALL_SORTS : BASIC_SORTS))
function parseSortType(value: unknown): ImageSortType {
  return sorts.value.find((type) => type === value) ?? 'createdAt'
}
function parseSortDirection(value: unknown): ImageSortDirection {
  return value === 'asc' ? 'asc' : 'desc'
}
const sortType = ref<ImageSortType>(parseSortType(route.query.sortType))
const sortDirection = ref<ImageSortDirection>(parseSortDirection(route.query.sortDirection))
const sortSeed = ref(Number(route.query.sortSeed) || newSeed())
function newSeed(): number {
  return Math.floor(Math.random() * 1_000_000) + 1
}
function setSort(type: ImageSortType, direction: ImageSortDirection): void {
  sortType.value = type
  sortDirection.value = direction
  if (type === 'random') sortSeed.value = newSeed()
}
// From the titles of the table: the same one again turns the order around.
function sortBy(type: ImageSortType): void {
  if (type === sortType.value) setSort(type, sortDirection.value === 'asc' ? 'desc' : 'asc')
  else setSort(type, IMAGE_SORTS[type].first)
}
const drawerOpen = ref(false)

const router = useRouter()
function filtersToQuery(f: GalleryFilters): Record<string, string | string[]> {
  const q: Record<string, string | string[]> = {}
  const include = f.tags.filter((tg) => !tg.exclude).map((tg) => tg.name)
  const exclude = f.tags.filter((tg) => tg.exclude).map((tg) => tg.name)
  if (include.length) q.tags = include
  if (exclude.length) q.excludeTags = exclude
  if (f.characterTag) q.characterTag = f.characterTag
  if (f.characterLabel) q.characterLabel = f.characterLabel
  if (f.authorId) q.authorId = f.authorId
  if (f.authorLabel) q.authorLabel = f.authorLabel
  if (f.seriesId) q.seriesId = f.seriesId
  if (f.seriesTitle) q.seriesTitle = f.seriesTitle
  if (f.seasonId) q.seasonId = f.seasonId
  if (f.seasonLabel) q.seasonLabel = f.seasonLabel
  if (f.episodeId) q.episodeId = f.episodeId
  if (f.episodeLabel) q.episodeLabel = f.episodeLabel
  if (f.withoutEpisodeLink) q.withoutEpisodeLink = 'true'
  if (f.onlyFavorites) q.onlyFavorites = 'true'
  return q
}
function buildUrlQuery(): Record<string, string | string[]> {
  const q = filtersToQuery(filters.value)
  if (sortType.value !== 'createdAt') q.sortType = sortType.value
  if (sortDirection.value !== 'desc') q.sortDirection = sortDirection.value
  if (sortType.value === 'random') q.sortSeed = String(sortSeed.value)
  return q
}
watch(
  [filters, sortType, sortDirection, sortSeed],
  () => {
    void router.replace({ query: buildUrlQuery() }).catch(() => {})
  },
  { deep: true },
)

const query = computed<GalleryQuery>(() => {
  const f = filters.value
  const include = [
    ...f.tags.filter((tag) => !tag.exclude).map((tag) => tag.name),
    ...(f.characterTag ? [f.characterTag] : []),
  ]
  const exclude = f.tags.filter((tag) => tag.exclude).map((tag) => tag.name)
  const q: GalleryQuery = {}
  if (include.length) q.tags = include
  if (exclude.length) q.excludeTags = exclude
  if (f.authorId) q.authorId = f.authorId
  if (f.seriesId) q.seriesId = f.seriesId
  if (f.seasonId) q.seasonId = f.seasonId
  if (f.episodeId) q.episodeId = f.episodeId
  if (f.withoutEpisodeLink) q.withoutEpisodeLink = true
  if (f.onlyFavorites) q.onlyFavorites = true
  q.sortType = sortType.value
  q.sortDirection = sortDirection.value
  if (sortType.value === 'random') q.sortSeed = sortSeed.value
  return q
})

// Back from an image the gallery is as it was left, at the image last looked at.
const galleryNav = useGalleryNavStore()
let comingBack = galleryNav.comeBack(query.value)
const leftWith = comingBack?.retagged

const list = useInfiniteList<ImageResponseDto>({
  limit: PAGE_SIZE,
  refreshLimit: API_MAX_PAGE_SIZE,
  getId: (img) => img.id,
  fetchPage: async ({ lastSeenId, limit }) => {
    const res = await api.gallery({
      ...query.value,
      limit,
      ...(lastSeenId ? { lastSeenId } : {}),
    })
    return { items: res.images, total: res.afterFilter }
  },
  initial: comingBack,
  watch: [query],
})

// Let the image page step through exactly this list (same filters and order).
watch([list.items, list.status], () => {
  if (list.status.value !== 'success') return
  galleryNav.setFromGallery(query.value, list.items.value, !list.hasMore.value)
})

const totalImages = ref(0)
async function refreshTotalImages(): Promise<void> {
  try {
    const { total } = await api.galleryTotal()
    totalImages.value = total
  } catch {}
}

onMounted(() => void refreshTotalImages())

const toasts = useToasts()
// In place: the scroll position and the selection stay.
async function refreshList(): Promise<void> {
  uploadsFinished.value = false
  try {
    await list.refresh()
  } catch {
    toasts.push(t('gallery.refreshFailed'), { tone: 'error' })
  }
}

function onRefresh(): void {
  void refreshList()
  void refreshTotalImages()
}

const images = computed<ImageView[]>(() => list.items.value.map((img) => toImageView(img)))
const resultCount = computed(() => list.total.value || images.value.length)
const headerCount = computed(() => totalImages.value || resultCount.value)
const orderedIds = computed(() => images.value.map((img) => img.id))

function closeDrawer(): void {
  drawerOpen.value = false
}

watch(orderedIds, (ids) => selection.prune(ids))

function onSelect(id: string, mods: { shift: boolean; meta: boolean }): void {
  if (mods.shift) selection.selectRange(id, orderedIds.value)
  else selection.toggle(id)
}

function onSelectAll(on = true): void {
  if (on) selection.selectAll(orderedIds.value)
  else selection.clear()
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && drawerOpen.value) {
    drawerOpen.value = false
    return
  }
  if (e.key === 'Escape' && selection.count.value > 0 && !dialog.value) {
    selection.clear()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  selection.clear()
})

const bodyRef = ref<HTMLElement | null>(null)
const galleryRef = ref<{
  hitTest: (rect: ViewportRect) => string[]
  reveal: (id: string) => Promise<void>
} | null>(null)
watch(galleryRef, async (gallery) => {
  if (!gallery || !comingBack) return
  const { scrollTop, imageId } = comingBack
  const body = bodyRef.value!
  comingBack = null
  await laidOut(body)
  await gallery.reveal(imageId)
  // Exactly where one was, unless the last image is somewhere else by now.
  body.scrollTop = scrollTop
  await gallery.reveal(imageId)
})
/** A page is prepared outside the document, where nothing has a size yet. */
function laidOut(el: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const observer = new ResizeObserver(() => {
      if (!el.clientHeight) return
      observer.disconnect()
      resolve()
    })
    observer.observe(el)
  })
}
onBeforeRouteLeave(() => {
  galleryNav.left = {
    total: list.total.value,
    scrollTop: bodyRef.value?.scrollTop ?? 0,
    uploads: completedTick.value,
    retagged: retagged.value,
  }
})
const { marquee, onPointerDown: onMarqueeStart } = useMarqueeSelection({
  host: bodyRef,
  hitTest: (rect) => galleryRef.value?.hitTest(rect) ?? [],
  selection,
  ignore: '.gcard, .stable, button, a',
})

const SCROLL_TOP_THRESHOLD = 600
const AT_TOP_PX = 60
const showToTop = ref(false)
const atTop = ref(true)
const reducedMotion = useReducedMotion()

function onBodyScroll(): void {
  const el = bodyRef.value
  if (!el) return
  showToTop.value = el.scrollTop > SCROLL_TOP_THRESHOLD
  atTop.value = el.scrollTop <= AT_TOP_PX
}

// Finished uploads join the list by themselves. New images push everything else down, so
// that waits until the top is on screen and nothing is being selected.
const UPLOADS_DELAY_MS = 1000
const { completedTick } = useUpload()
const uploadsFinished = ref(!!comingBack && comingBack.uploads !== completedTick.value)
let uploadsTimer: ReturnType<typeof setTimeout> | undefined
let totalTimer: ReturnType<typeof setTimeout> | undefined

const canShowUploads = computed(
  () =>
    uploadsFinished.value &&
    atTop.value &&
    selection.isEmpty.value &&
    !marquee.value &&
    !list.refreshing.value &&
    list.status.value !== 'loading',
)
watch(canShowUploads, (can) => {
  clearTimeout(uploadsTimer)
  if (can) uploadsTimer = setTimeout(showUploads, UPLOADS_DELAY_MS)
})
function showUploads(): void {
  uploadsFinished.value = false
  // The newest are on the first page; any other order may put them anywhere.
  const newestFirst = sortType.value === 'createdAt' && sortDirection.value === 'desc'
  list.refresh(newestFirst ? 1 : undefined).catch(() => {})
}
// A batch of uploads finishes one by one: count them together.
watch(completedTick, () => {
  uploadsFinished.value = true
  totalTimer ??= setTimeout(() => {
    totalTimer = undefined
    void refreshTotalImages()
  }, UPLOADS_DELAY_MS)
})
onUnmounted(() => {
  clearTimeout(uploadsTimer)
  clearTimeout(totalTimer)
})

function scrollToTop(): void {
  bodyRef.value?.scrollTo({ top: 0, behavior: reducedMotion.value ? 'auto' : 'smooth' })
}

// ── Actions for images ───────────────────────────────────────────────────────
// The same for the selected ones, from the bar, and for those that were right-clicked.
const { canManageAnime, canEditOthersTags, canAssignOthersEpisodes, canDeleteOthersImages } =
  usePermissions()
const userStore = useUserStore()

/** What can be done with these images, and what is true of them. */
function describe(subject: ImageView[]) {
  // As on the page of an image: one's own may always be changed.
  const own = subject.every((img) => img.authorId === userStore.currentUser?.id)
  const allFavorite = subject.every((img) => img.favorite)
  return {
    images: subject,
    canTags: own || canEditOthersTags.value,
    canSource: own || canAssignOthersEpisodes.value,
    canDelete: own || canDeleteOthersImages.value,
    canRetag: hasRetag.value && (own || canEditOthersTags.value),
    allFavorite,
    favoriteLabel: t(allFavorite ? 'selection.removeFavorite' : 'selection.addFavorite'),
    linked: subject.filter((img) => img.episodeId).length,
    hasScreenshots: subject.some((img) => img.sourceType !== 'fanart'),
    hasFanart: subject.some((img) => img.sourceType !== 'screenshot'),
  }
}

const selectedImages = computed<ImageView[]>(() =>
  images.value.filter((img) => selection.selected.value.has(img.id)),
)
const picked = computed(() => describe(selectedImages.value))

const { running, run } = useBatch(selection)
const idsOf = (subject: ImageView[]): string[] => subject.map((img) => img.id)

/** Only for the images that are not that way yet; the others count as done. */
async function runWhere(
  subject: ImageView[],
  needed: (image: ImageView) => boolean,
  job: (id: string) => Promise<unknown>,
  message: (n: number) => string,
): Promise<string[]> {
  selection.removeMany(idsOf(subject.filter((img) => !needed(img))))
  return run(idsOf(subject.filter(needed)), job, message)
}

/** The images that the open dialog is about. */
const subject = shallowRef<ImageView[]>([])
type Dialog = 'tags' | 'episode' | 'retag'
const dialog = ref<Dialog | null>(null)
function openFor(next: Dialog, about: ImageView[]): void {
  subject.value = about
  dialog.value = next
}

const commonTags = computed<TagView[]>(() => {
  const [first, ...rest] = subject.value
  if (!first) return []
  return first.tags.filter((tag) =>
    rest.every((img) => img.tags.some((other) => other.name === tag.name)),
  )
})

async function onBatchTags(payload: { add: PatchTagAdd[]; remove: string[] }): Promise<void> {
  if (payload.add.length || payload.remove.length) {
    await run(
      idsOf(subject.value),
      (id) => api.patchImageTags(id, payload),
      (n) => t('selection.tagsApplied', { n }),
    )
    await refreshList()
  }
  dialog.value = null
}

async function onAssignEpisode(payload: { episodeId: string }): Promise<void> {
  await run(
    idsOf(subject.value),
    (id) => api.updateImage(id, { episodeId: payload.episodeId, sourceType: 'screenshot' }),
    (n) => t('selection.markedScreenshot', { n }),
  )
  await refreshList()
  dialog.value = null
}

async function toggleFavorites(about: ImageView[]): Promise<void> {
  const next = !describe(about).allFavorite
  const done = await runWhere(
    about,
    (img) => img.favorite !== next,
    (id) => api.setFavorite(id, next),
    (n) => t(next ? 'selection.favoriteAdded' : 'selection.favoriteRemoved', { n }),
  )
  list.items.value = list.items.value.map((img) =>
    done.includes(img.id) ? { ...img, favorite: next } : img,
  )
}

async function unlink(about: ImageView[]): Promise<void> {
  await runWhere(
    about,
    (img) => !!img.episodeId,
    (id) => api.updateImage(id, { episodeId: null }),
    (n) => t('selection.unlinked', { n }),
  )
  await refreshList()
}
// Fanart belongs to no episode: the link would stay, invisible.
async function markFanart(about: ImageView[]): Promise<void> {
  await runWhere(
    about,
    (img) => img.sourceType !== 'fanart' || !!img.episodeId,
    (id) => api.updateImage(id, { sourceType: 'fanart', episodeId: null }),
    (n) => t('selection.markedFanart', { n }),
  )
  await refreshList()
}
async function markScreenshot(about: ImageView[]): Promise<void> {
  await runWhere(
    about,
    (img) => img.sourceType !== 'screenshot',
    (id) => api.updateImage(id, { sourceType: 'screenshot' }),
    (n) => t('selection.markedScreenshot', { n }),
  )
  await refreshList()
}

const { downloading, download } = useDownload()

const { starting: retagStarting, start: startRetag, retagged } = useRetag()
async function onRetag(mode: RetagMode): Promise<void> {
  const ids = idsOf(subject.value)
  if (await startRetag(ids, mode)) selection.removeMany(ids)
  dialog.value = null
}
watch(retagged, () => refreshList())
// Tags that were detected while an image was open.
if (leftWith && toRaw(leftWith) !== retagged.value) onMounted(() => void refreshList())

// ── Questions before what is hard to undo ────────────────────────────────────
interface Question {
  title: string
  body: string
  label: string
  act: () => Promise<void>
}
const question = shallowRef<Question | null>(null)
const questionOpen = ref(false)

function ask(next: Question): void {
  question.value = next
  questionOpen.value = true
}
async function onConfirmed(): Promise<void> {
  try {
    await question.value?.act()
  } finally {
    questionOpen.value = false
  }
}

function askUnlink(about: ImageView[], act: (about: ImageView[]) => Promise<void>): void {
  const n = describe(about).linked
  if (!n) return void act(about)
  ask({
    title: t('selection.unlinkTitle', { n }, n),
    body: t('selection.unlinkBody'),
    label: t('selection.unlink'),
    act: () => act(about),
  })
}
function askDelete(about: ImageView[]): void {
  const ids = idsOf(about)
  if (!ids.length) return
  ask({
    title: t('selection.deleteTitle', { n: ids.length }, ids.length),
    body: t('selection.deleteBody'),
    label: t('common.delete'),
    act: async () => {
      const done = await run(
        ids,
        (id) => api.deleteImage(id),
        (n) => t('selection.imagesDeleted', { n }),
      )
      list.items.value = list.items.value.filter((img) => !done.includes(img.id))
      void refreshTotalImages()
    },
  })
}

// Guard against click jitter: ignore a new toggle for an image while its request is in flight.
const favPending = ref<Set<string>>(new Set())

async function onToggleFavorite(id: string, next: boolean): Promise<void> {
  if (favPending.value.has(id)) return
  const items = list.items.value
  const target = items.find((img) => img.id === id)
  if (!target) return
  const prev = target.favorite ?? false
  list.items.value = items.map((img) => (img.id === id ? { ...img, favorite: next } : img))
  favPending.value = new Set(favPending.value).add(id)
  try {
    await api.setFavorite(id, next)
  } catch {
    list.items.value = list.items.value.map((img) =>
      img.id === id ? { ...img, favorite: prev } : img,
    )
  } finally {
    const nextPending = new Set(favPending.value)
    nextPending.delete(id)
    favPending.value = nextPending
  }
}

const assignModals = ref<{
  openSetAvatar: (image: ImageView) => void
  openSetCover: (image: ImageView) => void
} | null>(null)

// ── Right click ──────────────────────────────────────────────────────────────
const { copyImage } = useCopyImage()
const { copyLink } = useCopyLink()
const localePath = useLocalePath()

const ctxMenu = ref({ open: false, x: 0, y: 0 })
const ctxImages = shallowRef<ImageView[]>([])
const clicked = computed(() => describe(ctxImages.value))
/** The image, when it is about one only. */
const single = computed(() => (ctxImages.value.length === 1 ? ctxImages.value[0]! : null))

// On one of several selected images it is about all of them, as in a file manager.
function onContextMenu(id: string, pos: { x: number; y: number }): void {
  ctxImages.value = selection.selected.value.has(id)
    ? selectedImages.value
    : images.value.filter((img) => img.id === id)
  if (ctxImages.value.length) ctxMenu.value = { open: true, ...pos }
}
function closeCtxMenu(): void {
  ctxMenu.value = { ...ctxMenu.value, open: false }
}
/** Closes the menu and does it with the images it was about. */
function ctx(action: (about: ImageView[]) => unknown): void {
  closeCtxMenu()
  action(ctxImages.value)
}

const hrefOf = (image: ImageView): string => localePath(`/image/${image.id}`)
function openInNewTab([image]: ImageView[]): void {
  if (image) window.open(hrefOf(image), '_blank', 'noopener')
}
function showEpisode([image]: ImageView[]): void {
  const dto = list.items.value.find((img) => img.id === image?.id)
  if (!dto?.series || !dto.season || !dto.episode) return
  filters.value = {
    ...emptyFilters(),
    seriesId: dto.series.id,
    seriesTitle: image!.seriesTitle,
    seasonId: dto.season.id,
    seasonLabel: dto.season.title || t('library.seasonNumbered', { n: dto.season.number }),
    episodeId: dto.episode.id,
    episodeLabel: dto.episode.title || t('library.episodeNumbered', { n: dto.episode.number }),
  }
}
</script>

<template>
  <div class="gallery">
    <GallerySidebar v-if="!isMobile" v-model="filters" class="gallery__sidebar" />

    <Transition v-else name="fade">
      <div v-if="drawerOpen" class="gallery__drawer" @click.self="closeDrawer">
        <GallerySidebar v-model="filters" class="gallery__drawer-panel" />
      </div>
    </Transition>

    <div class="gallery__main">
      <GalleryHeader
        :look="layout"
        :grid-width="gridWidth"
        :sort-type="sortType"
        :sort-direction="sortDirection"
        :sorts="sorts"
        :count="headerCount"
        :refreshing="list.refreshing.value"
        @look="changeLayout"
        @reset-look="resetLayout"
        @sort="setSort"
        @toggle-sidebar="drawerOpen = !drawerOpen"
        @refresh="onRefresh"
      />

      <div
        ref="bodyRef"
        class="gallery__body"
        :class="{ 'gallery__body--selecting': marquee }"
        @scroll.passive="onBodyScroll"
        @pointerdown="onMarqueeStart"
      >
        <FilterStrip v-model="filters" :count="resultCount" />

        <LAsyncState :status="list.status.value" :error="list.error.value" @retry="list.retry()">
          <template #loading>
            <GallerySkeleton :look="layout" />
          </template>

          <template #empty>
            <div class="gallery__empty">
              <p class="gallery__empty-text">{{ t('gallery.empty') }}</p>
              <LButton variant="secondary" size="sm" @click="filters = emptyFilters()">
                {{ t('gallery.clearFilters') }}
              </LButton>
            </div>
          </template>

          <GalleryTable
            v-if="layout.view === 'table'"
            ref="galleryRef"
            :images="images"
            :look="layout"
            :selected-ids="selection.selected.value"
            :sort-type="sortType"
            :sort-direction="sortDirection"
            :sortable="sorts"
            :loading-more="list.loadingMore.value"
            :has-more="list.hasMore.value"
            context-enabled
            @select="onSelect"
            @select-all="onSelectAll"
            @contextmenu="onContextMenu"
            @load-more="list.loadMore()"
            @favorite="onToggleFavorite"
            @sort="sortBy"
          />
          <GalleryVirtual
            v-else
            ref="galleryRef"
            :images="images"
            :look="layout"
            :selectable="selection.active.value"
            :selected-ids="selection.selected.value"
            :scroll-el="bodyRef"
            :loading-more="list.loadingMore.value"
            :has-more="list.hasMore.value"
            context-enabled
            @select="onSelect"
            @contextmenu="onContextMenu"
            @load-more="list.loadMore()"
            @favorite="onToggleFavorite"
            @resize="gridWidth = $event"
          />

          <div
            v-if="layout.view !== 'table' && list.loadingMore.value"
            class="gallery__more"
            role="status"
          >
            <LSpinner :size="20" />
          </div>
        </LAsyncState>

        <div
          v-if="marquee"
          class="gallery__marquee"
          :style="{
            left: `${marquee.x}px`,
            top: `${marquee.y}px`,
            width: `${marquee.w}px`,
            height: `${marquee.h}px`,
          }"
        />
      </div>

      <LSelectionBar
        :count="selection.count.value"
        :total="images.length"
        @select-all="onSelectAll()"
        @clear="selection.clear()"
      >
        <LSelectionAction
          v-if="picked.canTags"
          icon="edit"
          :label="t('selection.assignTags')"
          @click="openFor('tags', selectedImages)"
        />
        <template v-if="!isMobile">
          <LSelectionAction
            v-if="picked.canSource"
            icon="film"
            :label="t('selection.assignEpisode')"
            @click="openFor('episode', selectedImages)"
          />
          <LSelectionAction
            icon="star"
            secondary
            :label="picked.favoriteLabel"
            :loading="running"
            @click="toggleFavorites(selectedImages)"
          />
          <LSelectionAction
            icon="download"
            secondary
            :label="t('selection.download')"
            :loading="downloading"
            @click="download(selectedImages)"
          />
        </template>
        <LDropdown v-if="isMobile || picked.canSource || picked.canRetag" align="right">
          <template #trigger="{ toggle, open }">
            <LSelectionAction
              icon="more"
              secondary
              :label="t('selection.more')"
              :aria-expanded="open"
              @click="toggle"
            />
          </template>
          <template #menu="{ close }">
            <!-- What does not fit in the bar on a phone. -->
            <template v-if="isMobile">
              <LMenuItem
                v-if="picked.canSource"
                icon="film"
                @select="(close(), openFor('episode', selectedImages))"
              >
                {{ t('selection.assignEpisode') }}
              </LMenuItem>
              <LMenuItem icon="star" @select="(close(), toggleFavorites(selectedImages))">
                {{ picked.favoriteLabel }}
              </LMenuItem>
              <LMenuItem
                icon="download"
                :disabled="downloading"
                @select="(close(), download(selectedImages))"
              >
                {{ t('selection.download') }}
              </LMenuItem>
            </template>
            <LMenuItem
              v-if="picked.canRetag"
              icon="sparkles"
              @select="(close(), openFor('retag', selectedImages))"
            >
              {{ t('retag.title') }}
            </LMenuItem>
            <template v-if="picked.canSource">
              <LMenuItem
                v-if="picked.linked"
                icon="unlink"
                @select="(close(), askUnlink(selectedImages, unlink))"
              >
                {{ t('selection.unlink') }}
              </LMenuItem>
              <LMenuItem
                v-if="picked.hasScreenshots"
                icon="picture"
                @select="(close(), askUnlink(selectedImages, markFanart))"
              >
                {{ t('selection.markFanart') }}
              </LMenuItem>
              <LMenuItem
                v-if="picked.hasFanart"
                icon="film"
                @select="(close(), markScreenshot(selectedImages))"
              >
                {{ t('selection.markScreenshot') }}
              </LMenuItem>
            </template>
          </template>
        </LDropdown>
        <LSelectionAction
          v-if="picked.canDelete"
          icon="trash"
          danger
          :label="t('selection.delete')"
          @click="askDelete(selectedImages)"
        />
      </LSelectionBar>

      <LContextMenu :open="ctxMenu.open" :x="ctxMenu.x" :y="ctxMenu.y" @close="closeCtxMenu">
        <div v-if="!single" class="gallery__ctx-count mono">
          {{ t('selection.selected') }}: {{ ctxImages.length }}
        </div>
        <template v-if="single">
          <LMenuItem icon="external" @select="ctx(openInNewTab)">{{
            t('gallery.openInTab')
          }}</LMenuItem>
          <LMenuItem icon="check" @select="ctx(([image]) => selection.toggle(image!.id))">{{
            t(selection.selected.value.has(single.id) ? 'gallery.deselect' : 'gallery.select')
          }}</LMenuItem>
        </template>
        <LMenuDivider />
        <LMenuItem icon="star" @select="ctx(toggleFavorites)">{{
          clicked.favoriteLabel
        }}</LMenuItem>
        <LMenuItem icon="download" :disabled="downloading" @select="ctx(download)">{{
          t('selection.download')
        }}</LMenuItem>
        <template v-if="single">
          <LMenuItem icon="picture" @select="ctx(([image]) => copyImage(image!))">{{
            t('image.copyImage')
          }}</LMenuItem>
          <LMenuItem icon="link" @select="ctx(([image]) => copyLink(hrefOf(image!)))">{{
            t('image.copyLink')
          }}</LMenuItem>
        </template>
        <template v-if="single?.episodeId">
          <LMenuDivider />
          <LMenuItem icon="grid" @select="ctx(showEpisode)">{{
            t('gallery.showEpisode')
          }}</LMenuItem>
          <LMenuItem
            icon="film"
            @select="ctx(([image]) => navigateTo(localePath(`/library/${image!.seriesId}`)))"
            >{{ t('gallery.openAnime') }}</LMenuItem
          >
        </template>
        <LMenuDivider />
        <LMenuItem
          v-if="clicked.canTags"
          icon="edit"
          @select="ctx((about) => openFor('tags', about))"
          >{{ t('selection.assignTags') }}</LMenuItem
        >
        <LMenuItem
          v-if="clicked.canRetag"
          icon="sparkles"
          @select="ctx((about) => openFor('retag', about))"
          >{{ t('retag.title') }}</LMenuItem
        >
        <template v-if="clicked.canSource">
          <LMenuItem icon="film" @select="ctx((about) => openFor('episode', about))">{{
            t('selection.assignEpisode')
          }}</LMenuItem>
          <LMenuItem
            v-if="clicked.linked"
            icon="unlink"
            @select="ctx((about) => askUnlink(about, unlink))"
            >{{ t('selection.unlink') }}</LMenuItem
          >
          <LMenuItem
            v-if="clicked.hasScreenshots"
            icon="picture"
            @select="ctx((about) => askUnlink(about, markFanart))"
            >{{ t('selection.markFanart') }}</LMenuItem
          >
          <LMenuItem v-if="clicked.hasFanart" icon="film" @select="ctx(markScreenshot)">{{
            t(single ? 'image.markScreenshot' : 'selection.markScreenshot')
          }}</LMenuItem>
        </template>
        <template v-if="single && canManageAnime">
          <LMenuDivider />
          <LMenuItem icon="user" @select="ctx(([image]) => assignModals?.openSetAvatar(image!))">{{
            t('selection.setAvatar')
          }}</LMenuItem>
          <LMenuItem
            icon="picture"
            @select="ctx(([image]) => assignModals?.openSetCover(image!))"
            >{{ t('selection.setCover') }}</LMenuItem
          >
        </template>
        <LMenuDivider />
        <LMenuItem v-if="clicked.canDelete" icon="trash" danger @select="ctx(askDelete)">{{
          t('selection.delete')
        }}</LMenuItem>
      </LContextMenu>

      <Transition name="fade">
        <button
          v-if="showToTop"
          type="button"
          class="gallery__totop"
          :aria-label="t('gallery.scrollTop')"
          :title="t('gallery.scrollTop')"
          @click="scrollToTop"
        >
          <LIcon name="chev" :size="20" :stroke="2" class="gallery__totop-icn" />
        </button>
      </Transition>
    </div>

    <BatchTagsModal
      :open="dialog === 'tags'"
      :count="subject.length"
      :common-tags="commonTags"
      :saving="running"
      @save="onBatchTags"
      @close="dialog = null"
    />
    <AssignEpisodeModal
      :open="dialog === 'episode'"
      :count="subject.length"
      :saving="running"
      @save="onAssignEpisode"
      @close="dialog = null"
    />
    <RetagModal
      :open="dialog === 'retag'"
      :count="subject.length"
      :loading="retagStarting"
      @start="onRetag"
      @close="dialog = null"
    />
    <ImageAssignModals ref="assignModals" />

    <LConfirm
      :open="questionOpen"
      :title="question?.title ?? ''"
      :body="question?.body"
      :confirm-label="question?.label"
      danger
      :loading="running"
      @confirm="onConfirmed"
      @cancel="questionOpen = false"
    />
  </div>
</template>

<style scoped>
.gallery {
  display: flex;
  height: calc(100dvh - var(--topnav-h));
}
.gallery__sidebar {
  height: 100%;
}
.gallery__drawer {
  position: fixed;
  inset: var(--topnav-h) 0 0;
  z-index: var(--z-overlay);
  background: var(--scrim);
}
.gallery__drawer-panel {
  height: 100%;
  box-shadow: var(--shadow-modal);
}
.gallery__drawer.fade-enter-active .gallery__drawer-panel,
.gallery__drawer.fade-leave-active .gallery__drawer-panel {
  transition: transform var(--dur-base) var(--ease-out);
}
.gallery__drawer.fade-enter-from .gallery__drawer-panel,
.gallery__drawer.fade-leave-to .gallery__drawer-panel {
  transform: translateX(-24px);
}
.gallery__main {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  position: relative;
}
.gallery__body {
  position: relative;
  flex: 1;
  overflow: auto;
  padding: 22px;
}
.gallery__body--compact {
  padding: 12px;
}
.gallery__body--selecting {
  user-select: none;
}
.gallery__marquee {
  position: absolute;
  z-index: var(--z-sticky);
  border: 1px solid var(--color-accent);
  background: var(--color-accent-dim);
  border-radius: var(--radius-s);
  pointer-events: none;
}
.gallery__more {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 0;
}
.gallery__totop {
  position: absolute;
  right: 22px;
  bottom: 22px;
  z-index: var(--z-sticky);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg);
  backdrop-filter: blur(8px);
  border: 1px solid var(--color-border-hi);
  color: var(--color-text);
  box-shadow: var(--shadow-card);
  transition:
    background var(--dur-fast),
    transform var(--dur-fast) var(--ease-out);
}
.gallery__totop:hover {
  background: var(--color-surface3);
  transform: translateY(-2px);
}
.gallery__totop-icn {
  transform: rotate(180deg);
}
.gallery__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: 60px 20px;
  text-align: center;
  border: 1px dashed var(--color-border);
  border-radius: var(--radius-m);
}
.gallery__empty-text {
  font-size: 14px;
  color: var(--color-muted);
  margin: 0;
}
.gallery__ctx-count {
  padding: 6px 10px 4px;
  font-size: 11px;
  color: var(--color-muted);
}
</style>
