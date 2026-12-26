<script setup lang="ts">
import { ref, shallowRef, computed, watch, onUnmounted } from 'vue'
import type { SeasonResponseDto, UpdateSeasonDto } from '~/types/season'
import type { SeriesResponseDto } from '~/types/series'
import type { AnimeView, SeasonView, EpisodeView } from '~/types/view'
import { ApiError } from '~/types/api'
import { deriveSeriesAggregates } from '~/utils/adapters'
import { imageUrlFromKey, shikimoriUrl, thumbUrlFromKey } from '~/utils/format'
import { parseLibraryLayout } from '~/utils/libraryLayout'
import { analyzeImageLuminance, isLightLuminance } from '~/utils/luminance'

interface SeriesBundle {
  series: SeriesResponseDto
  seasons: SeasonResponseDto[]
}

const { t } = useI18n()
const localePath = useLocalePath()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const { api } = useApi()
const adapters = useAdapters()
const { canManageAnime } = usePermissions()
const { theme } = useTheme()

const baseCdnUrl = config.public.baseCdnUrl as string
const seriesId = computed(() => String(route.params.id))
const activeSeasonId = ref<string | null>(
  typeof route.query.season === 'string' ? route.query.season : null,
)

const seriesResource = useAsyncResource<SeriesBundle>(async () => {
  const [series, seasons] = await Promise.all([
    api.getSeries(seriesId.value),
    api.listSeasons(seriesId.value),
  ])
  return { series, seasons }
})

const aggregates = computed(() => deriveSeriesAggregates(seriesResource.data.value?.seasons ?? []))

const anime = computed<AnimeView | null>(() => {
  const bundle = seriesResource.data.value
  if (!bundle) return null
  return adapters.toAnimeView({ ...bundle.series, ...aggregates.value })
})

const bannerUrl = ref<string | null>(null)
const coverIsLight = ref<boolean | null>(null)
const bannerImageId = computed(() => {
  if (anime.value?.coverImageId) return anime.value.coverImageId
  const list = seriesResource.data.value?.seasons ?? []
  const season = list.find((s) => s.id === activeSeasonId.value) ?? list[0]
  return season?.imageId ?? null
})
watch(
  bannerImageId,
  async (imageId) => {
    bannerUrl.value = null
    coverIsLight.value = null
    if (!imageId) return
    try {
      const img = await api.getImage(imageId)
      const url = imageUrlFromKey(img.storageKey, baseCdnUrl) || null
      bannerUrl.value = url
      if (url) {
        const luminance = await analyzeImageLuminance(url)
        if (luminance != null) coverIsLight.value = isLightLuminance(luminance)
      }
    } catch {}
  },
  { immediate: true },
)

const heroOnDarkCover = computed(() => theme.value === 'light' && coverIsLight.value === false)

const rawSeasons = computed(() => seriesResource.data.value?.seasons ?? [])
const seasons = computed<SeasonView[]>(() => rawSeasons.value.map((s) => adapters.toSeasonView(s)))

watch(
  seasons,
  (list) => {
    if (!list.length) return
    const valid = activeSeasonId.value && list.some((s) => s.id === activeSeasonId.value)
    if (!valid) activeSeasonId.value = list[0]!.id
  },
  { immediate: true },
)

watch(activeSeasonId, (id) => {
  if (!id || route.query.season === id) return
  void router.replace({ query: { ...route.query, season: id } }).catch(() => {})
})

const activeSeason = computed<SeasonView | null>(
  () => seasons.value.find((s) => s.id === activeSeasonId.value) ?? null,
)

const episodesResource = useAsyncResource<EpisodeView[]>(
  async () => {
    if (!activeSeasonId.value) return []
    const list = await api.listEpisodes(activeSeasonId.value)
    const views = list.map((e) => adapters.toEpisodeView(e))
    return Promise.all(
      views.map(async (view) => {
        if (!view.imageId) return view
        try {
          const img = await api.getImage(view.imageId)
          return { ...view, thumbUrl: thumbUrlFromKey(img.storageKey, baseCdnUrl, true) || null }
        } catch {
          return view
        }
      }),
    )
  },
  { watch: [activeSeasonId] },
)

const seasonImagesCount = computed(() =>
  (episodesResource.data.value ?? []).reduce((sum, e) => sum + e.imagesCount, 0),
)

