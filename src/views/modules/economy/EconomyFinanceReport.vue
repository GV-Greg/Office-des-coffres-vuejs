<script setup>
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { push } from 'notivue'
import { apiMessage } from '@/stores/mandateStore'
import { useAuthStore } from '@/stores/authStore'
import { parseFinanceReport, parseLivestock, sectionMismatches, resultMismatch, toRegisterReport } from '@/modules/financeParser'
import { compareWithPrevious } from '@/modules/financeCompare'
import { financeToBBcode } from '@/modules/financeBBcode'
import { REGISTRY_OPEN } from '@/modules/financeRegistry'
import { birthValue, summarizeBirths, ecusChoice } from '@/modules/livestock'
import { formatFieldDate } from '@/modules/playerDates'
import useFinance from '@/use/useFinance'
import ChestLoader from '@/components/loading/ChestLoader.vue'
import FinanceReplaceModal from '@/components/finance/FinanceReplaceModal.vue'

/*
  Le Bilan financier (partie Finances de la Salle des comptes, 17/12/2026) : on colle les statistiques financières d'un jour (et, si
  l'on veut, la page du cheptel) ; l'Office les lit et les met en forme pour le scribe. Comme le Bilan des mines (Greg, 18/12/2026),
  la page ne montre pas le bilan : seulement les messages de lecture, « Confier au scribe » et, pour le bailli, la plaque d'inscription.
  🔴 Rien n'est gardé dans le navigateur (ni cookie, ni stockage local) : la page s'ouvre vide à chaque visite (le collage porte des
  noms de personnages tiers). Sans compte, rien n'est envoyé.
  Avec un compte, le BAILLI seul peut « Inscrire au registre » : seule l'ANALYSE part (comptes, totaux, trésorerie, cheptel), jamais le
  texte collé ni les « Derniers événements ». Son export porte aussi l'écart avec la veille inscrite et les naissances du jour
  (lot 1 : le dirigeant ne les a pas). ⚠️ Qui peut quoi et quels jours : le serveur le dit (`can_record`, `first_day`, `today`).
*/
const { t, locale } = useI18n()
const authStore = useAuthStore()
const characterId = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter?.id ?? null : null))
const { rights, ready, reload, day: fetchDay, record } = useFinance(characterId)

const SECTION_KEYS = { products: 'Products', expenses: 'Expenses', fluctuations: 'Fluctuations' }

// ─── Collages et lecture ─────────────────────────────────────────────────────
const dayText = ref('')
const livestockText = ref('')

const parsed = computed(() => parseFinanceReport(dayText.value))
const report = computed(() => (parsed.value.status === 'ok' ? parsed.value : null))
const livestock = computed(() => parseLivestock(livestockText.value))
const heads = computed(() => (livestock.value.status === 'ok' ? livestock.value.heads : null))
const mismatches = computed(() => (report.value ? sectionMismatches(report.value) : []))
const showResultAlert = computed(() => !!report.value && !mismatches.value.length && resultMismatch(report.value))
const labelsAsPasted = computed(() => !!report.value && report.value.lang !== locale.value)

const shortDay = day => formatFieldDate('finance_report_day', day, locale.value)
const sectionName = name => t(`EconomyFinance.${SECTION_KEYS[name]}`)

function clearAll() {
  dayText.value = ''
  livestockText.value = ''
}

// ─── Registre (bailli) ───────────────────────────────────────────────────────
const canRecord = computed(() => !!rights.value?.can_record)
const registryUnavailable = computed(() => !!characterId.value && ready.value && !rights.value)
const inTerm = computed(() => canRecord.value && !!report.value
  && report.value.day >= rights.value.first_day && report.value.day <= rights.value.today)
// La plaque d'inscription n'apparaît qu'une fois un bilan lu, comme celle du Registre des mines (Greg, `35` Q1).
const showPlate = computed(() => canRecord.value && !!report.value)
// L'export du bailli porte la veille et les naissances : il attend le contexte du jour (sinon, il partirait sans).
const exportReady = computed(() => !inTerm.value || !!context.value || contextFailed.value)

// Le contexte du jour : inscription en place, veille inscrite, naissances et prix du jour. Relu quand le jour lu change.
const context = ref(null)
const contextFailed = ref(false)
async function loadContext() {
  context.value = null
  contextFailed.value = false
  if (!inTerm.value) return
  const asked = report.value.day
  try {
    const data = await fetchDay(asked)
    if (report.value?.day === asked) context.value = data
  } catch {
    if (report.value?.day === asked) contextFailed.value = true
  }
}
watch(() => (inTerm.value ? report.value.day : null), loadContext, { immediate: true })

