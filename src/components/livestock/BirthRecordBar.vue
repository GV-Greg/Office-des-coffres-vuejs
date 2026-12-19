<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { push } from 'notivue'
import { apiMessage } from '@/stores/mandateStore'
import { toGameDateIso, toRealDateIso } from '@/modules/gameCalendar'
import BirthTimesSelect from '@/components/livestock/BirthTimesSelect.vue'

/*
  « Enregistrer la naissance » : le lot choisi dans le calculateur, pour un jour du mandat (aujourd'hui par défaut). Montré au seul
  bailli en poste (`can_record`). La date se lit et se saisit en année du JEU ; l'API reçoit la date réelle.
  ⚠️ Aucune règle côté site : la plage proposée et les refus viennent du serveur.
*/
const props = defineProps({
  book: { type: Object, required: true },
  birth: { type: Object, required: true }, // { species, ingredient, quantity, times, taken, wasted } : une opération, faite `times` fois
  record: { type: Function, required: true },
})
const emit = defineEmits(['recorded'])
const { t, locale } = useI18n()

const day = defineModel('day', { type: String, required: true }) // le jour de la naissance (date réelle), partagé avec le calculateur
const times = defineModel('times', { type: Number, required: true }) // le multiplicateur, partagé avec le calculateur
const sending = ref(false)

const gameDay = computed({
  get: () => toGameDateIso(day.value),
  set: value => { day.value = toRealDateIso(value) },
})
async function submit() {
  if (sending.value || !day.value) return
  sending.value = true
  try {
    const recorded = await props.record({ born_on: day.value, ...props.birth })
    // La confirmation est l'alerte seule (en haut à droite) : rien n'est écrit à côté du bouton (Greg, 19/12/2026).
    push.success(t('EconomyBirths.Record.Saved'))
    emit('recorded', recorded?.id ?? null)
  } catch (error) {
    push.error(apiMessage(error, locale.value, t('Auth.Errors.NetworkError')))
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <form class="-mx-3 -mb-3 mt-auto flex min-h-[3.5rem] flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-b-lg border-t border-slate-200 bg-slate-50 px-3 py-2" data-testid="births-record" @submit.prevent="submit">
    <label class="flex items-center gap-2 text-sm font-semibold text-slate-700">
      {{ t('EconomyBirths.Record.Day') }}
      <input
        v-model="gameDay"
        type="date"
        :min="toGameDateIso(book.first_day)"
        :max="toGameDateIso(book.today)"
        required
        class="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-800"
        data-testid="births-record-day"
      />
    </label>
    <BirthTimesSelect v-model="times" class="mr-auto" />
    <button type="submit" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="sending || !day" :aria-busy="sending" data-testid="births-record-save">
      <v-icon name="fa-save" aria-hidden="true" />{{ t('EconomyBirths.Record.Save') }}
    </button>
  </form>
</template>