const ratingText = computed(() =>
  anime.value?.rating != null ? anime.value.rating.toFixed(1) : '—',
)

function selectSeason(id: string): void {
  activeSeasonId.value = id
}

const activeSeasonDto = computed(
  () => rawSeasons.value.find((season) => season.id === activeSeasonId.value) ?? null,
)

const importOpen = ref(false)
const importing = ref(false)
const importError = ref<string | null>(null)

function openImport(): void {
  importError.value = null
  importOpen.value = true
}

async function submitImport(url: string): Promise<void> {
  importing.value = true
  importError.value = null
  try {
    const imported = await api.importSeason(seriesId.value, url)
    importOpen.value = false
    await seriesResource.retry()
    // Select the imported season from the freshly loaded list. If the backend
    // hasn't surfaced it yet, fall back to the first season instead of leaving
    // an invalid id that renders an empty page until a manual refresh.
    const list = seriesResource.data.value?.seasons ?? []
    const hasImported = list.some((s) => s.id === imported.seasonId)
    activeSeasonId.value = hasImported ? imported.seasonId : (list[0]?.id ?? null)
  } catch (error: unknown) {
    importError.value = error instanceof ApiError ? error.message : t('library.importFailed')
  } finally {
    importing.value = false
  }
}

// ── The anime itself ─────────────────────────────────────────────────────────
const { toSeries } = useGalleryLink()
const { value: layout, change: changeLayout } = useScreenSetting('library', parseLibraryLayout)

const editor = ref<{
  edit: (
    series: SeriesResponseDto,
    coverUrl: string | null,
    inside: { seasons: number; episodes: number; images: number },
  ) => void
} | null>(null)
async function openEditSeries(): Promise<void> {
  const bundle = seriesResource.data.value
  if (!bundle) return
  const facets = await api.gallerySeries().catch(() => null)
  editor.value?.edit(bundle.series, bannerUrl.value, {
    seasons: bundle.seasons.length,
    episodes: aggregates.value.episodesCount,
    images: facets?.series.find((s) => s.seriesId === seriesId.value)?.imagesCount ?? 0,
  })
}
function onSeriesSaved(series: SeriesResponseDto): void {
  const bundle = seriesResource.data.value
  if (bundle) seriesResource.data.value = { ...bundle, series }
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof ApiError && error.message ? error.message : fallback
}

// ── Seasons ──────────────────────────────────────────────────────────────────
const seasonOpen = ref(false)
/** null: a new one. */
const seasonTarget = ref<SeasonResponseDto | null>(null)
const savingSeason = ref(false)
const deletingSeason = ref(false)
const seasonError = ref<string | null>(null)

function openSeason(season: SeasonResponseDto | null): void {
  seasonTarget.value = season
  seasonError.value = null
  seasonOpen.value = true
}

async function submitSeason(payload: UpdateSeasonDto & { number: number }): Promise<void> {
  const season = seasonTarget.value
  savingSeason.value = true
  seasonError.value = null
  try {
    if (!season) {
      const { number, title } = payload
      const created = await api.createSeason(seriesId.value, { number, title: title ?? undefined })
      activeSeasonId.value = created.id
    } else {
      await api.updateSeason(season.id, payload)
      // The one that had the number gets the old one.
      const other = rawSeasons.value.find((s) => s.id !== season.id && s.number === payload.number)
      if (other && !payload.seriesId) await api.updateSeason(other.id, { number: season.number })
    }
    seasonOpen.value = false
    await seriesResource.refresh()
  } catch (error: unknown) {
    seasonError.value = messageOf(
      error,
      t(season ? 'library.updateSeasonFailed' : 'library.createSeasonFailed'),
    )
  } finally {
    savingSeason.value = false
  }
}

async function deleteSeason(): Promise<void> {
  const season = seasonTarget.value
  if (!season) return
  deletingSeason.value = true
  seasonError.value = null
  try {
    await api.deleteSeason(season.id)
    seasonOpen.value = false
    activeSeasonId.value = null
    await seriesResource.refresh()
  } catch (error: unknown) {
    seasonError.value =
      error instanceof ApiError && error.status === 409
        ? t('library.seasonHasEpisodes')
        : t('library.deleteSeasonFailed')
  } finally {
    deletingSeason.value = false
  }
}

// ── Episodes ─────────────────────────────────────────────────────────────────
const { animeEditing } = useBackendFeatures()
const episodes = computed(() => episodesResource.data.value ?? [])