const comparison = computed(() => (report.value && context.value?.previous ? compareWithPrevious(report.value, context.value.previous.report) : null))

// Date et heure d'une inscription (un geste fait sur l'Office : année réelle), heure de Paris.
const timeOf = iso => new Intl.DateTimeFormat(locale.value === 'en' ? 'en-GB' : 'fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const recorded = computed(() => context.value?.recorded ?? null)
const recordedLine = computed(() => (recorded.value
  ? t(recorded.value.by_me ? 'EconomyFinance.RegistryAlreadyByYou' : 'EconomyFinance.RegistryAlready', {
    date: formatFieldDate('finance_recorded_at', recorded.value.at, locale.value), time: timeOf(recorded.value.at),
  })
  : ''))

// ─── Naissances du jour (bailli) : le calcul du Livre des naissances ──────────
const num = value => value.toLocaleString(locale.value, { maximumFractionDigits: 2 })
const ecus = amount => t('EconomyBirths.History.Ecus', { amount: num(amount) }, ecusChoice(amount, locale.value))
const births = computed(() => context.value?.births ?? [])
const birthsSummary = computed(() => summarizeBirths(births.value, context.value?.prices ?? []))
const birthCost = birth => {
  const value = birthValue(birth, context.value?.prices ?? [])
  return value === null ? t('EconomyBirths.History.Unpriced') : ecus(value)
}
const birthLabel = birth => `${t(`EconomyBirths.Species.${birth.species}`)} × ${birth.quantity}`

// ─── Inscription ─────────────────────────────────────────────────────────────
const recording = ref(false)
const pending = ref(null) // l'inscription en place, quand le serveur demande confirmation (409)
// REGISTRY_OPEN (Greg, 18/12/2026) : bouton grisé et aucun envoi tant que le registre n'est pas prêt.
const canSend = computed(() => REGISTRY_OPEN && inTerm.value && !mismatches.value.length && !recording.value)

async function doRecord(confirm = false) {
  if (!REGISTRY_OPEN || !report.value || !canSend.value && !confirm) return
  recording.value = true
  const day = report.value.day
  try {
    const response = await record({
      reported_on: day,
      report: toRegisterReport(report.value, heads.value),
      ...(confirm ? { confirm_replace: true } : {}),
    })
    pending.value = null
    if (response.status === 'unchanged') {
      push.info(t('EconomyFinance.RegistryUnchanged', { date: shortDay(day) }))
    } else {
      const done = t('EconomyFinance.RegistryRecorded', { date: shortDay(day), province: response.report.province })
      push.success(response.status === 'replaced' ? `${done} ${t('EconomyFinance.RegistryReplaced')}` : done)
    }
    await loadContext()
  } catch (error) {
    if (error?.response?.status === 409 && error.response.data?.existing) {
      pending.value = error.response.data.existing
      return
    }
    push.error(apiMessage(error, locale.value, t('EconomyFinance.RegistryError')))
  } finally {
    recording.value = false
  }
}

// ─── Confier au scribe ───────────────────────────────────────────────────────
async function doExport() {
  if (!report.value) return
  const bbcode = financeToBBcode(report.value, {
    t,
    locale: locale.value,
    comparison: comparison.value,
    livestock: heads.value,
    births: context.value ? { rows: births.value.map(b => ({ label: birthLabel(b), cost: birthCost(b) })), total: ecus(birthsSummary.value.cost) } : null,
    sources: [dayText.value, heads.value ? livestockText.value : ''],
  })
  try {
    await navigator.clipboard.writeText(bbcode)
    push.success(t('EconomyFinance.ExportCopied'))
  } catch {
    push.error(t('EconomyFinance.ExportFailed'))
  }
}
</script>

<template>
  <div class="w-full max-w-[75rem] mx-auto text-slate-800 dark:text-slate-800">
    <div class="-mt-2 flex flex-col items-center">
      <h1 class="page-title title-eco !mb-0" data-testid="finance-title">{{ t('EconomyFinance.Title') }}</h1>
      <p class="!m-0 text-center text-sm italic text-slate-700 dark:text-slate-700">{{ t('EconomyFinance.Intro') }}</p>
    </div>

    <ChestLoader :loading="!ready" accent="gold" @retry="reload">
      <div class="mt-3 grid grid-cols-1 gap-6" :class="{ 'desktop:grid-cols-[minmax(0,1fr)_15rem]': report }">
        <!-- Les collages -->
        <div class="min-w-0">
          <label class="block text-sm font-bold mb-1 text-slate-800 dark:text-slate-800" for="finance-day">{{ t('EconomyFinance.DayLabel') }}</label>
          <textarea
            id="finance-day"
            v-model="dayText"
            :placeholder="t('EconomyFinance.DayPlaceholder')"
            class="w-full h-36 p-2 rounded-xl border border-yellow-700 bg-white text-sm font-mono resize-y"
            data-testid="finance-day"
          />
          <label class="block text-sm font-bold mt-3 mb-1 text-slate-800 dark:text-slate-800" for="finance-livestock">{{ t('EconomyFinance.LivestockLabel') }}</label>
          <textarea
            id="finance-livestock"
            v-model="livestockText"
            :placeholder="t('EconomyFinance.LivestockPlaceholder')"
            class="w-full h-20 p-2 rounded-xl border border-yellow-700 bg-white text-sm font-mono resize-y"
            data-testid="finance-livestock"
          />
          <div v-if="dayText.trim() || livestockText.trim()" class="mt-2">
            <button type="button" class="odc-btn odc-btn--soft odc--red odc-btn--sm" data-testid="finance-clear" @click="clearAll">
              <v-icon name="fa-trash-alt" aria-hidden="true" />{{ t('EconomyFinance.Clear') }}
            </button>
          </div>
          <p v-if="REGISTRY_OPEN && !characterId" class="!mb-0 mt-2 text-xs italic text-slate-600 dark:text-slate-600" data-testid="finance-with-account">{{ t('EconomyFinance.RegistryWithAccount') }}</p>
          <p v-if="registryUnavailable" role="note" class="!mb-0 mt-2 text-xs italic text-slate-600 dark:text-slate-600" data-testid="finance-unavailable">{{ t('EconomyFinance.RegistryUnavailable') }}</p>
        </div>

        <!-- Comme le Bilan des mines (Greg, 18/12/2026) : rien ne s'affiche du bilan, il sert à être mis en forme. Une fois un jour lu,
             à droite de la case : « Confier au scribe », puis, pour le bailli, la plaque d'inscription. -->
        <div v-if="report" class="flex min-w-0 flex-col items-center desktop:mt-7">
          <button type="button" class="odc-btn odc-btn--soft odc--green" :disabled="!exportReady" data-testid="finance-export" @click="doExport">
            <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyFinance.ExportButton') }}
          </button>
          <!-- La plaque d'inscription (Greg, 17/12/2026, `35` Q1) : le bailli seul ; même système et même graphisme que la plaque du
               Registre des mines (MineRegistrySave : ardoise bordée d'ambre, texte crème, charte §3.1). -->
          <section v-if="showPlate" class="registry-plate relative mt-10 w-full rounded-2xl px-4 py-5 text-center"
                   aria-labelledby="finance-registry-title" data-testid="finance-registry">
            <div class="flex flex-col items-center gap-2">
              <span class="odc-dot odc-dot--md odc--gold shrink-0" aria-hidden="true">
                <v-icon name="gi-scroll-unfurled" />
              </span>
              <h3 id="finance-registry-title" aria-level="2" class="min-w-0 !mb-0 leading-tight">
                <span class="plate-kicker block text-sm font-normal">{{ t('EconomyFinance.RegistryTitle') }}</span>{{ ' ' }}
                <span class="plate-title block break-words text-xl font-bold">{{ rights.province.name }}</span>
              </h3>
            </div>
            <div class="plate-rule mt-3 space-y-2 pt-3 text-left">
              <p v-if="!inTerm" class="plate-note !m-0 text-sm" data-testid="finance-out-of-term">
                {{ t('EconomyFinance.RegistryOutOfTerm', { first: formatFieldDate('finance_first_day', rights.first_day, locale) }) }}
              </p>
              <template v-else>
                <p class="plate-note !m-0 text-sm" data-testid="finance-target">
                  {{ t('EconomyFinance.RegistryTarget', { province: rights.province.name, date: shortDay(report.day) }) }}
                </p>
                <p v-if="recordedLine" class="plate-title !m-0 text-sm font-semibold" data-testid="finance-already">{{ recordedLine }}</p>
                <p v-if="mismatches.length" role="note" class="plate-alert !m-0 text-sm font-semibold" data-testid="finance-blocked">{{ t('EconomyFinance.RegistryTotalsMismatch') }}</p>
                <p v-if="contextFailed" role="note" class="plate-note !m-0 text-xs italic">{{ t('EconomyFinance.RegistryUnavailable') }}</p>
              <p v-if="!REGISTRY_OPEN" role="note" class="plate-note !m-0 text-xs italic" data-testid="finance-registry-soon">{{ t('EconomyFinance.RegistrySoon') }}</p>
              </template>
            </div>
            <button v-if="inTerm" type="button" class="mt-4 w-full odc-btn odc-btn--soft odc--green" :disabled="!canSend" :aria-busy="recording"
                    data-testid="finance-record" @click="doRecord()">
              <v-icon :name="recording ? 'gi-tied-scroll' : 'gi-quill'" aria-hidden="true" />{{ recording ? t('EconomyFinance.RegistryRecording') : t('EconomyFinance.RegistryRecord') }}
            </button>
          </section>
        </div>
      </div>

      <!-- Messages de lecture -->
      <div class="mt-3 space-y-1" aria-live="polite">
        <p v-if="parsed.status === 'not_recognised'" role="alert" class="!m-0 text-sm font-semibold text-red-700 dark:text-red-700" data-testid="finance-not-recognised">{{ t('EconomyFinance.NotRecognised') }}</p>
        <p v-if="parsed.status === 'several_days'" role="alert" class="!m-0 text-sm font-semibold text-red-700 dark:text-red-700" data-testid="finance-several-days">
          {{ t('EconomyFinance.SeveralDays', { from: shortDay(parsed.from), to: shortDay(parsed.to) }) }}
        </p>
        <p v-for="name in mismatches" :key="name" role="alert" class="!m-0 text-sm font-semibold text-red-700 dark:text-red-700" data-testid="finance-section-mismatch">
          <v-icon name="fa-exclamation-triangle" aria-hidden="true" /> {{ t('EconomyFinance.SectionMismatch', { section: sectionName(name) }) }}
        </p>
        <p v-if="showResultAlert" role="note" class="!m-0 text-sm font-semibold text-orange-800 dark:text-orange-800" data-testid="finance-result-alert">
          <v-icon name="fa-exclamation-triangle" aria-hidden="true" /> {{ t('EconomyFinance.ResultMismatch') }}
        </p>
        <p v-if="livestock.status === 'not_recognised'" role="note" class="!m-0 text-sm text-orange-800 dark:text-orange-800" data-testid="finance-livestock-not-recognised">{{ t('EconomyFinance.LivestockNotRecognised') }}</p>
        <p v-if="labelsAsPasted" class="!m-0 text-xs italic text-slate-600 dark:text-slate-600" data-testid="finance-labels-as-pasted">{{ t('EconomyFinance.LabelsAsPasted') }}</p>
      </div>
    </ChestLoader>

    <FinanceReplaceModal
      :show="!!pending && !!report"
      :day-label="report ? shortDay(report.day) : ''"
      :date-label="pending ? formatFieldDate('finance_recorded_at', pending.at, locale) : ''"
      :time-label="pending ? timeOf(pending.at) : ''"
      :by-me="!!pending?.by_me"
      :sending="recording"
      @close="pending = null"
      @confirm="doRecord(true)"
    />
  </div>
</template>

<style scoped>
  /* Plaque du Registre financier : la matière de celle du Registre des mines (MineRegistrySave, charte §3.1) — ardoise
     slate-800 → slate-900, liseré ambre #d97706, texte crème. Couleurs en CSS scopé : elles passent devant `.dark p`. */
  .registry-plate {
    background: linear-gradient(160deg, #1e293b 0%, #0f172a 100%);
    border: 1px solid #d97706;
    box-shadow: inset 0 1px 0 rgb(253 230 138 / 0.18), 0 6px 16px -8px rgb(69 26 3 / 0.55);
  }
  .plate-kicker { color: #fde68a; }
  .plate-title { color: #fef3c7; }
  .plate-note { color: #cbd5e1; }
  .plate-rule { border-top: 1px solid rgb(180 83 9 / 0.6); }
  /* Section coupée : rouge clair (red-300), ≈ 8:1 sur l'ardoise. */
  .plate-alert { color: #fca5a5; }
</style>
