<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { parseInventoryText, resolveItems } from '@/modules/inventoryParser'
import { compareInventories, formatEcusDiff, STATUS } from '@/modules/inventoryCompare'
import { daysBetween, mandateBilans } from '@/modules/inventoryRegistry'
import { placeLabelFr, entryTitle, bilanTitle, comparisonTitle, withTitle } from '@/modules/registryBBcode'
import useRegistryExport from '@/use/useRegistryExport'
import InventoryDiffTable from '@/components/registry/InventoryDiffTable.vue'
import { formatFieldDate } from '@/modules/playerDates'
import { useInventoryStore } from '@/stores/inventoryStore'
import ChestLoader from '@/components/loading/ChestLoader.vue'
import AccessDenied from '@/components/loading/AccessDenied.vue'

/*
  Le Registre des stocks (PR 3a) :
  la mémoire d'une ville ou d'une province, transmise d'un titulaire au suivant. LECTURE : l'historique des inventaires inscrits depuis
  le Bilan des stocks, navigable dans le temps, et la comparaison de deux inscriptions (le moteur de La Balance, `inventoryCompare.js`).
  PR 3b : les bilans de mi-mandat et de fin de mandat (évolution entre l'inventaire hérité et la dernière inscription
  avant la date), et l'export BBCode (une inscription, un bilan, la comparaison libre). Tout vient des dates du
  serveur (`mandate`) ; les calculs vivent dans `modules/inventoryRegistry.js`.

  ⚠️ Aucune règle côté site : qui lit quoi, le serveur le dit (`GET inventory-scopes`, puis le registre du niveau) ; un refus s'affiche tel quel.
  Les calculs se font ICI, avec le parseur : le serveur sert les textes déchiffrés. Rien n'est gardé dans le navigateur.
  L'auteur d'une inscription en vigueur n'est jamais nommé (politique §3) : seulement « inscrit par vous » et le rédacteur d'une inscription
  REMPLACÉE.
*/
const { t, locale } = useI18n()
const store = useInventoryStore()

const ready = ref(false)
const level = ref(null)
const selectedId = ref(null)
const compareId = ref('')

// Les niveaux de registre que le personnage actif peut ouvrir MAINTENANT : la ville (maire) et la province (commissaire au commerce, dirigeant).
const levels = computed(() => ['city', 'province'].filter(lv => store.scopes?.[lv]))
const levelLabel = lv => t(lv === 'city' ? 'EconomyInventory.LevelCity' : 'EconomyInventory.LevelProvince', { name: store.scopes?.[lv]?.name ?? '' })

const registry = computed(() => (level.value ? store.registryOf(level.value) : null))
const snapshots = computed(() => registry.value?.snapshots ?? [])
const canWrite = computed(() => registry.value?.can_write === true)

const dateOf = snapshot => formatFieldDate('inventory_snapshot_date', snapshot.taken_on, locale.value)
const pseudoOf = author => author?.pseudo ?? t('EconomyInventoryRegistry.DeletedCharacter')

const inventoryOf = (raw) => {
  const { totalEcus, items } = parseInventoryText(raw ?? '')
  return { totalEcus, items: resolveItems(items) }
}

async function openLevel(lv) {
  if (!lv) return
  await store.loadRegistry(lv)
}

onMounted(async () => {
  if (store.serverMode) {
    await store.loadScopes()
    level.value = levels.value[0] ?? null
    await openLevel(level.value)
  }
  ready.value = true
})

watch(level, async (lv, previous) => {
  if (!ready.value || lv === previous) return
  selectedId.value = null
  compareId.value = ''
  await openLevel(lv)
})
// Le personnage actif change : le store repart de zéro, on rouvre.
watch(() => store.characterId, async () => {
  if (!store.serverMode) return
  ready.value = false
  selectedId.value = null
  compareId.value = ''
  await store.loadScopes()
  level.value = levels.value[0] ?? null
  await openLevel(level.value)
  ready.value = true
})

// Première inscription (la plus récente) ouverte d'office.
watch(snapshots, list => {
  if (!list.some(s => s.id === selectedId.value)) selectedId.value = list[0]?.id ?? null
}, { immediate: true })
const tabs = ref(null)
watch(selectedId, async () => {
  compareId.value = ''
  await nextTick()
  tabs.value?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
})