const episodeOpen = ref(false)
/** null: new ones. */
const episodeTarget = ref<EpisodeView | null>(null)
const savingEpisode = ref(false)
const deletingEpisode = ref(false)
const episodeError = ref<string | null>(null)

function openEpisodeForm(episode: EpisodeView | null): void {
  episodeTarget.value = episode
  episodeError.value = null
  episodeOpen.value = true
}

async function changeEpisodes(job: () => Promise<unknown>, failed: string): Promise<void> {
  episodeError.value = null
  try {
    await job()
    episodeOpen.value = false
  } catch (error: unknown) {
    episodeError.value = messageOf(error, failed)
  }
  await episodesResource.refresh()
}
async function submitEpisode(payload: { number: number; title: string | null }): Promise<void> {
  const target = episodeTarget.value
  if (!target) return
  savingEpisode.value = true
  await changeEpisodes(async () => {
    await api.updateEpisode(target.id, payload)
    const other = episodes.value.find((e) => e.id !== target.id && e.number === payload.number)
    if (other) await api.updateEpisode(other.id, { number: target.number })
  }, t('library.updateEpisodeFailed'))
  savingEpisode.value = false
}
async function createEpisodes(numbers: number[], title: string | null): Promise<void> {
  const season = activeSeasonId.value
  if (!season) return
  savingEpisode.value = true
  await changeEpisodes(async () => {
    for (const number of numbers) {
      await api.createEpisode(season, { number, title: title ?? undefined })
    }
  }, t('library.createEpisodesFailed'))
  savingEpisode.value = false
}
async function deleteEpisode(): Promise<void> {
  const target = episodeTarget.value
  if (!target) return
  deletingEpisode.value = true
  await changeEpisodes(() => api.deleteEpisode(target.id), t('library.deleteFailed'))
  deletingEpisode.value = false
}

// Several at once, in the table.
const selection = useSelection('episodes-selection')
const { running, run } = useBatch(selection)
const selectedEpisodes = computed(() =>
  episodes.value.filter((episode) => selection.selected.value.has(episode.id)),
)
const batchMode = ref<'renumber' | 'move' | null>(null)
/** The episodes that the open dialog is about. */
const batchEpisodes = shallowRef<EpisodeView[]>([])
function openBatch(mode: 'renumber' | 'move', about: EpisodeView[]): void {
  batchEpisodes.value = about
  batchMode.value = mode
}

