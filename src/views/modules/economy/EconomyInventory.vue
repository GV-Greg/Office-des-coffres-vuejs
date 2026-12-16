<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { parseInventoryText, resolveItems } from '@/modules/inventoryParser'
import { suggestCategory, orderCategoryKeys, CATEGORY_KEYS, CATEGORY_LABELS_FR } from '@/modules/inventoryCategories'
import { exportInventoryToBBCode, EXPORT_DEFAULT_COLOR } from '@/modules/inventoryBBcode'
import { formatFieldDate } from '@/modules/playerDates'
import { toGameDateIso, toRealDateIso } from '@/modules/gameCalendar'
import { fetchItemIcons } from '@/use/itemIconsApi'
import ChestLoader from '@/components/loading/ChestLoader.vue'
import SwitchButton from '@/components/buttons/SwitchButton.vue'
import InventoryReservesBlock from '@/components/economy/InventoryReservesBlock.vue'
import useInventoryReserves from '@/use/useInventoryReserves'
import { availableOf } from '@/modules/inventoryReserves'
import { splitInventory } from '@/modules/inventoryColumns'
import useMediaQuery from '@/use/useMediaQuery'
import { apiMessage } from '@/stores/mandateStore'
import { push } from 'notivue'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useInventoryStore } from '@/stores/inventoryStore'

/*
  La Gestion des stocks (les inventaires ; « La Salle des comptes » est l'accueil des modules d'Économie). Les réglages (catégories, assignations, ordre, couleur, options d'export, visibilité) et le dernier
  inventaire collé viennent du store des inventaires : le NAVIGATEUR sans compte, le SERVEUR avec un compte (par personnage, et
  par poste pour la ville et la province — voir stores/inventoryStore.js). Le sélecteur de niveau n'apparaît que si le
  personnage actif a un poste qui donne accès à d'autres inventaires que le sien.
*/
const { t, locale } = useI18n()
const authStore = useAuthStore()
const store = useInventoryStore()

const level = ref('personal')
const levels = computed(() => store.availableLevels)
const canWriteLevel = computed(() => store.canWrite(level.value))

// Réglages du niveau affiché ; options d'export et visibilité sont celles du JOUEUR (niveau personnel), quel que soit le niveau.
const doc = computed(() => store.doc(level.value))
const personalDoc = computed(() => store.doc('personal'))

const loadingText = ref(false)
// Avec un compte : la page attend les niveaux, les réglages et les réserves, puis s'affiche d'un bloc. Changer de niveau garde la page.
const waiting = ref(store.serverMode)
let run = 0
const pastedText = ref(store.serverMode ? '' : store.visitPaste('personal'))

watch(pastedText, val => {
  if (!loadingText.value) store.savePaste(level.value, val)
})

/**
 * Le champ s'ouvre VIDE, avec ou sans compte (Greg, 16/12/2026 : on vient coller un nouvel inventaire), sauf le collage de la visite en cours.
 * Avec un compte : charge les niveaux et les réglages ; qui ne fait que lire (le dirigeant) voit la dernière inscription. Sans compte, rien à attendre.
 */
async function enter(lv) {
  const mine = ++run
  if (!store.serverMode) { loadingText.value = waiting.value = false; return }
  loadingText.value = true
  try {
    await store.loadScopes()
    await store.load('personal')
    if (lv !== 'personal') await store.load(lv)
    const reservesRead = store.loadReserves(lv)
    const text = store.canWrite(lv) ? store.visitPaste(lv) : await store.loadPaste(lv)
    if (mine === run && !pastedText.value) pastedText.value = text
    // À l'ouverture, la page s'affiche d'un bloc, réserves comprises ; un échec se dit dans leur bloc.
    if (waiting.value) await reservesRead
  } finally {
    await nextTick()
    // Une lecture dépassée (autre personnage, autre niveau entre-temps) ne termine pas l'attente de la suivante.
    if (mine === run) loadingText.value = waiting.value = false
  }
}

onMounted(() => enter(level.value))
onBeforeUnmount(() => store.flush())

watch(level, lv => {
  loadingText.value = true
  pastedText.value = ''
  enter(lv)
})
watch(() => store.characterId, () => {
  waiting.value = store.serverMode
  if (level.value !== 'personal') {
    level.value = 'personal'
  } else {
    loadingText.value = true
    pastedText.value = ''
    enter('personal')
  }
})

const LEVEL_ICONS = { personal: 'fa-user', city: 'fa-chess-rook', province: 'fa-flag' }

// Le signal du changement d'inventaire : la page glisse du côté du bouton choisi, un halo entoure ce bouton. Jamais au chargement ; derrière `motion-safe:`.
const slide = ref('')
const changes = ref(0)
watch(level, (lv, before) => {
  const forward = levels.value.indexOf(lv) > levels.value.indexOf(before)
  slide.value = forward ? 'laptop:motion-safe:animate-level-from-right' : 'laptop:motion-safe:animate-level-from-left'
  changes.value++
})

