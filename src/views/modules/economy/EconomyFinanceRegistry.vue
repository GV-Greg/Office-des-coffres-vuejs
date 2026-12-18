<script setup>
  import { ref, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { push } from 'notivue'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage } from '@/stores/mandateStore'
  import { formatFieldDate } from '@/modules/playerDates'
  import { SECTIONS, dayResult } from '@/modules/financeParser'
  import { compareWithPrevious, formatCents, formatGameDay } from '@/modules/financeCompare'
  import { financeToBBcode, financePeriodToBBcode } from '@/modules/financeBBcode'
  import { summarizeBirths, birthValue, ecusChoice } from '@/modules/livestock'
  import {
    shiftDay, daysBetween, viewOf, daysWithoutInscription, latestDay, reportOf, mandateBilans, treasurySeries, neighbourDay, animalSales,
  } from '@/modules/financeRegistryReading'
  import useFinance from '@/use/useFinance'
  import ChestLoader from '@/components/loading/ChestLoader.vue'
  import AccessDenied from '@/components/loading/AccessDenied.vue'
  import FinanceAccountsCard from '@/components/finance/FinanceAccountsCard.vue'
  import TreasuryCurve from '@/components/finance/TreasuryCurve.vue'
  import TreasuryModal from '@/components/finance/TreasuryModal.vue'

  /*
    Le Registre financier — lecture (lot 2, échange module-finances `44` à `46`). Pour le bailli (qui inscrit depuis le Bilan financier)
    et le dirigeant ; un ancien titulaire relit son mandat, en lecture seule. Structure et graphisme du Registre des mines (Greg, `44`) :
    titre et filet, âge de la dernière inscription, sélecteur de mandat, grille 3/5 – 2/5, sections sans carte séparées par un filet.
    Écarts dits dans `45` : navigation jour par jour, pas de prédécesseur ni d'auteur (le registre ne nomme jamais qui a inscrit), la
    courbe de la trésorerie à la place de l'historique des niveaux.
    Le serveur sert les faits (`days` en résumé, `reports` en détail à partir de `detail_from`) ; un jour plus ancien se lit à la
    demande. Les lectures (jours sans inscription, bilans, courbe) : modules/financeRegistryReading.js. Rien n'est gardé dans le navigateur.
  */
  const { t, locale } = useI18n()
  const authStore = useAuthStore()
  const character = computed(() => authStore.activeCharacter)
  const characterId = computed(() => character.value?.id ?? null)
  const { rights, ready: rightsReady, registry: fetchRegistry, pastMandate, registryDay } = useFinance(characterId)

  const registry = ref(null)
  const selected = ref(null)
  const error = ref(null)
  const denied = ref(null)
  const loading = ref(false)
  const shown = ref(null) // le jour montré

  async function load() {
    registry.value = null
    error.value = null
    denied.value = null
    shown.value = null
    if (!character.value) return
    loading.value = true
    try {
      registry.value = selected.value === null || selected.value === 'current' ? await fetchRegistry() : await pastMandate(selected.value)
      shown.value = latestDay(registry.value)
    } catch (e) {
      const message = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
      if (e?.response?.status === 403) denied.value = message
      else error.value = message
    } finally {
      loading.value = false
    }
  }

  // ── Les mandats que l'on peut lire : le mandat en cours, puis les mandats passés (la règle vient du serveur) ──
  const pastMandates = computed(() => rights.value?.past_mandates ?? [])
  const mandateDate = (field, iso) => formatFieldDate(field, iso, locale.value)
  const mandateOptions = computed(() => [
    ...(rights.value?.read ? [{ key: 'current', label: t('EconomyFinanceRegistry.OptionCurrent', { province: rights.value.read.name }) }] : []),
    ...pastMandates.value.map(m => ({
      key: m.id,
      label: t('EconomyFinanceRegistry.OptionPast', {
        office: m.office_label?.[locale.value] ?? m.office_key, province: m.province?.name ?? '',
        from: mandateDate('finance_mandate_from', m.in_office_from), to: mandateDate('finance_mandate_until', m.holds_until),
      }),
    })),
  ])
  const readOnly = computed(() => !!registry.value?.read_only)

  watch([characterId, rightsReady], ([id, ready]) => {
    if (!id) { load(); return }
    if (!ready) return
    selected.value = rights.value?.read ? 'current' : (pastMandates.value[0]?.id ?? 'current')
    load()
  }, { immediate: true })

  // ── Dates et montants ──
  const dayMonth = iso => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
  const money = cents => formatCents(cents, locale.value)
  const num = value => value.toLocaleString(locale.value, { maximumFractionDigits: 2 })
  const ecus = amount => t('EconomyBirths.History.Ecus', { amount: num(amount) }, ecusChoice(amount, locale.value))
  const sectionName = name => t(`EconomyFinance.${{ products: 'Products', expenses: 'Expenses', fluctuations: 'Fluctuations' }[name]}`)

  const view = computed(() => viewOf(registry.value))
  const latest = computed(() => latestDay(registry.value))
  const lastAge = computed(() => {
    if (!latest.value) return null
    const n = daysBetween(latest.value, registry.value.today)
    return n <= 0 ? t('EconomyFinanceRegistry.Today') : n === 1 ? t('EconomyFinanceRegistry.Yesterday') : t('EconomyFinanceRegistry.DaysAgo', { n })
  })
  const stale = computed(() => !!latest.value && daysBetween(latest.value, registry.value.today) >= 2)

  // ── Le jour montré : en détail depuis la réponse, ou lu à la demande avant le mandat ──
  const fetched = ref(null)
  const dayLoading = ref(false)
  const dayError = ref(false)
  const inDetail = day => !!registry.value && day >= registry.value.detail_from
  watch(shown, async (day) => {
    fetched.value = null
    dayError.value = false
    if (!day || inDetail(day) || readOnly.value) return
    dayLoading.value = true
    try {
      const data = await registryDay(day)
      if (shown.value === day) fetched.value = data
    } catch {
      if (shown.value === day) dayError.value = true
    } finally {
      dayLoading.value = false
    }
  })
  const dayData = computed(() => {
    const day = shown.value
    if (!day || !registry.value) return null
    if (!inDetail(day)) return fetched.value
    const before = shiftDay(day, -1)
    const previous = reportOf(registry.value, before)
    return {
      day,
      report: reportOf(registry.value, day),
      previous: previous ? { day: before, report: previous } : null,
      births: (registry.value.births ?? []).filter(b => b.born_on === day),
      prices: registry.value.prices ?? [],
    }
  })
  const dayReport = computed(() => (dayData.value?.report ? { ...dayData.value.report, day: shown.value, events: [] } : null))
  const comparison = computed(() => (dayReport.value && dayData.value.previous ? compareWithPrevious(dayReport.value, dayData.value.previous.report) : null))
  const result = computed(() => (dayReport.value ? dayResult(dayReport.value) : null))
  const dayBirths = computed(() => dayData.value?.births ?? [])
  const birthsSummary = computed(() => summarizeBirths(dayBirths.value, dayData.value?.prices ?? []))
  const birthCost = (birth, prices) => {
    const value = birthValue(birth, prices)
    return value === null ? t('EconomyBirths.History.Unpriced') : ecus(value)
  }
  const birthLabel = birth => `${t(`EconomyBirths.Species.${birth.species}`)} × ${birth.quantity}`

  const canGoPrevious = computed(() => !!shown.value && !!neighbourDay(registry.value, shown.value, -1))
  const canGoNext = computed(() => !!shown.value && !!neighbourDay(registry.value, shown.value, 1))
  function go(step) {
    const next = neighbourDay(registry.value, shown.value, step)
    if (next) shown.value = next
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      push.success(t('EconomyFinance.ExportCopied'))
    } catch {
      push.error(t('EconomyFinance.ExportFailed'))
    }
  }

  function exportDay() {
    if (!dayReport.value) return
    copy(financeToBBcode(dayReport.value, {
      t,
      locale: locale.value,
      comparison: comparison.value,
      livestock: dayReport.value.livestock,
      births: { rows: dayBirths.value.map(b => ({ label: birthLabel(b), cost: birthCost(b, dayData.value.prices) })), total: ecus(birthsSummary.value.cost) },
    }))
  }

  // ── Bilans du mandat, jours sans inscription, trésorerie ──
  const bilans = computed(() => mandateBilans(registry.value))
  const bilanLabel = kind => t(kind === 'mid' ? 'EconomyFinanceRegistry.BilanMid' : 'EconomyFinanceRegistry.BilanEnd')
  const signed = cents => `${cents >= 0 ? '+' : ''}${money(cents)}`
  const periodBirths = b => summarizeBirths(b.births, registry.value?.prices ?? [])

  function exportBilan(b) {
    if (b.status !== 'ready' || !b.summed) return
    const gameDate = iso => formatGameDay(iso, locale.value)
    const births = periodBirths(b)
    const { treasuryFirst: first, treasuryLast: last } = b.summed
    copy(financePeriodToBBcode(b.summed, {
      t,
      locale: locale.value,
      title: t('EconomyFinanceRegistry.ExportPeriod', { label: bilanLabel(b.kind), from: gameDate(b.from), to: gameDate(shiftDay(b.to, -1)) }),
      coverage: b.covered < b.days ? t('EconomyFinanceRegistry.ExportCoverage', { covered: b.covered, days: b.days }) : null,
      treasury: first && last ? t('EconomyFinanceRegistry.ExportTreasury', { first: money(first.cents), from: dayMonth(first.day), last: money(last.cents), to: dayMonth(last.day) }) : null,
      sales: t('EconomyFinanceRegistry.BilanSales', { amount: money(animalSales(b.summed)) }),
      births: {
        rows: b.births.map(birth => ({ label: `${dayMonth(birth.born_on)} · ${birthLabel(birth)}`, cost: birthCost(birth, registry.value.prices ?? []) })),
        total: ecus(births.cost),
        totalLine: t('EconomyFinanceRegistry.ExportBirthsTotal', { animals: births.animals, cost: ecus(births.cost) }, births.animals),
      },
    }))
  }

  // Jours du mandat sans inscription : leur nombre seul, sous la dernière inscription (Greg, 18/12 : la liste des dates n'était pas utile).
  const gaps = computed(() => daysWithoutInscription(registry.value))
  const series = computed(() => treasurySeries(registry.value))
  const treasuryOpen = ref(false)
  const recordedDays = computed(() => (registry.value?.days ?? []).map(d => d.day))