// ── Questions before deleting ────────────────────────────────────────────────
interface Question {
  title: string
  body: () => string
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
const imagesStay = (n: number): string => (n ? t('library.imagesStay', { n }, n) : '')

function askDeleteEpisodes(about: EpisodeView[]): void {
  ask({
    title: t('library.deleteEpisodesTitle', { n: about.length }, about.length),
    body: () => imagesStay(about.reduce((sum, episode) => sum + episode.imagesCount, 0)),
    act: async () => {
      await run(
        about.map((e) => e.id),
        (id) => api.deleteEpisode(id),
        (n) => t('library.episodesDeleted', { n }),
      )
      await episodesResource.refresh()
    },
  })
}

function onSelect(id: string, mods: { shift: boolean; meta: boolean }): void {
  if (mods.shift) {
    selection.selectRange(
      id,
      episodes.value.map((e) => e.id),
    )
  } else selection.toggle(id)
}
function onSelectAll(on = true): void {
  if (on) selection.selectAll(episodes.value.map((e) => e.id))
  else selection.clear()
}
watch([activeSeasonId, () => layout.value.episodesView], () => selection.clear())
onUnmounted(() => selection.clear())

async function onRenumber(numbers: Map<string, number>): Promise<void> {
  await run(
    [...numbers.keys()],
    (id) => api.updateEpisode(id, { number: numbers.get(id)! }),
    (n) => t('library.episodesRenumbered', { n }),
  )
  batchMode.value = null
  await episodesResource.refresh()
}
async function onMove(seasonId: string): Promise<void> {
  await run(
    batchEpisodes.value.map((e) => e.id),
    (id) => api.updateEpisode(id, { seasonId }),
    (n) => t('library.episodesMoved', { n }),
  )
  batchMode.value = null
  await episodesResource.refresh()
}
function episodeQueryLabel(episode: EpisodeView): string {
  return `E${String(episode.number).padStart(2, '0')} · ${episode.title}`
}

function episodeImages(episode: EpisodeView) {
  return {
    path: localePath('/'),
    query: {
      seriesId: seriesId.value,
      seriesTitle: anime.value?.title || undefined,
      seasonId: activeSeasonId.value || undefined,
      seasonLabel: activeSeason.value?.title || undefined,
      episodeId: episode.id,
      episodeLabel: episodeQueryLabel(episode),
    },
  }
}
function openEpisode(episode: EpisodeView): void {
  void navigateTo(episodeImages(episode))
}

// ── Right click ──────────────────────────────────────────────────────────────
const { copyLink, copyText } = useCopyLink()
const toasts = useToasts()
function openTab(url: string): void {
  window.open(url, '_blank', 'noopener')
}

const menu = ref({ open: false, x: 0, y: 0 })
/** The episodes the menu is about; none when it is about the season. */
const menuEpisodes = shallowRef<EpisodeView[]>([])
const single = computed(() => (menuEpisodes.value.length === 1 ? menuEpisodes.value[0]! : null))

// On one of several selected episodes it is about all of them, as in the gallery.
function openEpisodeMenu(episode: EpisodeView, position: { x: number; y: number }): void {
  menuEpisodes.value = selection.selected.value.has(episode.id) ? selectedEpisodes.value : [episode]
  menu.value = { open: true, ...position }
}
function openSeasonMenu(id: string, event: MouseEvent): void {
  selectSeason(id)
  menuEpisodes.value = []
  menu.value = { open: true, x: event.clientX, y: event.clientY }
}
function closeMenu(): void {
  menu.value = { ...menu.value, open: false }
}
/** Closes the menu and does it with the episodes it was about. */
function ctx(action: (about: EpisodeView[]) => unknown): void {
  closeMenu()
  action(menuEpisodes.value)
}

const episodeHref = (episode: EpisodeView): string => router.resolve(episodeImages(episode)).href
const seasonLocation = computed(() => ({
  path: localePath(`/library/${seriesId.value}`),
  query: { season: activeSeasonId.value ?? undefined },
}))
const seasonImages = computed(() => ({
  path: localePath('/'),
  query: {
    seriesId: seriesId.value,
    seriesTitle: anime.value?.title || undefined,
    seasonId: activeSeasonId.value || undefined,
    seasonLabel: activeSeason.value?.title || undefined,
  },
}))
function askDeleteSeason(): void {
  const season = activeSeasonDto.value
  if (!season) return
  ask({
    title: `${t('library.deleteSeason')}: ${activeSeason.value?.title ?? ''}`,
    // The episodes may still be loading.
    body: () => {
      const n = episodes.value.length
      const inside = n
        ? t('library.deleteEpisodesInside', { episodes: t('library.episodesCount', { n }, n) })
        : ''
      return [t('library.deleteSeasonConfirm'), inside, imagesStay(seasonImagesCount.value)]
        .filter(Boolean)
        .join(' ')
    },
    act: async () => {
      seasonTarget.value = season
      await deleteSeason()
      if (seasonError.value) toasts.push(seasonError.value, { tone: 'error' })
    },
  })
}

const seoTitle = computed(() =>
  anime.value ? `${anime.value.title} — ${t('app.name')}` : t('seo.libraryTitle'),
)
useSeoMeta({
  title: () => seoTitle.value,
  description: () => t('seo.libraryDescription'),
})
</script>

<template>
  <div class="detail">
    <LAsyncState
      :status="seriesResource.status.value"
      :error="seriesResource.error.value"
      @retry="seriesResource.retry"
    >
      <template #loading>
        <LSkeleton class="detail__hero-skeleton" radius="0" />
        <section class="body">
          <div class="detail__tabs-skeleton">
            <LSkeleton width="96px" height="34px" radius="var(--radius-m)" />
            <LSkeleton width="96px" height="34px" radius="var(--radius-m)" />
          </div>
          <LSkeleton height="64px" radius="var(--radius-m)" class="detail__strip-skeleton" />
          <div class="episodes">
            <LSkeleton v-for="n in 8" :key="n" height="72px" radius="var(--radius-m)" />
          </div>
        </section>
      </template>

