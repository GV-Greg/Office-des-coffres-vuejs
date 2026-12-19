<script setup>
  import { ref, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import useDialogFocus from '@/use/useDialogFocus'
  import ModalCloseButton from '@/components/buttons/ModalCloseButton.vue'
  import TreasuryCurve from '@/components/finance/TreasuryCurve.vue'
  import { shiftDay } from '@/modules/financeRegistryReading'

  /*
    La trésorerie en grand (Greg, 18/12) : une modale (charte §6.7 : la croix, Échap et le clic sur le fond ferment ; pas de bouton
    « Annuler »). Trois périodes : les 30 derniers jours, le mandat en cours, tout le registre. Un clic sur un jour l'ouvre dans le
    registre et ferme la fenêtre. Rien n'est gardé : la période revient au mandat à chaque ouverture.
  */
  const props = defineProps({
    show: { type: Boolean, required: true },
    series: { type: Array, required: true },
    dayLabel: { type: Function, required: true },
    mandateFrom: { type: String, default: null },
    selected: { type: String, default: null },
  })
  const emit = defineEmits(['close', 'select'])

  const { t } = useI18n()
  const panel = ref(null)
  const close = () => emit('close')
  useDialogFocus(computed(() => props.show), panel, close)

  const period = ref('mandate')
  watch(() => props.show, open => { if (open) period.value = props.mandateFrom ? 'mandate' : 'all' })
  const periods = computed(() => [
    { key: 'last30', label: t('EconomyFinanceRegistry.TreasuryLast30') },
    ...(props.mandateFrom ? [{ key: 'mandate', label: t('EconomyFinanceRegistry.TreasuryMandate') }] : []),
    { key: 'all', label: t('EconomyFinanceRegistry.TreasuryAll') },
  ])
  const shownSeries = computed(() => {
    const s = props.series
    if (!s.length) return s
    const from = period.value === 'last30' ? shiftDay(s[s.length - 1].day, -29) : period.value === 'mandate' ? props.mandateFrom : null
    const kept = from ? s.filter(p => p.day >= from) : s
    return kept.length ? kept : s
  })
  function pick(day) {
    emit('select', day)
    close()
  }
</script>

<template>
  <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true"
       aria-labelledby="treasury-modal-title" data-testid="treasury-modal">
    <div class="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm" data-testid="treasury-modal-backdrop" @click="close"></div>

    <div ref="panel" class="relative w-full max-w-5xl flex flex-col bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-left">
      <div class="h-1.5 bg-gradient-to-r from-yellow-500 to-yellow-700 shrink-0"></div>

      <div class="p-6 space-y-4">
        <div class="flex items-start justify-between gap-4">
          <h3 id="treasury-modal-title" class="!m-0 text-lg font-bold text-slate-800 dark:text-slate-100">{{ t('EconomyFinanceRegistry.TreasuryCaption') }}</h3>
          <ModalCloseButton @click="close" />
        </div>

        <div class="flex flex-wrap gap-2" role="group" :aria-label="t('EconomyFinanceRegistry.TreasuryPeriod')">
          <button v-for="p in periods" :key="p.key" type="button" class="odc-btn odc-btn--soft odc-btn--sm"
                  :class="period === p.key ? 'odc--gold' : 'odc--slate'" :aria-pressed="period === p.key"
                  :data-testid="`treasury-period-${p.key}`" @click="period = p.key">{{ p.label }}</button>
        </div>

        <TreasuryCurve :series="shownSeries" :day-label="dayLabel" :height="380" :selected="selected" @select="pick" />
        <p class="!m-0 text-xs italic text-slate-600 dark:text-slate-300">{{ t('EconomyFinanceRegistry.TreasuryPickHint') }}</p>
      </div>
    </div>
  </div>
</template>