</script>

<template>
  <!-- Mise en page du Registre des mines (Greg, `44`) : sections séparées par un filet, pas de cartes ; à gauche ce qui sert à
       décider (le jour, les bilans du mandat, les jours manquants), à droite la mémoire (la trésorerie, les jours inscrits).
       Couleurs de texte posées sur CHAQUE élément (règle globale `.dark p`). -->
  <div class="w-full text-slate-800 dark:text-slate-800">
    <h1 v-if="!character || denied" class="page-title title-eco">{{ t('EconomyFinanceRegistry.Title') }}</h1>
    <p v-if="!character" class="text-center py-10 text-slate-700 dark:text-slate-700">{{ t('EconomyFinanceRegistry.NoCharacter') }}</p>
    <AccessDenied v-else-if="denied" :message="denied" testid="finance-registry-denied" />
    <ChestLoader v-else :loading="loading || !rightsReady" :error="error || ''" accent="gold" error-testid="finance-registry-error" @retry="load">
      <template #title><h1 class="page-title title-eco">{{ t('EconomyFinanceRegistry.Title') }}</h1></template>
      <template v-if="registry">
        <div class="-mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <h1 class="page-title title-eco">{{ t('EconomyFinanceRegistry.Title') }}</h1>
        </div>
        <header v-if="!readOnly" class="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-b border-slate-300 pb-2">
          <!-- Âge de la dernière inscription ; orange dès deux jours, comme les mines. -->
          <p class="!m-0 text-sm italic" :class="stale ? 'font-bold text-orange-800 dark:text-orange-800' : 'text-slate-700 dark:text-slate-700'" data-testid="finance-registry-age">
            <template v-if="latest">{{ t('EconomyFinanceRegistry.LastRecorded', { age: lastAge, date: dayMonth(latest) }) }}</template>
            <template v-else>{{ t('EconomyFinanceRegistry.NoRecord') }}</template>
          </p>
        </header>

        <div v-if="pastMandates.length" class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="finance-registry-mandate-bar">
          <label class="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-800">
            {{ t('EconomyFinanceRegistry.MandateSelect') }}
            <select v-model="selected" class="rounded p-1 font-normal" data-testid="finance-registry-mandate-select" @change="load">
              <option v-for="o in mandateOptions" :key="o.key" :value="o.key">{{ o.label }}</option>
            </select>
          </label>
          <p v-if="readOnly" class="!m-0 text-sm italic text-slate-700 dark:text-slate-700" data-testid="finance-registry-readonly">
            {{ t('EconomyFinanceRegistry.ReadOnly', { date: mandateDate('finance_mandate_until', registry.mandate?.ended_at) }) }}
          </p>
        </div>

        <!-- Le jour sur toute la largeur, ses trois tableaux côte à côte (deux par ligne sur un écran moyen) ; puis une ligne de trois :
             les bilans du mandat, les jours sans inscription, la trésorerie et les jours inscrits (Greg, 18/12 : gagner de la hauteur). -->
        <div class="mt-5 space-y-5">
            <section data-testid="finance-registry-day">
              <div class="flex flex-wrap items-center gap-3">
                <button type="button" class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--slate" :disabled="!canGoPrevious"
                        :aria-label="t('EconomyFinanceRegistry.Previous')" data-testid="finance-day-previous" @click="go(-1)">
                  <v-icon name="fa-chevron-left" scale="0.9" />
                </button>
                <h2 class="!mb-0 text-lg font-bold text-slate-800 dark:text-slate-800" data-testid="finance-day-label">
                  {{ shown ? formatGameDay(shown, locale) : t('EconomyFinanceRegistry.NoRecord') }}
                </h2>
                <button type="button" class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--slate" :disabled="!canGoNext"
                        :aria-label="t('EconomyFinanceRegistry.Next')" data-testid="finance-day-next" @click="go(1)">
                  <v-icon name="fa-chevron-right" scale="0.9" />
                </button>
                <!-- Jours du mandat sans inscription : leur nombre seul, à gauche de l'export du jour (Greg, 18/12). -->
                <p v-if="gaps" class="ml-auto !m-0 text-sm text-slate-700 dark:text-slate-700" data-testid="finance-registry-gaps">
                  <template v-if="gaps.length === 0">{{ t('EconomyFinanceRegistry.GapsNone', { date: dayMonth(view.mandate.in_office_from) }) }}</template>
                  <template v-else>{{ t('EconomyFinanceRegistry.GapsSome', { count: gaps.length, date: dayMonth(view.mandate.in_office_from) }, gaps.length) }}</template>
                </p>
                <button v-if="dayReport" type="button" class="odc-btn odc-btn--soft odc--green odc-btn--sm" :class="{ 'ml-auto': !gaps }" data-testid="finance-day-export" @click="exportDay">
                  <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyFinance.ExportButton') }}
                </button>
              </div>

              <p v-if="dayLoading" class="mt-2 text-sm text-slate-700 dark:text-slate-700">{{ t('EconomyFinanceRegistry.DayLoading') }}</p>
              <p v-else-if="dayError" role="alert" class="mt-2 text-sm font-semibold text-red-700 dark:text-red-700" data-testid="finance-day-error">{{ t('EconomyFinanceRegistry.DayError') }}</p>
              <p v-else-if="shown && !dayReport" class="mt-2 text-sm text-slate-700 dark:text-slate-700" data-testid="finance-day-empty">{{ t('EconomyFinanceRegistry.DayEmpty') }}</p>
              <template v-else-if="dayReport">
                <p class="mt-2 !mb-0 text-sm text-slate-800 dark:text-slate-800" data-testid="finance-day-figures">
                  <span v-if="result !== null" class="font-bold">{{ t('EconomyFinance.Result', { amount: signed(result) }) }}</span>
                  <template v-if="dayReport.treasury !== null"> · {{ t('EconomyFinance.Treasury', { amount: money(dayReport.treasury) }) }}</template>
                </p>
                <p v-if="!comparison" class="!m-0 text-xs italic text-slate-600 dark:text-slate-600" data-testid="finance-day-no-previous">{{ t('EconomyFinanceRegistry.PreviousMissing') }}</p>
                <!-- Comme le Bilan financier : les intitulés restent ceux du collage, dans la langue du jeu de l'inscription. -->
                <p v-if="dayReport.lang && dayReport.lang !== locale" class="!m-0 text-xs italic text-slate-600 dark:text-slate-600" data-testid="finance-day-labels-as-pasted">{{ t('EconomyFinance.LabelsAsPasted') }}</p>
                <div class="mt-3 grid grid-cols-1 gap-4 laptop:grid-cols-2 desktop:grid-cols-3">
                  <FinanceAccountsCard v-for="name in SECTIONS" :key="name" :title="sectionName(name)" :section="dayReport.sections[name]"
                                       :compared="comparison ? comparison.sections[name] : null" :testid="`finance-section-${name}`" />
                </div>
                <div class="mt-3" data-testid="finance-day-births">
                  <h3 class="registry-heading">{{ t('EconomyFinanceRegistry.BirthsTitle') }}</h3>
                  <p v-if="!dayBirths.length" class="!m-0 text-sm text-slate-700 dark:text-slate-700">{{ t('EconomyBirths.History.Empty') }}</p>
                  <ul v-else class="mt-1 list-disc list-inside text-sm text-slate-700 dark:text-slate-700">
                    <li v-for="b in dayBirths" :key="b.id">{{ birthLabel(b) }} · {{ birthCost(b, dayData.prices) }}</li>
                  </ul>
                </div>
              </template>
            </section>

            <div class="grid grid-cols-1 gap-x-8 gap-y-5 laptop:grid-cols-2">
              <!-- Bilans : avant la date, « dans N jours », jamais un bilan partiel ; après, la couverture est dite. -->
              <section v-if="bilans.length" class="registry-section" data-testid="finance-registry-bilans">
                <h3 class="registry-heading">{{ t('EconomyFinanceRegistry.BilansTitle') }}</h3>
                <!-- Mi-mandat et fin de mandat côte à côte (Greg, 18/12) ; l'un sous l'autre sur un écran étroit. -->
                <div class="grid grid-cols-1 gap-x-6 tablet:grid-cols-2">
                <div v-for="b in bilans" :key="b.kind" class="mt-2 text-sm" :data-testid="`finance-bilan-${b.kind}`">
                  <p v-if="b.status === 'pending'" class="!m-0 text-slate-700 dark:text-slate-700">
                    {{ t('EconomyFinanceRegistry.BilanPending', { label: bilanLabel(b.kind), date: dayMonth(b.at), n: b.inDays }, b.inDays) }}
                  </p>
                  <template v-else>
                    <p class="!m-0 font-bold text-slate-800 dark:text-slate-800">{{ t('EconomyFinanceRegistry.BilanPeriod', { label: bilanLabel(b.kind), from: dayMonth(b.from), to: dayMonth(shiftDay(b.to, -1)) }) }}</p>
                    <template v-if="b.summed">
                      <p class="!m-0 text-slate-700 dark:text-slate-700">
                        {{ t('EconomyFinanceRegistry.BilanFigures', { products: money(b.summed.sections.products.total), expenses: money(b.summed.sections.expenses.total) }) }}
                        <span :class="['font-bold', b.summed.result >= 0 ? 'text-green-800' : 'text-red-700']">{{ signed(b.summed.result) }}</span>
                      </p>
                      <p class="!m-0 text-slate-700 dark:text-slate-700">{{ t('EconomyFinanceRegistry.BilanSales', { amount: money(animalSales(b.summed)) }) }}</p>
                    </template>
                    <p class="!m-0 text-slate-700 dark:text-slate-700" :data-testid="`finance-bilan-births-${b.kind}`">
                      <template v-if="b.births.length">{{ t('EconomyFinanceRegistry.BilanBirths', { animals: periodBirths(b).animals, cost: ecus(periodBirths(b).cost) }, periodBirths(b).animals) }}</template>
                      <template v-else>{{ t('EconomyFinanceRegistry.BilanBirthsNone') }}</template>
                    </p>
                    <p class="!m-0 text-xs text-slate-600 dark:text-slate-600">{{ t('EconomyFinanceRegistry.BilanCoverage', { covered: b.covered, days: b.days }, b.covered) }}</p>
                    <button v-if="b.summed" type="button" class="mt-1 odc-btn odc-btn--soft odc--green odc-btn--sm" :data-testid="`finance-bilan-export-${b.kind}`" @click="exportBilan(b)">
                      <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyFinance.ExportButton') }}
                    </button>
                  </template>
                </div>
                </div>
              </section>

              <!-- La trésorerie, puis tous les jours inscrits (repliés). -->
              <div class="space-y-5">
            <section class="registry-section" data-testid="finance-registry-treasury">
              <div class="flex items-center justify-between gap-3">
                <h3 class="registry-heading">{{ t('EconomyFinanceRegistry.TreasuryTitle') }}</h3>
                <button v-if="series.length" type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" data-testid="treasury-expand" @click="treasuryOpen = true">
                  <v-icon name="fa-expand" aria-hidden="true" />{{ t('EconomyFinanceRegistry.TreasuryExpand') }}
                </button>
              </div>
              <TreasuryCurve v-if="series.length" class="mt-2" :series="series" :day-label="dayMonth" :height="160" :selected="shown" @select="day => shown = day" />
              <p v-else class="mt-1 !mb-0 text-sm text-slate-700 dark:text-slate-700">{{ t('EconomyFinanceRegistry.TreasuryEmpty') }}</p>
              <TreasuryModal :show="treasuryOpen" :series="series" :day-label="dayMonth" :mandate-from="view?.mandate?.in_office_from ?? null"
                             :selected="shown" @select="day => shown = day" @close="treasuryOpen = false" />
            </section>

            <details v-if="recordedDays.length" class="registry-section" data-testid="finance-registry-days">
              <summary class="registry-heading cursor-pointer py-1">{{ t('EconomyFinanceRegistry.DaysTitle') }} ({{ recordedDays.length }})</summary>
              <ul class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-700 dark:text-slate-700">
                <li v-for="day in recordedDays" :key="day">
                  <button type="button" class="px-1 py-0.5 tabular-nums underline" :class="day === shown ? 'font-bold text-slate-900 dark:text-slate-900' : ''" @click="shown = day">{{ dayMonth(day) }}</button>
                </li>
              </ul>
            </details>
              </div>
            </div>
        </div>
      </template>
    </ChestLoader>
  </div>
</template>

<style scoped>
  /* Les sections du Registre des mines : un filet fin au-dessus, pas de carte. */
  .registry-section { border-top: 1px solid #cbd5e1; padding-top: 0.75rem; }
  .registry-section--first { border-top: 0; padding-top: 0; }
  .registry-heading { font-weight: 700; font-size: 1rem; line-height: 1.4; color: #1e293b; margin-bottom: 0; }
</style>