      <template v-if="anime">
        <section class="hero" :class="{ 'hero--on-dark-cover': heroOnDarkCover }">
          <div class="hero__media">
            <LImage variant="banner" :src="bannerUrl" :hue="anime.hue" :alt="anime.title" />
          </div>
          <div class="hero__scrim" aria-hidden="true" />

          <nav class="hero__crumb mono" :aria-label="t('library.yourAnime')">
            <NuxtLink :to="localePath('/library')" class="hero__crumb-link">
              {{ t('nav.library') }}
            </NuxtLink>
            <LIcon name="chevR" :size="11" />
            <span>{{ anime.title.toUpperCase() }}</span>
          </nav>

          <div class="hero__actions">
            <LButton
              variant="secondary"
              size="sm"
              icon="grid"
              @click="navigateTo(toSeries({ id: seriesId, title: anime.title }))"
              >{{ t('tagEdit.toImages') }}</LButton
            >
            <LButton
              v-if="canManageAnime"
              variant="secondary"
              size="sm"
              icon="edit"
              @click="openEditSeries"
              >{{ t('library.editSeries') }}</LButton
            >
          </div>

          <div class="hero__info">
            <div v-if="anime.titleSecondary" class="hero__copyright mono">
              {{ anime.titleSecondary }}
            </div>
            <h1 class="hero__title">{{ anime.title }}</h1>
            <div class="hero__meta">
              <span class="hero__rating">
                <LIcon name="star" :size="14" :stroke="0" class="hero__star" />
                <strong>{{ ratingText }}</strong>
              </span>
              <template v-if="anime.year">
                <span class="hero__sep" />
                <span>{{ anime.year }}</span>
              </template>
              <span class="hero__sep" />
              <span>{{
                t('library.seasonsCount', { n: anime.seasonsCount }, anime.seasonsCount)
              }}</span>
              <span class="hero__sep" />
              <span>{{
                t('library.episodesCount', { n: anime.episodesCount }, anime.episodesCount)
              }}</span>
              <template v-if="anime.isOngoing">
                <span class="hero__sep" />
                <span class="hero__status">
                  <span class="hero__dot" aria-hidden="true" />
                  {{ t('library.ongoing') }}
                </span>
              </template>
            </div>
          </div>
        </section>

        <section class="body">
          <div class="tabs">
            <button
              v-for="season in seasons"
              :key="season.id"
              type="button"
              class="tab"
              :class="{ 'tab--active': season.id === activeSeasonId }"
              :aria-current="season.id === activeSeasonId ? 'true' : undefined"
              @click="selectSeason(season.id)"
              @contextmenu.prevent="openSeasonMenu(season.id, $event)"
            >
              {{ season.title }}
            </button>
            <LButton
              v-if="canManageAnime"
              variant="ghost"
              size="sm"
              icon="plus"
              class="tabs__new"
              @click="openSeason(null)"
            >
              {{ t('library.newSeason') }}
            </LButton>
            <span class="tabs__spacer" />
            <LButton
              v-if="canManageAnime"
              variant="outline"
              size="sm"
              icon="download"
              @click="openImport"
            >
              {{ t('library.importShikimori') }}
            </LButton>
          </div>

          <SeasonMetaStrip
            v-if="activeSeason"
            :season="activeSeason"
            :images-count="seasonImagesCount"
            :editable="canManageAnime"
            @edit="openSeason(activeSeasonDto)"
          />

          <p v-if="!seasons.length" class="none">{{ t('library.noSeasons') }}</p>

