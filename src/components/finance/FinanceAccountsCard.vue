<script setup>
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { formatCents, formatDifference } from '@/modules/financeCompare'

  /*
    Une section d'un jour du Registre financier (Produits, Charges ou Variation des comptes financiers) : ses comptes numérotés, tels
    que collés, puis son total. Avec la veille inscrite, deux colonnes de plus : « Veille » et « Écart » ; un compte absent d'un des
    deux jours y compte pour 0. Sans cadre de carte, comme le Registre des mines (Greg, `44`) : un titre et un tableau. Couleurs posées
    aussi en `dark:` (piège `.dark p`) : le corps reste clair dans les deux thèmes.
  */
  const props = defineProps({
    title: { type: String, required: true },
    section: { type: Object, required: true }, // { accounts, total }
    compared: { type: Object, default: null }, // { rows, total } de compareWithPrevious, ou null
    testid: { type: String, required: true },
  })
  const { t, locale } = useI18n()

  const money = cents => formatCents(cents, locale.value)
  const diff = cents => formatDifference(cents, locale.value)
  const rows = computed(() => props.compared?.rows ?? props.section.accounts)
  const diffClass = cents => (cents > 0 ? 'text-green-800 dark:text-green-800' : cents < 0 ? 'text-red-700 dark:text-red-700' : 'text-slate-600 dark:text-slate-600')
</script>

<template>
  <section class="min-w-0" :data-testid="testid">
    <h3 class="!mb-1 text-base font-bold text-slate-800 dark:text-slate-800">{{ title }}</h3>
    <p v-if="!rows.length" class="!m-0 text-sm text-slate-700 dark:text-slate-700" :data-testid="`${testid}-empty`">{{ t('EconomyFinanceRegistry.NoAccount') }}</p>
    <div v-else class="finance-frame overflow-x-auto rounded-lg">
      <table class="finance-table w-full text-sm">
        <thead>
          <tr>
            <th scope="col" class="text-left">{{ t('EconomyFinanceRegistry.ColumnAccount') }}</th>
            <th scope="col" class="text-left">{{ t('EconomyFinanceRegistry.ColumnLabel') }}</th>
            <th scope="col" class="text-right">{{ t('EconomyFinanceRegistry.ColumnAmount') }}</th>
            <template v-if="compared">
              <th scope="col" class="text-right">{{ t('EconomyFinanceRegistry.ColumnPrevious') }}</th>
              <th scope="col" class="text-right">{{ t('EconomyFinanceRegistry.ColumnDifference') }}</th>
            </template>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          <tr v-for="row in rows" :key="row.number" class="finance-row" :data-testid="`${testid}-row`">
            <td class="whitespace-nowrap text-slate-700 dark:text-slate-700">{{ row.number }}</td>
            <td class="text-slate-800 dark:text-slate-800">{{ row.label }}</td>
            <td class="whitespace-nowrap text-right font-bold text-slate-800 dark:text-slate-800">{{ money(row.cents) }}</td>
            <template v-if="compared">
              <td class="whitespace-nowrap text-right text-slate-700 dark:text-slate-700">{{ money(row.previous) }}</td>
              <td class="whitespace-nowrap text-right font-semibold" :class="diffClass(row.difference)">{{ diff(row.difference) }}</td>
            </template>
          </tr>
          <tr v-if="section.total !== null" class="finance-total font-bold" :data-testid="`${testid}-total`">
            <td colspan="2">{{ t('EconomyFinanceRegistry.Total') }}</td>
            <td class="whitespace-nowrap text-right">{{ money(section.total) }}</td>
            <template v-if="compared">
              <td class="whitespace-nowrap text-right">{{ money(compared.total.previous) }}</td>
              <td class="whitespace-nowrap text-right">{{ diff(compared.total.difference) }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
  /* Les matières du registre des naissances : en-tête et total à l'or foncé, lignes cernées d'un filet sable, fond blanc. */
  .finance-frame { border: 1px solid #c9a26b; background: #ffffff; }
  .finance-table th, .finance-table td { padding: 0.35rem 0.5rem; }
  .finance-table thead { background: linear-gradient(180deg, #a16207 0%, #713f12 100%); color: #ffffff; }
  .finance-row { border-bottom: 1px solid #e7d7c1; }
  .finance-total { background: linear-gradient(180deg, #a16207 0%, #713f12 100%); color: #ffffff; }
</style>