const levelLabel = lv => {
  if (lv === 'city') return t('EconomyInventory.LevelCity', { name: store.scopes?.city?.name ?? '' })
  if (lv === 'province') return t('EconomyInventory.LevelProvince', { name: store.scopes?.province?.name ?? '' })
  return t('EconomyInventory.LevelPersonal')
}

// Options d'export : celles du joueur (niveau personnel).
const exportQtyFormat = computed({
  get: () => personalDoc.value.exportQtyFormat,
  set: v => store.update('personal', { exportQtyFormat: v }),
})
const exportShowEcus = computed({
  get: () => personalDoc.value.exportShowEcus,
  set: v => store.update('personal', { exportShowEcus: v }),
})
// Les icônes ne servent QU'À l'export : le `[img]` du BBCode, jamais une image dans cette page (voir modules/itemIcons.js).
const exportShowIcons = computed({
  get: () => personalDoc.value.exportShowIcons,
  set: v => store.update('personal', { exportShowIcons: v }),
})
const exportWrapper = computed({
  get: () => personalDoc.value.exportWrapper,
  set: v => store.update('personal', { exportWrapper: v }),
})

// Sur la pastille, le libellé court (Greg, 14/11/2026) ; la liste déroulante garde le libellé complet.
const exportQtyLabel = computed(() =>
  exportQtyFormat.value === 'prefix'
    ? t('EconomyInventory.ExportQtyPrefixShort')
    : t('EconomyInventory.ExportQtySuffix')
)
const exportWrapperLabel = computed(() => {
  const map = { rp: 'ExportWrapperRp', quote: 'ExportWrapperQuote' }
  return t(`EconomyInventory.${map[exportWrapper.value] ?? 'ExportWrapperNone'}`)
})

const parsedResult = computed(() => {
  const { totalEcus, items } = parseInventoryText(pastedText.value)
  return { totalEcus, items: resolveItems(items) }
})

const parsedItems = computed(() => parsedResult.value.items)
const totalEcus = computed(() => parsedResult.value.totalEcus)

const customCats = computed(() => doc.value.itemCategories)
const catConfig = computed(() => ({
  custom: doc.value.custom,
  hiddenBuiltIn: doc.value.hiddenBuiltIn,
  order: doc.value.order,
  exportColor: doc.value.exportColor,
}))
const customCatsList = computed(() => catConfig.value.custom ?? [])
const hiddenBuiltIn = computed(() => new Set(catConfig.value.hiddenBuiltIn ?? []))

// L'ordre choisi par le joueur (flèches de Mon bureau, `catConfig.order`) vaut pour l'affichage ET pour le BBCode :
// les deux lisent cette liste.
const allCategoryKeys = computed(() => orderCategoryKeys([
  ...CATEGORY_KEYS.filter(k => !hiddenBuiltIn.value.has(k)),
  ...customCatsList.value.map(c => c.key),
], catConfig.value.order))

const getCategoryLabel = key => {
  const custom = customCatsList.value.find(c => c.key === key)
  if (custom) return locale.value === 'fr' ? custom.fr : (custom.en || custom.fr)
  return t(`EconomyInventory.Categories.${key}`)
}

// Libellé FR fixe pour le BBCode forum (indépendant de la langue de l'UI)
const getCategoryLabelFr = key => {
  const custom = customCatsList.value.find(c => c.key === key)
  if (custom) return custom.fr
  return CATEGORY_LABELS_FR[key] ?? key
}

const getCategory = name => suggestCategory(name, customCats.value) ?? 'divers'

// Un niveau en lecture seule (le dirigeant devant l'inventaire de sa province) ne corrige rien.
const showCategorySelect = () => canWriteLevel.value

// Une correction faite ici est enregistrée tout de suite (avec un compte : sur le serveur) : Mon bureau la retrouve.
const changeCategory = (name, catKey) => {
  store.update(level.value, { itemCategories: { ...customCats.value, [name]: catKey } })
}

const groupedItems = computed(() => {
  const groups = new Map(allCategoryKeys.value.map(k => [k, []]))
  for (const item of parsedItems.value) {
    const cat = getCategory(item.name)
    const bucket = groups.has(cat) ? cat : 'divers'
    groups.get(bucket).push(item)
  }
  for (const items of groups.values()) {
    items.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  }
  return [...groups.entries()].filter(([, items]) => items.length > 0)
})

const hiddenCategoriesSet = computed(() => new Set(personalDoc.value.visibility.hiddenCategories))
const hiddenItemsSet = computed(() => new Set(personalDoc.value.visibility.hiddenItems))
const hasHidden = computed(() => hiddenCategoriesSet.value.size > 0 || hiddenItemsSet.value.size > 0)

const setVisibility = visibility => store.update('personal', { visibility })

function toggleCategoryVisibility(catKey) {
  const hidden = new Set(hiddenCategoriesSet.value)
  if (hidden.has(catKey)) hidden.delete(catKey)
  else hidden.add(catKey)
  setVisibility({ hiddenCategories: [...hidden], hiddenItems: [...hiddenItemsSet.value] })
}

