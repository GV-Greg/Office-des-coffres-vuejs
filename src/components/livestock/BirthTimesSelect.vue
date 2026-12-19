<script setup>
import { useI18n } from 'vue-i18n'
import { TIMES } from '@/modules/birthCosts'

/*
  Le multiplicateur du Livre des naissances : le même lot, fait plusieurs fois le même jour (× 1 à × 10). Posé à côté de la date
  dans la barre d'inscription, ou seul à sa place sans inscription. Même allure que le champ de la date.
*/
const times = defineModel({ type: Number, required: true })
const { t } = useI18n()
</script>

<template>
  <label class="flex items-center gap-2 text-sm font-semibold text-slate-700">
    {{ t('EconomyBirths.TimesLabel') }}
    <select v-model.number="times" class="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-800" data-testid="births-times">
      <option v-for="n in TIMES" :key="n" :value="n">× {{ n }}</option>
    </select>
  </label>
</template>
