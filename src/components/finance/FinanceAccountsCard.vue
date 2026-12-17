<script setup>
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { formatCents, formatDifference } from '@/modules/financeCompare'
  import ReportCard from '@/components/customs/ReportCard.vue'

  /*
    Une section du Bilan financier (Produits, Charges ou Variation des comptes financiers) : ses comptes numérotés, tels que collés, puis
    son total. Avec la veille inscrite (bailli), deux colonnes de plus : « Veille » et « Écart » ; un compte absent d'un des deux jours
    y compte pour 0. Le corps reste CLAIR dans les deux thèmes : couleurs posées aussi en `dark:` (piège `.dark p`).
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
  <ReportCard :title="title" tone="gold" fill class="min-w-0" :testid="testid">
    <p v-if="!rows.length" class="!m-0 text-sm text-slate-700 dark:text-slate-700" :data-testid="`${testid}-empty`">{{ t('EconomyFinance.NoAccount') }}</p>
    <div v-else class="finance-frame overflow-x-auto rounded-lg">
      <table class="finance-table w-full text-sm">
        <thead>
          <tr>
            <th scope="col" class="text-left">{{ t('EconomyFinance.ColumnAccount') }}</th>
            <th scope="col" class="text-left">{{ t('EconomyFinance.ColumnLabel') }}</th>
            <th scope="col" class="text-right">{{ t('EconomyFinance.ColumnAmount') }}</th>
            <template v-if="compared">
              <th scope="col" class="text-right">{{ t('EconomyFinance.ColumnPrevious') }}</th>
              <th scope="col" class="text-right">{{ t('EconomyFinance.ColumnDifference') }}</th>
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
            <td colspan="2">{{ t('EconomyFinance.Total') }}</td>
            <td class="whitespace-nowrap text-right">{{ money(section.total) }}</td>
            <template v-if="compared">
              <td class="whitespace-nowrap text-right">{{ money(compared.total.previous) }}</td>
              <td class="whitespace-nowrap text-right">{{ diff(compared.total.difference) }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
  </ReportCard>
</template>

<style scoped>
  /* Les matières du registre des naissances : en-tête et total à l'or foncé, lignes cernées d'un filet sable. */
  .finance-frame { border: 1px solid #c9a26b; }
  .finance-table th, .finance-table td { padding: 0.35rem 0.5rem; }
  .finance-table thead { background: linear-gradient(180deg, #a16207 0%, #713f12 100%); color: #ffffff; }
  .finance-row { border-bottom: 1px solid #e7d7c1; }
  .finance-total { background: linear-gradient(180deg, #a16207 0%, #713f12 100%); color: #ffffff; }
</style>