const selectedIndex = computed(() => snapshots.value.findIndex(s => s.id === selectedId.value))
const selected = computed(() => snapshots.value[selectedIndex.value] ?? null)
// La liste va du plus récent au plus ancien : « plus ancien » = l'indice suivant.
const olderSnapshot = computed(() => snapshots.value[selectedIndex.value + 1] ?? null)
const newerSnapshot = computed(() => (selectedIndex.value > 0 ? snapshots.value[selectedIndex.value - 1] : null))

const contents = computed(() => (selected.value ? inventoryOf(selected.value.raw) : null))
const contentsRows = computed(() => [...(contents.value?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'fr')))
// Les chiffres clés de l'inscription ouverte : le nombre d'articles et, si le texte du jeu le porte, le trésor.
const placeName = computed(() => (level.value ? store.scopes?.[level.value]?.name ?? '' : ''))
// « Dernière inscription : il y a 2 jours, le 24/05. » — même format et mêmes mots que « Dernier relevé » du Registre des mines. Le jour
// du jeu en cours vient du serveur (`today`, bascule à 04:00). Orange et gras dès deux jours, comme les mines (Greg, 21/11/2026).
const dayMonth = iso => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
const last = computed(() => snapshots.value[0] ?? null)
const stale = computed(() => !!last.value && !!registry.value?.today && daysBetween(last.value.taken_on, registry.value.today) >= 2)
const lastAge = computed(() => {
  if (!last.value || !registry.value?.today) return null
  const n = daysBetween(last.value.taken_on, registry.value.today)
  return n <= 0 ? t('EconomyMines.RegistryPage.Today') : n === 1 ? t('EconomyMines.RegistryPage.Yesterday') : t('EconomyMines.RegistryPage.DaysAgo', { n })
})
const itemCount = computed(() => contents.value?.items.length ?? 0)
const ecusAmount = computed(() => (contents.value?.totalEcus != null ? contents.value.totalEcus.toLocaleString('fr-FR') : null))

// ─── Comparaison de deux inscriptions : l'ancienne est « avant », la récente « après », quel que soit l'ordre choisi ───
const compareCandidates = computed(() => snapshots.value.filter(s => s.id !== selectedId.value))
const other = computed(() => snapshots.value.find(s => String(s.id) === String(compareId.value)) ?? null)
const comparison = computed(() => {
  if (!selected.value || !other.value) return null
  const [older, newer] = selected.value.taken_on < other.value.taken_on ? [selected.value, other.value] : [other.value, selected.value]
  return { older, newer, result: compareInventories(inventoryOf(older.raw), inventoryOf(newer.raw)) }
})

// Flèche ET signe : la couleur n'est qu'un repère (même présentation que La Balance des stocks). Une quantité identique n'affiche rien.
const STATUS_VIEW = {
  [STATUS.UP]: { arrow: '▲', cls: 'text-green-800 dark:text-green-800', label: 'EconomyBalance.Increased' },
  [STATUS.NEW]: { arrow: '▲', cls: 'text-green-800 dark:text-green-800', label: 'EconomyBalance.Increased' },
  [STATUS.DOWN]: { arrow: '▼', cls: 'text-red-800 dark:text-red-800', label: 'EconomyBalance.Decreased' },
}
// ─── PR 3b : les lectures du mandat DU LECTEUR (repères dits par le serveur) ─────────────────────────────────────────────────────────────
const mandate = computed(() => registry.value?.mandate ?? null)
const today = computed(() => registry.value?.today ?? null)
const dateShort = iso => dayMonth(iso) // JJ/MM, comme les lectures du Registre des mines

// Bilans de mi-mandat et de fin de mandat : l'évolution entre deux photos. Le détail s'ouvre à la demande.
const bilans = computed(() => mandateBilans(snapshots.value, mandate.value, today.value))
const openedBilan = ref(null)
const bilanLabel = kind => t(`EconomyInventoryRegistry.Bilan.${kind}`)
const missingLabel = missing => t(`EconomyInventoryRegistry.Missing.${missing.join('_')}`)
const bilanEcus = result => {
  const e = result.ecus
  if (!e) return null
  const view = e.diff > 0 ? STATUS_VIEW[STATUS.UP] : e.diff < 0 ? STATUS_VIEW[STATUS.DOWN] : null
  return { ...(view ?? { arrow: '', cls: '', label: '' }), amount: e.after.toLocaleString('fr-FR'), diff: view ? formatEcusDiff(e.diff) : '' }
}
watch([selectedId, level], () => { openedBilan.value = null })