function toggleItemVisibility(name) {
  const hidden = new Set(hiddenItemsSet.value)
  if (hidden.has(name)) hidden.delete(name)
  else hidden.add(name)
  setVisibility({ hiddenCategories: [...hiddenCategoriesSet.value], hiddenItems: [...hidden] })
}

function hideAll() {
  setVisibility({ hiddenCategories: groupedItems.value.map(([key]) => key), hiddenItems: [] })
}

function showAll() {
  setVisibility({ hiddenCategories: [], hiddenItems: [] })
}


async function doExport() {
  const visibleItems = parsedItems.value.filter(item => {
    if (hiddenItemsSet.value.has(item.name)) return false
    return !hiddenCategoriesSet.value.has(getCategory(item.name))
  })
  const exportColor = (authStore.isLoggedIn ? catConfig.value.exportColor : undefined) ?? EXPORT_DEFAULT_COLOR
  // Les ID d'icônes se demandent à l'Office au moment d'exporter, pour les seuls items exportés. Une panne ne bloque pas l'export :
  // il part sans icônes, et le dit.
  let icons = {}
  // Connecté seulement : sans compte, aucun nom d'objet ne quitte le navigateur (l'interrupteur n'est pas affiché non plus).
  if (store.serverMode && exportShowIcons.value) {
    try {
      icons = await fetchItemIcons(visibleItems.map(item => item.name))
    } catch {
      push.warning(t('EconomyInventory.Icons.Unavailable'))
    }
  }
  // Un objet que le joueur a masqué ne sort pas non plus par les réserves.
  const isHidden = name => hiddenItemsSet.value.has(name) || hiddenCategoriesSet.value.has(getCategory(name))
  const exportedReserves = withReserves.value
    ? reservesView.active.value.map(r => ({ name: r.name, items: r.items.filter(item => !isHidden(item.name)) })).filter(r => r.items.length)
    : []
  const bbcode = exportInventoryToBBCode(
    visibleItems,
    name => suggestCategory(name, customCats.value),
    {
      categoryKeys: allCategoryKeys.value,
      getCategoryLabel: getCategoryLabelFr,
      options: {
        qtyFormat: exportQtyFormat.value,
        showEcus: exportShowEcus.value,
        wrapper: exportWrapper.value,
        color: exportColor,
        totalEcus: totalEcus.value,
        icons,
        reserves: exportedReserves,
      },
      sources: parsedItems.value.length ? [pastedText.value] : [],
    },
  )
  try {
    await navigator.clipboard.writeText(bbcode)
    push.success(t('EconomyInventory.CopiedToast'))
  } catch {
    // clipboard non disponible (contexte non sécurisé, iframe…)
  }
}

// « Effacer » vide le CHAMP de collage (et l'état d'affichage des lignes), rien d'autre : ni l'inventaire enregistré, ni les
// catégories et assignations, qui sont des réglages (Greg, 11/11/2026).
function clear() {
  pastedText.value = ''
  setVisibility({ hiddenCategories: [], hiddenItems: [] })
}

// ─── Registre des stocks : la ville (maire) et la province (commissaire au commerce) ─────────────────────────────
// Le même collage sert le Bilan (ici) et le Registre (l'historique de la ville ou de la province).
// Jamais au niveau personnel (pas de registre personnel). L'inscription est un geste volontaire, jamais automatique ; un autre texte le même jour
// REMPLACE l'ancien (qui reste conservé) après confirmation : le serveur répond 409 en nommant l'auteur de l'inscription à remplacer.
const hasRegistry = computed(() => level.value !== 'personal')
const registry = computed(() => store.registryOf(level.value))
const recording = ref(false)
const pendingReplace = ref(null) // 409 : { message, existing }
const lockedMessage = ref(null) // 409 « avant la prise de fonction » : un message, aucun « Remplacer »

// La date de l'inscription (brief 10) : par défaut le jour du jeu en cours (dit par le serveur), choisissable de 14 jours du jeu avant l'entrée en
// fonction jusqu'à aujourd'hui. Le champ montre l'année du JEU (1474), comme les prix des mines ; l'API garde la date réelle.
const registryToday = computed(() => registry.value?.today ?? null)
const chosenDate = ref('') // date réelle AAAA-MM-JJ choisie ; vide = le jour en cours
const effectiveDate = computed(() => chosenDate.value || registryToday.value || '')
const gameDate = computed({
  get: () => (effectiveDate.value ? toGameDateIso(effectiveDate.value) : ''),
  set: (value) => { chosenDate.value = value ? toRealDateIso(value) : '' },
})
const minGameDate = computed(() => (registry.value?.backdate_min ? toGameDateIso(registry.value.backdate_min) : undefined))
const maxGameDate = computed(() => (registryToday.value ? toGameDateIso(registryToday.value) : undefined))
const pickedDate = computed(() => (chosenDate.value && chosenDate.value !== registryToday.value ? chosenDate.value : null))
const targetDate = computed(() => (effectiveDate.value ? formatFieldDate('inventory_snapshot_date', effectiveDate.value, locale.value) : ''))