          <div v-if="activeSeason" class="epbar">
            <LButton
              v-if="canManageAnime"
              variant="outline"
              size="sm"
              icon="plus"
              @click="openEpisodeForm(null)"
              >{{ t('library.addEpisodes') }}</LButton
            >
            <span class="tabs__spacer" />
            <LSegmented
              :model-value="layout.episodesView"
              :options="[
                { value: 'cards', icon: 'grid', label: t('library.viewCards') },
                { value: 'table', icon: 'list', label: t('library.viewTable') },
              ]"
              :label="t('gallery.view')"
              @update:model-value="changeLayout({ episodesView: $event })"
            />
          </div>

          <LAsyncState
            v-if="activeSeason"
            :status="
              episodesResource.status.value === 'empty' ? 'success' : episodesResource.status.value
            "
            :error="episodesResource.error.value"
            @retry="episodesResource.retry"
          >
            <template #loading>
              <LTableSkeleton
                v-if="layout.episodesView === 'table'"
                :row-height="58"
                :checks="canManageAnime"
              />
              <div v-else class="episodes">
                <LSkeleton v-for="n in 8" :key="n" height="72px" radius="var(--radius-m)" />
              </div>
            </template>

            <EpisodesTable
              v-if="layout.episodesView === 'table'"
              :episodes="episodes"
              :selected-ids="selection.selected.value"
              :editable="canManageAnime"
              @open="
                $event.isEmpty && canManageAnime ? openEpisodeForm($event) : openEpisode($event)
              "
              @edit="openEpisodeForm"
              @menu="openEpisodeMenu"
              @select="onSelect"
              @select-all="onSelectAll"
            />
            <p v-else-if="!episodes.length" class="none">{{ t('library.noEpisodes') }}</p>
            <div v-else class="episodes">
              <EpisodeCard
                v-for="episode in episodes"
                :key="episode.id"
                v-reveal
                :episode="episode"
                :editable="canManageAnime"
                @select="openEpisode"
                @edit="openEpisodeForm"
                @menu="openEpisodeMenu"
              />
            </div>
          </LAsyncState>
        </section>
      </template>
    </LAsyncState>

    <ImportShikimoriModal
      :open="importOpen"
      :title="t('library.importSeasonTitle')"
      :saving="importing"
      :error="importError"
      @submit="submitImport"
      @close="importOpen = false"
    />
    <SeriesEditor
      ref="editor"
      @saved="onSeriesSaved"
      @deleted="navigateTo(localePath('/library'))"
    />
    <SeasonEditModal
      :open="seasonOpen"
      :season="seasonTarget"
      :siblings="rawSeasons"
      :episodes-count="episodes.length"
      :images-count="seasonImagesCount"
      :saving="savingSeason"
      :deleting="deletingSeason"
      :error="seasonError"
      @submit="submitSeason"
      @delete="deleteSeason"
      @close="seasonOpen = false"
    />
    <EpisodeEditModal
      :open="episodeOpen"
      :episode="episodeTarget"
      :siblings="episodes"
      :saving="savingEpisode"
      :deleting="deletingEpisode"
      :error="episodeError"
      @submit="submitEpisode"
      @create="createEpisodes"
      @delete="deleteEpisode"
      @close="episodeOpen = false"
    />
    <EpisodesBatchModal
      :mode="batchMode"
      :selected="batchEpisodes"
      :siblings="episodes"
      :series-id="seriesId"
      :season-id="activeSeasonId"
      :saving="running"
      @renumber="onRenumber"
      @move="onMove"
      @close="batchMode = null"
    />
    <LConfirm
      :open="questionOpen"
      :title="question?.title ?? ''"
      :body="question?.body()"
      :confirm-label="t('common.delete')"
      danger
      :loading="running || deletingSeason"
      @confirm="onConfirmed"
      @cancel="questionOpen = false"
    />
    <LContextMenu :open="menu.open" :x="menu.x" :y="menu.y" @close="closeMenu">
      <template v-if="menuEpisodes.length">
        <div v-if="!single" class="ctx-count mono">
          {{ t('selection.selected') }}: {{ menuEpisodes.length }}
        </div>
        <template v-if="single">
          <LMenuItem
            icon="grid"
            :disabled="single.isEmpty"
            @select="ctx(([episode]) => openEpisode(episode!))"
            >{{ t('tagEdit.toImages') }}</LMenuItem
          >
          <LMenuItem
            icon="external"
            :disabled="single.isEmpty"
            @select="ctx(([episode]) => openTab(episodeHref(episode!)))"
            >{{ t('gallery.openInTab') }}</LMenuItem
          >
          <LMenuItem
            v-if="canManageAnime && layout.episodesView === 'table'"
            icon="check"
            @select="ctx(([episode]) => selection.toggle(episode!.id))"
            >{{
              t(selection.selected.value.has(single.id) ? 'gallery.deselect' : 'gallery.select')
            }}</LMenuItem
          >
          <LMenuDivider />
          <LMenuItem icon="link" @select="ctx(([episode]) => copyLink(episodeHref(episode!)))">{{
            t('image.copyLink')
          }}</LMenuItem>
          <LMenuItem icon="copy" @select="ctx(([episode]) => copyText(episode!.title))">{{
            t('library.copyTitle')
          }}</LMenuItem>
        </template>
        <template v-if="canManageAnime">
          <LMenuDivider />
          <LMenuItem
            v-if="single"
            icon="edit"
            @select="ctx(([episode]) => openEpisodeForm(episode!))"
            >{{ t('library.editEpisode') }}</LMenuItem
          >
          <LMenuItem v-else icon="sort" @select="ctx((about) => openBatch('renumber', about))">{{
            t('library.renumber')
          }}</LMenuItem>
          <LMenuItem
            v-if="animeEditing"
            icon="arrowR"
            @select="ctx((about) => openBatch('move', about))"
            >{{ t('library.move') }}</LMenuItem
          >
          <LMenuDivider />
          <LMenuItem icon="trash" danger @select="ctx(askDeleteEpisodes)">{{
            t('selection.delete')
          }}</LMenuItem>
        </template>
      </template>
      <template v-else>
        <LMenuItem
          icon="grid"
          :disabled="!seasonImagesCount"
          @select="ctx(() => navigateTo(seasonImages))"
          >{{ t('tagEdit.toImages') }}</LMenuItem
        >
        <LMenuItem
          icon="external"
          @select="ctx(() => openTab(router.resolve(seasonLocation).href))"
          >{{ t('gallery.openInTab') }}</LMenuItem
        >
        <LMenuItem
          v-if="activeSeasonDto?.shikimoriId"
          icon="globe"
          @select="ctx(() => openTab(shikimoriUrl(activeSeasonDto!.shikimoriId!)))"
          >{{ t('library.openShikimori') }}</LMenuItem
        >
        <LMenuDivider />
        <LMenuItem icon="link" @select="ctx(() => copyLink(router.resolve(seasonLocation).href))">{{
          t('image.copyLink')
        }}</LMenuItem>
        <template v-if="canManageAnime">
          <LMenuDivider />
          <LMenuItem icon="edit" @select="ctx(() => openSeason(activeSeasonDto))">{{
            t('library.editSeason')
          }}</LMenuItem>
          <LMenuItem icon="plus" @select="ctx(() => openEpisodeForm(null))">{{
            t('library.addEpisodes')
          }}</LMenuItem>
          <LMenuDivider />
          <LMenuItem icon="trash" danger @select="ctx(askDeleteSeason)">{{
            t('library.deleteSeason')
          }}</LMenuItem>
        </template>
      </template>
    </LContextMenu>
    <LSelectionBar
      v-if="canManageAnime"
      fixed
      :count="selection.count.value"
      :total="episodes.length"
      @select-all="onSelectAll()"
      @clear="selection.clear()"
    >
      <LSelectionAction
        icon="sort"
        :label="t('library.renumber')"
        @click="openBatch('renumber', selectedEpisodes)"
      />
      <LSelectionAction
        v-if="animeEditing"
        icon="arrowR"
        :label="t('library.move')"
        @click="openBatch('move', selectedEpisodes)"
      />
      <LSelectionAction
        icon="trash"
        danger
        :label="t('selection.delete')"
        @click="askDeleteEpisodes(selectedEpisodes)"
      />
    </LSelectionBar>
  </div>