// ─── Exports BBCode : une inscription, un bilan, la comparaison libre (français fixe ; options du joueur, catégories du niveau) ──────────────
const registryExport = useRegistryExport()
const dateFr = iso => formatFieldDate('inventory_snapshot_date', iso, 'fr')
const placeFr = computed(() => placeLabelFr(level.value, placeName.value))
async function exportInscription() {
  if (!selected.value) return
  const bbcode = await registryExport.inscriptionBBcode(level.value, inventoryOf(selected.value.raw), selected.value.raw)
  await registryExport.copy(withTitle(entryTitle(dateFr(selected.value.taken_on), placeFr.value), bbcode))
}
async function exportBilan(bilan) {
  const bbcode = await registryExport.evolutionBBcode(level.value, bilan.result, inventoryOf(bilan.end.raw).totalEcus)
  await registryExport.copy(withTitle(bilanTitle(bilan.kind, dateFr(bilan.start.taken_on), dateFr(bilan.end.taken_on)), bbcode))
}
async function exportComparison() {
  if (!comparison.value) return
  const { older, newer, result } = comparison.value
  const bbcode = await registryExport.evolutionBBcode(level.value, result, inventoryOf(newer.raw).totalEcus)
  await registryExport.copy(withTitle(comparisonTitle(dateFr(older.taken_on), dateFr(newer.taken_on)), bbcode))
}

const ecusView = computed(() => {
  const e = comparison.value?.result.ecus
  if (!e) return null
  const view = e.diff > 0 ? STATUS_VIEW[STATUS.UP] : e.diff < 0 ? STATUS_VIEW[STATUS.DOWN] : null
  return { ...(view ?? { arrow: '', cls: '', label: '' }), amount: e.after.toLocaleString('fr-FR'), diff: view ? formatEcusDiff(e.diff) : '' }
})
</script>