watch(level, lv => {
  pendingReplace.value = null
  lockedMessage.value = null
  chosenDate.value = ''
  if (lv !== 'personal') store.loadRegistry(lv)
}, { immediate: true })
watch(pastedText, () => { pendingReplace.value = null; lockedMessage.value = null })
watch(chosenDate, () => { pendingReplace.value = null; lockedMessage.value = null })

// ─── Réserves : celles du niveau, ou celles de la date passée choisie ci-dessus (voir use/useInventoryReserves.js) ─────────────────────
const reservesView = useInventoryReserves({ level, items: parsedItems, pickedDate, canWrite: canWriteLevel })
// Le bloc n'apparaît qu'avec un inventaire collé (Greg, 16/12/2026) : une réserve se compare au stock affiché. Le dirigeant, qui ne fait que lire, le voit toujours.
const showReserves = computed(() => reservesView.enabled.value && (parsedItems.value.length > 0 || !canWriteLevel.value))
const reservedOf = name => reservesView.totals.value.get(name) ?? 0

// Les deux colonnes de la page et leur part de la liste. Les hauteurs sont celles des encarts au-dessus, estimées (voir modules/inventoryColumns.js).
const wide = useMediaQuery('(min-width: 1024px)')
const columns = computed(() => {
  const groups = groupedItems.value
  const reservesHeight = showReserves.value ? 46 + Math.max(32, reservesView.active.value.length * 59) : 0
  const parts = wide.value
    ? splitInventory(groups, {
        left: 230,
        right: reservesHeight + (hasRegistry.value ? 130 : 0) + 112,
        isReserved: item => reservedOf(item.name) > 0,
      })
    : { left: [], right: groups.map(([key, items]) => ({ key, items, count: items.length, continued: false })) }
  return [{ side: 'left', parts: parts.left }, { side: 'right', parts: parts.right }]
})
// L'option d'export est éteinte à chaque ouverture et jamais mémorisée : une réserve de guerre ne part pas sur un forum par un réglage oublié.
const exportReserves = ref(false)
const canExportReserves = computed(() => reservesView.active.value.length > 0)
const withReserves = computed(() => exportReserves.value && canExportReserves.value)
watch([level, () => store.characterId], () => { exportReserves.value = false })
// Un clic sur « Inscrire au registre » vient d'être refusé : le message reste tant que les réserves dépassent l'inventaire affiché.
const recordRefused = ref(false)
watch([level, chosenDate], () => { recordRefused.value = false })

async function recordRegistry(confirmReplace = false) {
  if (recording.value) return
  recording.value = true
  recordRefused.value = false
  const lv = level.value
  const raw = pastedText.value
  const date = pickedDate.value
  try {
    const check = await reservesView.beforeRecord()
    // Le niveau, la date ou le collage a changé pendant la relecture des réserves : ce n'est plus ce que le joueur a demandé d'inscrire.
    if (level.value !== lv || pastedText.value !== raw || pickedDate.value !== date) return
    if (!check.ok) {
      recordRefused.value = check.refused === true
      return
    }
    const result = await store.recordRegistry(lv, raw, confirmReplace, date, check.reserves ?? null)
    if (date) reservesView.forgetDraft(lv, date)
    pendingReplace.value = null
    lockedMessage.value = null
    chosenDate.value = ''
    const day = formatFieldDate('inventory_snapshot_date', result.snapshot.taken_on, locale.value)
    if (result.unchanged) {
      // Rien n'a été écrit : ni une réussite ni un problème, une information — toast bleu (l'orange est réservé à ce qui est dégradé).
      push.info(t('EconomyInventory.RegistryUnchanged', { date: day }))
    } else {
      const done = t('EconomyInventory.RegistryRecorded', { date: day, place: levelLabel(lv) })
      push.success(result.replaced
        ? `${done} ${t('EconomyInventory.RegistryReplaced', { pseudo: result.replaced.pseudo ?? t('EconomyInventory.RegistryDeletedCharacter') })}`
        : done)
    }
  } catch (error) {
    if (error?.response?.status === 409 && error.response.data?.code === 'registry_before_mandate_locked') {
      lockedMessage.value = apiMessage(error, locale.value, '')
    } else if (error?.response?.status === 409 && error.response.data?.existing) {
      pendingReplace.value = { message: apiMessage(error, locale.value, ''), existing: error.response.data.existing }
    } else {
      push.error(apiMessage(error, locale.value, t('EconomyInventory.SaveError')))
    }
  } finally {
    recording.value = false
  }
}
</script>