</template>

<style scoped>
.hero {
  position: relative;
  height: clamp(360px, 40vh, 620px);
  overflow: hidden;
  border-bottom: 1px solid var(--color-border);
}
.detail__hero-skeleton {
  height: clamp(360px, 40vh, 620px);
  width: 100%;
}
.detail__tabs-skeleton {
  display: flex;
  gap: var(--space-2);
  margin-bottom: var(--space-6);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}
.detail__strip-skeleton {
  margin-bottom: var(--space-6);
}
.hero__media {
  position: absolute;
  inset: 0;
}
.hero__scrim {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(to top, var(--color-bg) 0%, transparent 60%),
    linear-gradient(
      to right,
      color-mix(in srgb, var(--color-bg) 80%, transparent) 0%,
      transparent 50%
    );
}
.hero--on-dark-cover .hero__scrim {
  background:
    linear-gradient(to top, rgba(6, 7, 10, 0.92) 0%, transparent 62%),
    linear-gradient(to right, rgba(6, 7, 10, 0.6) 0%, transparent 55%);
}
.hero--on-dark-cover .hero__title,
.hero--on-dark-cover .hero__rating strong {
  color: #f4f6f9;
}
.hero--on-dark-cover .hero__meta {
  color: rgba(244, 246, 249, 0.82);
}
.hero--on-dark-cover .hero__crumb {
  color: rgba(244, 246, 249, 0.7);
}
.hero--on-dark-cover .hero__crumb-link {
  color: rgba(244, 246, 249, 0.6);
}
.hero--on-dark-cover .hero__crumb-link:hover {
  color: rgba(244, 246, 249, 0.92);
}
.hero--on-dark-cover .hero__sep {
  background: rgba(244, 246, 249, 0.25);
}
.hero__crumb {
  position: absolute;
  top: 18px;
  left: 22px;
  /* Up to the buttons. */
  right: 380px;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  letter-spacing: 0.8px;
  color: var(--color-text2);
}
.hero__crumb > :last-child {
  overflow: hidden;
  text-overflow: ellipsis;
}
.hero__crumb > :not(:last-child) {
  flex-shrink: 0;
}
.hero__crumb-link {
  color: var(--color-muted);
}
.hero__crumb-link:hover {
  color: var(--color-text2);
}
.hero__actions {
  position: absolute;
  top: 14px;
  right: 22px;
  z-index: 1;
  display: flex;
  gap: var(--space-2);
}
.epbar {
  display: flex;
  align-items: center;
  margin-bottom: var(--space-4);
}
.ctx-count {
  padding: 6px 10px 4px;
  font-size: 11px;
  color: var(--color-muted);
}
.none {
  padding: 40px 0;
  text-align: center;
  font-size: 13.5px;
  color: var(--color-muted);
}
.hero__info {
  position: absolute;
  left: 32px;
  right: 32px;
  bottom: 24px;
}
.hero__copyright {
  font-size: 11px;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--color-accent);
  margin-bottom: 8px;
}
.hero__title {
  font-size: 52px;
  font-weight: 600;
  letter-spacing: -1.5px;
  line-height: 1;
  margin-bottom: 14px;
}
.hero__meta {
  display: flex;
  align-items: center;
  gap: 18px;
  font-size: 13.5px;
  color: var(--color-text2);
  flex-wrap: wrap;
}
.hero__rating {
  display: flex;
  align-items: center;
  gap: 6px;
}
.hero__rating strong {
  font-weight: 600;
  color: var(--color-text);
}
.hero__star {
  fill: var(--color-warn);
  color: var(--color-warn);
}
.hero__sep {
  width: 1px;
  height: 14px;
  background: var(--color-border);
}
.hero__status {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--color-ok) 13%, transparent);
  color: var(--color-ok);
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.8px;
}
.hero__dot {
  width: 5px;
  height: 5px;
  border-radius: var(--radius-pill);
  background: var(--color-ok);
  animation: lumia-pulse 1.6s ease-in-out infinite;
}
.body {
  padding: var(--space-7) var(--space-8) var(--space-10);
}
.tabs {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-6);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
  flex-wrap: wrap;
}
.tab {
  padding: 8px 16px;
  border-radius: var(--radius-m);
  font-size: 14px;
  font-weight: 600;
  color: var(--color-muted);
  background: transparent;
  border: 1px solid transparent;
  transition: background var(--dur-fast);
}
.tab:hover {
  color: var(--color-text2);
}
.tab--active {
  color: var(--color-text);
  background: var(--color-surface2);
  border-color: var(--color-border);
}
.tabs__new {
  margin-left: var(--space-1);
}
.tabs__spacer {
  flex: 1;
}
.episodes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
}

@media (max-width: 1024px) {
  .episodes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 768px) {
  /* As high as it needs to be: a long title must not run into the buttons. */
  .hero {
    display: flex;
    flex-direction: column;
    height: auto;
    min-height: 280px;
    padding: 18px 20px 24px;
  }
  .hero__crumb,
  .hero__actions,
  .hero__info {
    position: relative;
    inset: auto;
  }
  .hero__actions {
    flex-wrap: wrap;
    margin: 14px 0 28px;
  }
  .hero__info {
    margin-top: auto;
  }
  .hero__title {
    overflow-wrap: anywhere;
    font-size: 32px;
    letter-spacing: -1px;
  }
  .body {
    padding: var(--space-5) var(--space-4) var(--space-8);
  }
  .episodes {
    grid-template-columns: minmax(0, 1fr);
  }
  .hero__meta {
    gap: 6px 14px;
  }
  .hero__sep {
    display: none;
  }
}
</style>