<template>
  <!-- Un registre qui se feuillette (Greg, 16/12/2026) : les dates en onglets, puis deux colonnes dans les cadres du Bilan des stocks. Couleurs de texte posées
       sur CHAQUE élément (règle globale `.dark p`). -->
  <div class="w-full text-slate-800 dark:text-slate-800" data-testid="inventory-registry">
    <!-- Le coffre s'ouvre pendant que le serveur dit les niveaux ouverts ; sans poste de lecture : le cadenas fermé et le message, pas une panne. -->
    <ChestLoader :loading="!ready" accent="gold" error-testid="registry-chest-error">
    <template #title><h1 class="page-title title-eco">{{ t('Economy.RegistryStocksLink') }}</h1></template>
    <h1 v-if="!levels.length" class="page-title title-eco">{{ t('Economy.RegistryStocksLink') }}</h1>
    <AccessDenied v-if="!levels.length" :message="t('EconomyInventoryRegistry.NoAccess')" testid="registry-no-access" />

    <template v-else>
      <div class="-mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <h1 class="page-title title-eco">{{ t('EconomyInventoryRegistry.PageTitle', { name: placeName }) }}</h1>
      </div>
      <header v-if="levels.length > 1">
        <!-- Niveau : deux boutons si le personnage a un poste pour chacun (ville ET province), sinon le lieu seul. -->
        <div role="group" :aria-label="t('EconomyInventory.LevelNav')" class="flex flex-wrap items-center gap-2" data-testid="registry-levels">
          <button
            v-for="lv in levels"
            :key="lv"
            type="button"
            class="odc-btn odc-btn--soft odc-btn--sm"
            :class="level === lv ? 'odc--gold' : 'odc--slate'"
            :aria-pressed="level === lv"
            :data-testid="`registry-level-${lv}`"
            @click="level = lv"
          >{{ levelLabel(lv) }}</button>
        </div>
      </header>

      <p v-if="registry && !canWrite" role="note" class="mt-3 text-xs italic text-slate-700 dark:text-slate-700" data-testid="registry-readonly">{{ t('EconomyInventory.ReadOnlyScope') }}</p>

      <p v-if="!registry" role="status" class="mt-4 text-slate-700 dark:text-slate-700" data-testid="registry-unavailable">{{ t('EconomyInventoryRegistry.LoadError') }}</p>

      <!-- Rien d'inscrit : un état à part entière, centré, comme à la Table des douanes. -->
      <div v-else-if="!snapshots.length" class="mx-auto mt-6 flex max-w-md flex-col items-center gap-3 rounded-xl border border-yellow-700/40 bg-white px-6 py-6 text-center" data-testid="registry-empty">
        <v-icon name="gi-scroll-unfurled" scale="2" class="text-yellow-700 dark:text-yellow-700" aria-hidden="true" />
        <p class="!my-0 whitespace-pre-line text-base font-bold text-slate-800 dark:text-slate-800">{{ t('EconomyInventoryRegistry.Empty') }}</p>
        <RouterLink :to="{ name: 'economy-inventory' }" class="odc-btn odc-btn--soft odc-btn--sm odc--gold">
          <v-icon name="gi-chest" aria-hidden="true" />{{ t('Economy.InventoryLink') }}
        </RouterLink>
      </div>

      <template v-else>
        <!-- Le registre se feuillette : une date, un onglet, posés sur un trait, de la plus ancienne à la plus récente ; les chevrons aux deux bouts. La liste
             est servie de la plus récente à la plus ancienne : `flex-row-reverse` la retourne, et une longue liste s'ouvre sur la fin. -->
        <nav class="mt-3" :aria-label="t('EconomyInventoryRegistry.ListTitle')" data-testid="registry-list">
          <div class="flex flex-wrap items-baseline gap-x-4">
            <p class="!my-0 text-sm font-semibold text-slate-700 dark:text-slate-700">{{ t('EconomyInventoryRegistry.ListTitle') }} ({{ snapshots.length }})</p>
            <!-- Âge de la dernière inscription, toujours visible (comme l'âge du dernier relevé des mines) : un fait, jamais un jugement. -->
            <p v-if="last" class="!my-0 text-sm italic" :class="stale ? 'font-bold text-orange-800 dark:text-orange-800' : 'text-slate-700 dark:text-slate-700'" data-testid="registry-last">
              {{ t('EconomyInventoryRegistry.LastEntry', { age: lastAge ?? '', date: dayMonth(last.taken_on) }) }}
            </p>
          </div>
          <div class="flex items-center gap-2 border-b-2 border-slate-700">
            <button type="button" class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--slate shrink-0" :disabled="!olderSnapshot"
                    :aria-label="t('EconomyInventoryRegistry.Older')" data-testid="registry-older" @click="selectedId = olderSnapshot.id">
              <v-icon name="fa-chevron-left" scale="0.9" />
            </button>
            <ul ref="tabs" class="flex min-w-0 flex-row-reverse gap-1 self-end overflow-x-auto px-1.5 pt-2">
              <li v-for="snapshot in snapshots" :key="snapshot.id" class="flex shrink-0">
                <button
                  type="button"
                  class="rounded-t-lg border border-b-0 px-3 py-1.5 text-center text-sm tabular-nums"
                  :class="snapshot.id === selectedId ? 'border-slate-700 bg-slate-700 font-bold text-white' : 'border-slate-400 text-slate-800 hover:bg-white'"
                  :aria-current="snapshot.id === selectedId ? 'true' : undefined"
                  :data-testid="`registry-entry-${snapshot.id}`"
                  @click="selectedId = snapshot.id"
                >
                  {{ dateOf(snapshot) }}
                  <span v-if="snapshot.by_me" class="block text-xs font-normal" :class="snapshot.id === selectedId ? 'text-slate-100' : 'text-slate-700'">{{ t('EconomyInventoryRegistry.ByMe') }}</span>
                </button>
              </li>
            </ul>
            <button type="button" class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--slate shrink-0" :disabled="!newerSnapshot"
                    :aria-label="t('EconomyInventoryRegistry.Newer')" data-testid="registry-newer" @click="selectedId = newerSnapshot.id">
              <v-icon name="fa-chevron-right" scale="0.9" />
            </button>
          </div>
        </nav>

        <!-- À gauche l'inscription ouverte et ses réserves ; à droite ce qu'on en tire, les bilans du mandat et la comparaison. Cadres du Bilan des stocks. -->
        <div v-if="selected" class="mt-4 grid grid-cols-1 items-start gap-x-6 gap-y-4 laptop:grid-cols-2">
          <section class="min-w-0 space-y-3" aria-live="polite" data-testid="registry-detail">
            <!-- Le titre, puis les infos sur leur propre ligne ; le bouton reste à droite du titre : rien ne bouge d'une date à l'autre. -->
            <div class="flex items-start justify-between gap-x-4">
              <div class="min-w-0">
                <h3 class="!mb-0 text-lg font-bold text-slate-800 dark:text-slate-800" data-testid="registry-detail-title">{{ t('EconomyInventoryRegistry.EntryOf', { date: dateOf(selected) }) }}</h3>
                <!-- Combien d'articles (toujours là, donc en premier), qui a inscrit, ce que l'inscription remplace. -->
                <div class="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-sm text-slate-700 dark:text-slate-700" data-testid="registry-info">
                  <span class="text-slate-800 dark:text-slate-800" data-testid="registry-summary">
                    <strong class="font-bold tabular-nums" data-testid="registry-count">{{ itemCount }}</strong>{{ ' ' }}{{ t('EconomyInventoryRegistry.ItemsLabel', itemCount) }}<template v-if="ecusAmount !== null">, <strong class="font-bold tabular-nums" data-testid="registry-ecus">{{ ecusAmount }}</strong>{{ ' ' }}{{ t('EconomyInventoryRegistry.EcusLabel') }}</template>
                  </span>
                  <span v-if="selected.by_me" data-testid="registry-by-me">{{ t('EconomyInventoryRegistry.ByMe') }}</span>
                  <span v-if="selected.replaced" class="italic" data-testid="registry-replaced-note">
                    {{ t('EconomyInventoryRegistry.Replaced', { pseudo: pseudoOf(selected.replaced), office: selected.replaced.office_label?.[locale] ?? '' }) }}
                  </span>
                </div>
              </div>
              <button type="button" class="odc-btn odc-btn--soft odc--green odc-btn--sm shrink-0" data-testid="registry-export" @click="exportInscription">
                <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyInventory.ExportButton') }}
              </button>
            </div>

            <!-- Le contenu de l'inscription ouverte : des colonnes compactes (il peut y avoir des centaines d'articles), lues de haut en bas, par nom. -->
            <div class="mt-3" data-testid="registry-contents">
              <p v-if="!contentsRows.length" class="text-sm text-slate-700 dark:text-slate-700">{{ t('EconomyInventory.NoItems') }}</p>
              <ul class="columns-1 gap-x-6 tablet:columns-2 desktop:columns-3">
                <li v-for="item in contentsRows" :key="item.name" class="-mx-1 flex break-inside-avoid items-center gap-2 rounded px-1 text-sm text-slate-800 hover:bg-yellow-50 dark:text-slate-800" data-testid="registry-content-row">
                  <span class="w-14 shrink-0 text-right font-bold tabular-nums text-slate-900 dark:text-slate-900">{{ item.quantity }}</span>
                  <span class="min-w-0 flex-1 truncate">{{ item.name }}</span>
                </li>
              </ul>
            </div>

            <!-- Les réserves gardées avec l'inscription. `null` : elle n'en dit rien (toutes celles d'avant les Réserves) ; liste vide : aucune ce jour-là. -->
            <fieldset v-if="selected.reserves !== undefined" class="min-w-0 rounded-lg border border-slate-400 px-3 pb-3 pt-1.5" data-testid="registry-reserves">
              <legend class="px-1.5"><h3 class="registry-legend">{{ t('EconomyReserves.Registry.Title') }}</h3></legend>
              <p v-if="selected.reserves === null" class="mt-1 text-sm text-slate-700 dark:text-slate-700" data-testid="registry-reserves-unknown">{{ t('EconomyReserves.Registry.Unknown') }}</p>
              <p v-else-if="!selected.reserves.length" class="mt-1 text-sm text-slate-700 dark:text-slate-700" data-testid="registry-reserves-none">{{ t('EconomyReserves.Registry.None') }}</p>
              <ul v-else class="mt-1 space-y-1 text-sm">
                <li v-for="(reserve, index) in selected.reserves" :key="index" class="break-words text-slate-800" data-testid="registry-reserve">
                  <strong class="font-bold">{{ reserve.name }}</strong>
                  <span class="block tabular-nums text-slate-700">{{ reserve.items.map(item => `${item.name} ${item.quantity}`).join(' · ') }}</span>
                </li>
              </ul>
            </fieldset>
          </section>

          <aside class="min-w-0 space-y-3" data-testid="registry-side">
            <!-- Bilans de votre mandat : mi-mandat et fin de mandat, de l'inventaire hérité à la dernière inscription avant la date. Jamais partiel. -->
            <fieldset v-if="bilans.length" class="min-w-0 rounded-lg border border-slate-400 px-3 pb-3 pt-1.5" data-testid="registry-bilans">
              <legend class="px-1.5"><h3 class="registry-legend">{{ t('EconomyInventoryRegistry.BilansTitle') }}</h3></legend>
              <div v-for="bilan in bilans" :key="bilan.kind" class="mt-1 text-sm text-slate-800 dark:text-slate-800" :data-testid="`registry-bilan-${bilan.kind}`">
                <p v-if="bilan.status === 'pending'" class="!my-0 text-slate-800 dark:text-slate-800" data-testid="registry-bilan-pending">
                  {{ t('EconomyInventoryRegistry.BilanPending', { label: bilanLabel(bilan.kind), date: dateShort(bilan.at), n: bilan.inDays }, bilan.inDays) }}
                </p>
                <p v-else-if="bilan.status === 'insufficient'" class="!my-0 text-slate-800 dark:text-slate-800" data-testid="registry-bilan-insufficient">
                  {{ t('EconomyInventoryRegistry.BilanInsufficient', { label: bilanLabel(bilan.kind), missing: missingLabel(bilan.missing) }) }}
                </p>
                <template v-else>
                  <!-- Le bilan à gauche, ses deux boutons à droite : deux lignes au lieu de quatre. -->
                  <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                    <div class="min-w-0 flex-1 basis-64">
                      <p class="!my-0 font-bold text-slate-800 dark:text-slate-800">{{ bilanLabel(bilan.kind) }}{{ t('EconomyInventoryRegistry.BilanRange', { from: dateShort(bilan.start.taken_on), to: dateShort(bilan.end.taken_on) }) }}</p>
                      <div class="flex flex-wrap gap-x-4">
                        <p class="!my-0 text-slate-800 dark:text-slate-800" :data-testid="`registry-bilan-${bilan.kind}-summary`">
                          {{ t('EconomyBalance.Summary', { up: bilan.result.counts.up, down: bilan.result.counts.down, added: bilan.result.counts.new, gone: bilan.result.counts.disappeared }) }}
                        </p>
                        <p v-if="bilanEcus(bilan.result)" class="!my-0 text-slate-800 dark:text-slate-800">
                          {{ t('EconomyBalance.Treasury', { ecus: bilanEcus(bilan.result).amount }) }}
                          <span v-if="bilanEcus(bilan.result).diff" :class="bilanEcus(bilan.result).cls">
                            <span aria-hidden="true">{{ bilanEcus(bilan.result).arrow }}</span>
                            <span class="sr-only">{{ t(bilanEcus(bilan.result).label) }}</span>
                            {{ bilanEcus(bilan.result).diff }}
                          </span>
                        </p>
                      </div>
                      <p v-if="!bilan.result.hasChanges" class="!my-0 font-medium text-slate-800 dark:text-slate-800">{{ t('EconomyBalance.NoChange') }}</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                      <button type="button" class="odc-btn odc-btn--soft odc--slate odc-btn--sm" :aria-expanded="openedBilan === bilan.kind" :data-testid="`registry-bilan-${bilan.kind}-toggle`" @click="openedBilan = openedBilan === bilan.kind ? null : bilan.kind">
                        {{ openedBilan === bilan.kind ? t('EconomyInventoryRegistry.BilanHide') : t('EconomyInventoryRegistry.BilanShow') }}
                      </button>
                      <button type="button" class="odc-btn odc-btn--soft odc--green odc-btn--sm" :data-testid="`registry-bilan-${bilan.kind}-export`" @click="exportBilan(bilan)">
                        <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyInventory.ExportButton') }}
                      </button>
                    </div>
                  </div>
                  <InventoryDiffTable v-if="openedBilan === bilan.kind" :result="bilan.result" :testid="`registry-bilan-${bilan.kind}`" />
                </template>
              </div>
            </fieldset>

            <!-- La comparaison est toujours là : grisée tant qu'il n'y a qu'une inscription (rien à comparer), et elle le dit. -->
            <fieldset class="min-w-0 rounded-lg border border-slate-400 px-3 pb-3 pt-1.5">
              <legend class="px-1.5"><span class="registry-legend">{{ t('EconomyInventoryRegistry.CompareLabel') }}</span></legend>
              <div class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
                <label class="flex min-w-0 flex-wrap items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-800">
                  <span class="sr-only">{{ t('EconomyInventoryRegistry.CompareLabel') }}</span>
                  <select v-model="compareId" :disabled="!compareCandidates.length" class="cursor-pointer rounded-lg border border-slate-400 bg-white px-2 py-1 text-sm text-slate-900 disabled:cursor-not-allowed disabled:opacity-60" data-testid="registry-compare">
                    <option value="">{{ t('EconomyInventoryRegistry.CompareNone') }}</option>
                    <option v-for="snapshot in compareCandidates" :key="snapshot.id" :value="snapshot.id">{{ dateOf(snapshot) }}</option>
                  </select>
                  <span v-if="!compareCandidates.length" class="text-xs font-normal italic text-slate-700 dark:text-slate-700" data-testid="registry-compare-unavailable">{{ t('EconomyInventoryRegistry.CompareUnavailable') }}</span>
                </label>
                <h3 v-if="comparison" class="!mb-0 text-base font-bold text-slate-800 dark:text-slate-800">{{ t('EconomyInventoryRegistry.CompareTitle', { from: dateOf(comparison.older), to: dateOf(comparison.newer) }) }}</h3>
                <button v-if="comparison" type="button" class="odc-btn odc-btn--soft odc--green odc-btn--sm ml-auto" data-testid="registry-compare-export" @click="exportComparison">
                  <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyInventory.ExportButton') }}
                </button>
              </div>
              <div v-if="comparison" class="mt-2" data-testid="registry-compare-result">
                <p class="!my-0 text-sm text-slate-800 dark:text-slate-800" data-testid="registry-compare-summary">
                  {{ t('EconomyBalance.Summary', { up: comparison.result.counts.up, down: comparison.result.counts.down, added: comparison.result.counts.new, gone: comparison.result.counts.disappeared }) }}
                </p>
                <p v-if="ecusView" class="mt-1 text-sm text-slate-800 dark:text-slate-800" data-testid="registry-compare-ecus">
                  {{ t('EconomyBalance.Treasury', { ecus: ecusView.amount }) }}
                  <span v-if="ecusView.diff" :class="ecusView.cls">
                    <span aria-hidden="true">{{ ecusView.arrow }}</span>
                    <span class="sr-only">{{ t(ecusView.label) }}</span>
                    {{ ecusView.diff }}
                  </span>
                </p>
                <p v-if="!comparison.result.hasChanges" class="mt-1 text-sm font-medium text-slate-800 dark:text-slate-800" data-testid="registry-compare-nochange">{{ t('EconomyBalance.NoChange') }}</p>
                <InventoryDiffTable :result="comparison.result" testid="registry-compare" />
              </div>
            </fieldset>
          </aside>
        </div>
      </template>
    </template>
    </ChestLoader>
  </div>
</template>

<style scoped>
  /* Le titre d'un cadre, posé sur sa bordure : même taille que dans le Bilan des stocks. */
  .registry-legend { font-weight: 600; font-size: 0.875rem; line-height: 1.25rem; color: #334155; margin: 0; }
</style>