<template>
  <div>
    <div class="-mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mb-2">
      <h1 class="page-title title-eco">{{ t('EconomyInventory.PageTitle') }}</h1>
    </div>

    <ChestLoader :loading="waiting" accent="gold" @retry="enter(level)">
    <!-- Niveau d'inventaire : seulement si le personnage actif a un poste qui en ouvre d'autres que le sien. -->
    <div v-if="levels.length > 1" role="group" :aria-label="t('EconomyInventory.LevelNav')" class="flex flex-wrap gap-2 mb-2" data-testid="inventory-levels">
      <span v-for="lv in levels" :key="lv" class="relative inline-flex">
        <span v-if="changes > 0 && level === lv" :key="changes" class="pointer-events-none absolute inset-0 rounded-full motion-safe:animate-level-halo" aria-hidden="true"></span>
        <button
          type="button"
          class="odc-btn odc-btn--soft odc-btn--sm"
          :class="level === lv ? 'odc--gold' : 'odc--slate'"
          :aria-pressed="level === lv"
          :data-testid="`inventory-level-${lv}`"
          @click="level = lv"
        >
          <v-icon :name="level === lv ? 'fa-check' : LEVEL_ICONS[lv]" aria-hidden="true" />{{ levelLabel(lv) }}
        </button>
      </span>
    </div>
    <p v-if="!canWriteLevel" role="note" class="text-xs italic text-slate-700 dark:text-slate-700 mb-2" data-testid="inventory-readonly">
      {{ t('EconomyInventory.ReadOnlyScope') }}
    </p>
    <!-- Deux colonnes indépendantes. À gauche : l'inventaire, puis la liste. À droite : les réserves, le registre, les consignes au scribe, puis la suite de la
         liste si elle est longue (voir modules/inventoryColumns.js). Sous 1024 px, une seule colonne : toute la liste vient en dernier. -->
    <div class="mb-4 grid grid-cols-1 items-start gap-x-6 gap-y-3 laptop:grid-cols-2" :class="slide" @animationend.self="slide = ''">
      <div v-for="column in columns" :key="column.side" class="min-w-0 space-y-3">
        <!-- La saisie -->
        <div v-if="column.side === 'left'">
          <div class="mb-1 flex items-baseline justify-between gap-2">
            <label class="block text-sm font-semibold text-slate-700" for="inventory-paste">
              {{ t('EconomyInventory.PasteLabel') }}
            </label>
            <!-- Le décompte vit ici, avec le champ qu'il décrit. Couleur fixe : la carte est claire dans les deux thèmes. -->
            <span v-if="parsedItems.length > 0" class="text-xs text-slate-700 dark:text-slate-700 tabular-nums" data-testid="inventory-summary">
              <template v-if="totalEcus !== null">{{ t('EconomyInventory.Summary', { count: parsedItems.length, ecus: totalEcus.toLocaleString('fr-FR') }) }}</template>
              <template v-else>{{ t('EconomyInventory.SummaryNoEcus', { count: parsedItems.length }) }}</template>
            </span>
          </div>
          <textarea
            id="inventory-paste"
            v-model="pastedText"
            :placeholder="t('EconomyInventory.PastePlaceholder')"
            class="textarea-autoresize w-full h-36 p-2 rounded-xl border border-yellow-700 bg-white text-sm font-mono resize-y"
            data-testid="inventory-paste"
          />
          <!-- Texte collé mais aucun item reconnu -->
          <p
            v-if="parsedItems.length === 0 && pastedText.trim()"
            class="mt-2 text-sm text-slate-700 dark:text-slate-700"
            data-testid="no-items-msg"
          >
            {{ t('EconomyInventory.NoItems') }}
          </p>
          <!-- Actions sur le champ : sous le champ de collage (Effacer, masquer, afficher, gérer les catégories) -->
          <div class="mt-2 flex items-center gap-2 flex-wrap">
            <template v-if="parsedItems.length > 0">
              <button
                type="button"
                class="odc-btn odc-btn--soft odc--red odc-btn--sm"
                data-testid="clear-btn"
                @click="clear"
              >
                <v-icon name="fa-trash-alt" aria-hidden="true" />{{ t('EconomyInventory.ClearButton') }}
              </button>
              <button
                type="button"
                class="odc-btn odc-btn--soft odc--slate odc-btn--sm"
                data-testid="hide-all-btn"
                @click="hideAll"
              >
                <v-icon name="fa-eye-slash" aria-hidden="true" />{{ t('EconomyInventory.HideAll') }}
              </button>
              <button
                type="button"
                class="odc-btn odc-btn--soft odc--yellow odc-btn--sm"
                data-testid="show-all-btn"
                :disabled="!hasHidden"
                @click="showAll"
              >
                <v-icon name="fa-eye" aria-hidden="true" />{{ t('EconomyInventory.ShowAll') }}
              </button>
            </template>
            <RouterLink
              :to="{ name: 'province', params: { section: 'categories' } }"
              class="odc-btn odc-btn--soft odc--violet odc-btn--sm"
            >
              <v-icon name="fa-tag" aria-hidden="true" />{{ t('EconomyInventory.SettingsInDesk') }}
            </RouterLink>
          </div>
        </div>

        <template v-if="column.side === 'right'">
          <InventoryReservesBlock v-if="showReserves" :view="reservesView" :items="parsedItems" :date="targetDate" />

          <!-- Registre des stocks (ville : le maire ; province : le commissaire au commerce). Même encart que « Consignes au scribe » : le lieu est dit
               AVANT l'envoi, l'inscription est un geste volontaire, rouvrir une inscription passée ne touche jamais au registre. -->
          <fieldset v-if="hasRegistry" class="min-w-0 rounded-lg border border-slate-400 px-3 pb-3 pt-1.5" data-testid="registry-block">
            <legend class="select-none px-1.5 text-sm font-semibold text-slate-700">{{ t('EconomyInventory.RegistryBlockTitle') }}</legend>
            <!-- La date à GAUCHE de la phrase qui dit où l'inventaire sera inscrit : le jour en cours par défaut ; plus tôt (l'inventaire hérité du
                 prédécesseur), jamais dans le futur. Même hauteur et même arrondi que les boutons, liseré or (la couleur d'Économie). -->
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="registry-target-row">
              <template v-if="canWriteLevel && registryToday">
                <label for="registry-date" class="sr-only">{{ t('EconomyInventory.RegistryDate') }}</label>
                <input
                  id="registry-date"
                  v-model="gameDate"
                  type="date"
                  :min="minGameDate"
                  :max="maxGameDate"
                  :title="t('EconomyInventory.RegistryDate')"
                  class="h-9 cursor-pointer rounded-full border-2 border-yellow-700 bg-white px-3 text-sm font-bold tabular-nums text-slate-900 shadow-sm"
                  data-testid="registry-date"
                />
                <button
                  v-if="pickedDate"
                  type="button"
                  class="text-sm font-semibold text-yellow-800 underline dark:text-yellow-800"
                  data-testid="registry-date-today"
                  @click="chosenDate = ''"
                >{{ t('EconomyInventory.RegistryDateToday') }}</button>
              </template>
              <p class="min-w-0 flex-1 text-sm text-slate-800 dark:text-slate-800" data-testid="registry-target">{{ targetDate ? t('EconomyInventory.RegistryTargetOn', { place: levelLabel(level), date: targetDate }) : t('EconomyInventory.RegistryTarget', { place: levelLabel(level) }) }}</p>
            </div>
            <!-- La date : le jour en cours par défaut ; plus tôt (l'inventaire hérité du prédécesseur), jamais dans le futur. -->
            <div class="mt-1.5 flex flex-wrap items-center gap-2">
              <button
                v-if="canWriteLevel && !pendingReplace"
                type="button"
                class="odc-btn odc-btn--soft odc--green"
                :disabled="recording || parsedItems.length === 0"
                :aria-busy="recording"
                data-testid="registry-record"
                @click="recordRegistry(false)"
              >
                <v-icon name="gi-quill" aria-hidden="true" />{{ recording ? t('EconomyInventory.RegistryRecording') : t('EconomyInventory.RegistryRecord') }}
              </button>

              <RouterLink :to="{ name: 'economy-inventory-registry' }" class="odc-btn odc-btn--soft odc--slate odc-btn--sm" data-testid="registry-open">
                <v-icon name="gi-scroll-unfurled" aria-hidden="true" />{{ t('EconomyInventory.RegistryOpen') }}
              </RouterLink>
            </div>

            <!-- Les réserves dépassent l'inventaire affiché : rien n'est parti, jour même ou date passée. -->
            <p v-if="recordRefused && reservesView.recordRefusal.value" role="alert" class="mt-2 rounded-lg border border-red-700 bg-red-50 p-2 text-sm font-semibold text-slate-900 dark:text-slate-900" data-testid="registry-refused">{{ reservesView.recordRefusal.value }}</p>

            <!-- 409 « avant la prise de fonction » : l'inscription en place est celle d'un prédécesseur, elle ne se remplace pas. Message seul, pas de « Remplacer ». -->
            <div v-if="lockedMessage" role="alert" class="mt-2 rounded-lg border border-yellow-600 bg-yellow-50 p-2 text-sm text-slate-800" data-testid="registry-locked">
              <p class="font-semibold text-slate-900 dark:text-slate-900">{{ lockedMessage }}</p>
              <div class="mt-2">
                <button type="button" class="odc-btn odc-btn--soft odc--slate odc-btn--sm" data-testid="registry-locked-close" @click="lockedMessage = null">{{ t('EconomyInventory.RegistryClose') }}</button>
              </div>
            </div>

            <!-- 409 : un autre inventaire est déjà inscrit ce jour-là. Rien ne s'efface : l'ancien reste, l'écran nomme son rédacteur. -->
            <div v-if="pendingReplace" role="alert" class="mt-2 rounded-lg border border-yellow-600 bg-yellow-50 p-2 text-sm text-slate-800" data-testid="registry-confirm">
              <p class="font-semibold text-slate-900 dark:text-slate-900">{{ pendingReplace.message }}</p>
              <p class="mt-1 text-xs text-slate-800 dark:text-slate-800" data-testid="registry-confirm-author">
                {{ t('EconomyInventory.RegistryRecordedBy', {
                  pseudo: pendingReplace.existing.pseudo ?? t('EconomyInventory.RegistryDeletedCharacter'),
                  office: pendingReplace.existing.office_label?.[locale] ?? '',
                }) }}
              </p>
              <div class="mt-2 flex flex-wrap gap-2">
                <button type="button" class="odc-btn odc-btn--soft odc--green odc-btn--sm" :disabled="recording" data-testid="registry-confirm-yes" @click="recordRegistry(true)">
                  {{ t('EconomyInventory.RegistryConfirm') }}
                </button>
                <button type="button" class="odc-btn odc-btn--soft odc--red odc-btn--sm" data-testid="registry-confirm-no" @click="pendingReplace = null">
                  {{ t('EconomyInventory.RegistryCancel') }}
                </button>
              </div>
            </div>
          </fieldset>

          <!-- Toggles d'export : visibles uniquement quand des items sont parsés -->
          <fieldset
            v-if="parsedItems.length > 0"
            class="min-w-0 rounded-lg border border-slate-400 px-3 pb-3 pt-1.5"
          >
            <legend class="select-none px-1.5 text-sm font-semibold text-slate-700">
              {{ t('EconomyInventory.ExportOptionsTitle') }}
            </legend>
            <!-- Les réglages à gauche et « Confier au scribe » au bord droit, sur une ligne ; les interrupteurs dessous (Greg, 16/12/2026). -->
            <div class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <!-- Format de quantité (overlay select) -->
              <div class="relative inline-flex">
                <span class="odc-btn odc-btn--soft odc--slate odc-btn--sm pointer-events-none select-none gap-1">
                  <span>{{ exportQtyLabel }}</span>
                  <v-icon name="fa-chevron-down" scale="0.7" aria-hidden="true" />
                </span>
                <select
                  v-model="exportQtyFormat"
                  class="absolute inset-0 opacity-0 cursor-pointer w-full"
                  :aria-label="t('EconomyInventory.ExportQtyFormat')"
                  data-testid="export-qty-format"
                >
                  <option value="suffix">{{ t('EconomyInventory.ExportQtySuffix') }}</option>
                  <option value="prefix">{{ t('EconomyInventory.ExportQtyPrefix') }}</option>
                </select>
              </div>

              <!-- Afficher le trésor (toggle) -->
              <button
                type="button"
                class="odc-btn odc-btn--soft odc-btn--sm gap-1"
                :class="exportShowEcus ? 'odc--gold' : 'odc--slate'"
                :aria-pressed="exportShowEcus"
                @click="exportShowEcus = !exportShowEcus"
              >
                <v-icon v-if="exportShowEcus" name="fa-check" scale="0.7" aria-hidden="true" />
                <span>{{ t('EconomyInventory.ExportShowEcus') }}</span>
              </button>
              <input
                v-model="exportShowEcus"
                type="checkbox"
                class="sr-only"
                data-testid="export-show-ecus"
              />

              <!-- Wrapper (overlay select) -->
              <div class="relative inline-flex">
                <span class="odc-btn odc-btn--soft odc--slate odc-btn--sm pointer-events-none select-none gap-1">
                  <span>{{ exportWrapperLabel }}</span>
                  <v-icon name="fa-chevron-down" scale="0.7" aria-hidden="true" />
                </span>
                <select
                  v-model="exportWrapper"
                  class="absolute inset-0 opacity-0 cursor-pointer w-full"
                  :aria-label="t('EconomyInventory.ExportWrapper')"
                  data-testid="export-wrapper"
                >
                  <option value="none">{{ t('EconomyInventory.ExportWrapperNone') }}</option>
                  <option value="rp">{{ t('EconomyInventory.ExportWrapperRp') }}</option>
                  <option value="quote">{{ t('EconomyInventory.ExportWrapperQuote') }}</option>
                </select>
              </div>

              <button
                type="button"
                class="odc-btn odc-btn--soft odc-btn--sm odc--green ml-auto"
                data-testid="export-btn"
                @click="doExport"
              >
                <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyInventory.ExportButton') }}
              </button>
            </div>
            <div v-if="store.serverMode || canExportReserves" class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <!-- Joueurs connectés seulement. Un interrupteur et UN seul libellé, qui dit l'état : « Sans illustration » éteint, « Avec illustration » allumé. Seulement pour
                   le BBCode exporté (aucune image dans l'interface). Carte claire dans les deux thèmes : textes et rail foncés, sans variante `dark:`. -->
              <div
                v-if="store.serverMode"
                class="inline-flex items-center gap-2 px-1 text-sm select-none"
                :title="exportShowIcons ? t('EconomyInventory.Icons.TooltipOn') : t('EconomyInventory.Icons.TooltipOff')"
                data-testid="export-icons-toggle"
              >
                <SwitchButton
                  id="export-show-icons"
                  v-model:checked="exportShowIcons"
                  on-class="bg-green-700"
                  off-class="bg-slate-600"
                  data-testid="export-show-icons"
                />
                <label for="export-show-icons" class="cursor-pointer font-medium text-slate-800">{{
                  exportShowIcons ? t('EconomyInventory.Icons.With') : t('EconomyInventory.Icons.Without')
                }}</label>
              </div>

              <!-- Seulement s'il y a des réserves à montrer. Même interrupteur à un seul libellé, qui dit l'état ; éteint à chaque ouverture. -->
              <div v-if="canExportReserves" class="inline-flex items-center gap-2 px-1 text-sm select-none" data-testid="export-reserves-toggle">
                <SwitchButton
                  id="export-reserves"
                  v-model:checked="exportReserves"
                  on-class="bg-green-700"
                  off-class="bg-slate-600"
                  data-testid="export-reserves"
                />
                <label for="export-reserves" class="cursor-pointer font-medium text-slate-800">{{
                  exportReserves ? t('EconomyReserves.ExportWith') : t('EconomyReserves.ExportWithout')
                }}</label>
              </div>
            </div>
          </fieldset>
        </template>

        <!-- Articles groupés par catégorie. Une catégorie partagée entre les deux colonnes répète son titre, sans son compte ni son bouton. -->
        <div v-if="column.parts.length" class="space-y-4">
          <div
            v-for="{ key: catKey, items: groupItems, count, continued } in column.parts"
            :key="catKey"
          >
            <h3 class="flex items-center justify-between text-xs font-bold uppercase tracking-wide mb-1 border-b border-yellow-600 pb-0.5"
              :class="hiddenCategoriesSet.has(catKey) ? 'text-slate-600 dark:text-slate-600' : 'text-yellow-600 dark:text-yellow-600'"
            >
              <span>{{ getCategoryLabel(catKey) }}</span>
              <span v-if="!continued" class="flex items-center gap-2 font-normal normal-case tracking-normal">
                <span class="text-slate-700">{{ count }}</span>
                <button
                  type="button"
                  data-testid="category-visibility"
                  class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--gold shrink-0"
                  :aria-label="hiddenCategoriesSet.has(catKey) ? t('EconomyInventory.ShowCategory') : t('EconomyInventory.HideCategory')"
                  @click="toggleCategoryVisibility(catKey)"
                >
                  <v-icon :name="hiddenCategoriesSet.has(catKey) ? 'fa-eye' : 'fa-eye-slash'" aria-hidden="true" />
                </button>
              </span>
            </h3>
            <ul class="space-y-0.5">
              <li
                v-for="item in groupItems"
                :key="item.name"
                class="flex flex-wrap content-start items-center gap-2 text-sm rounded px-1 -mx-1 hover:bg-yellow-50 transition-colors"
                :class="{'opacity-40': hiddenCategoriesSet.has(catKey) || hiddenItemsSet.has(item.name)}"
              >
                <span
                  class="tabular-nums text-right w-14 shrink-0 text-slate-900 font-bold"
                  :class="{'line-through': hiddenCategoriesSet.has(catKey) || hiddenItemsSet.has(item.name)}"
                >
                  {{ item.quantity }}
                </span>
                <span class="flex-1 min-w-0 flex items-center gap-1 overflow-hidden">
                  <span
                    class="truncate"
                    :class="{'line-through': hiddenCategoriesSet.has(catKey) || hiddenItemsSet.has(item.name)}"
                  >{{ item.name }}</span>
                  <span
                    v-if="item.truncated"
                    class="shrink-0 text-yellow-800"
                    :title="t('EconomyInventory.TruncatedHint')"
                    aria-hidden="true"
                  >✂</span>
                </span>
                <select
                  v-if="showCategorySelect(item.name)"
                  :value="getCategory(item.name)"
                  :aria-label="t('EconomyInventory.CategoryAriaLabel', { name: item.name })"
                  class="h-7 w-32 shrink-0 cursor-pointer rounded border border-slate-300 bg-transparent px-1 text-xs text-slate-700 [color-scheme:light] hover:border-slate-500"
                  @change="e => changeCategory(item.name, e.target.value)"
                >
                  <option v-for="cat in allCategoryKeys" :key="cat" :value="cat">
                    {{ getCategoryLabel(cat) }}
                  </option>
                </select>
                <button
                  type="button"
                  class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--slate shrink-0"
                  :aria-label="hiddenItemsSet.has(item.name) ? t('EconomyInventory.ShowItem') : t('EconomyInventory.HideItem')"
                  @click="toggleItemVisibility(item.name)"
                >
                  <v-icon :name="hiddenItemsSet.has(item.name) ? 'fa-eye' : 'fa-eye-slash'" aria-hidden="true" />
                </button>
                <!-- Sous l'objet, sur toute la largeur de sa case. Un objet sans réserve garde sa ligne d'avant. -->
                <span
                  v-if="reservedOf(item.name)"
                  class="-mt-3 basis-full pl-16 text-sm tabular-nums"
                  :class="reservedOf(item.name) > item.quantity ? 'font-bold text-red-800' : 'font-medium text-slate-700'"
                  data-testid="item-reserved"
                >{{ t('EconomyReserves.ItemLine', { reserved: reservedOf(item.name), available: availableOf(item.quantity, reservedOf(item.name)) }) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
    </ChestLoader>

  </div>
</template>
