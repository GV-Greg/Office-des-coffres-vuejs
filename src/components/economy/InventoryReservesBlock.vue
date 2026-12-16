<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { reservedTotals } from '@/modules/inventoryReserves'
import InventoryReserveModal from '@/components/economy/InventoryReserveModal.vue'

/*
  Le bloc « Réserves » du Bilan des stocks : les réserves actuelles, ou « Réserves du {date} » quand une date passée est choisie pour le Registre.
  Aucune règle ici : `view` est ce que rend `useInventoryReserves`. Qui ne fait que lire (le dirigeant) voit tout, sans bouton.
  Carte claire dans les deux thèmes : couleurs posées sur chaque élément, `dark:` compris.
*/
const props = defineProps({
  view: { type: Object, required: true },
  items: { type: Array, required: true },
  date: { type: String, default: '' }, // date passée, déjà écrite pour le joueur
})

const { t } = useI18n()
const view = computed(() => props.view)
const editing = computed(() => view.value.form.value?.reserve ?? null)
const others = computed(() => reservedTotals(view.value.active.value.filter(reserve => reserve.id !== editing.value?.id)))
const details = reserve => reserve.items.map(item => `${item.name} ${item.quantity}`).join(' · ')
</script>

<template>
  <fieldset class="min-w-0 rounded-lg border border-slate-400 px-3 pb-3 pt-1.5" data-testid="reserves-block">
    <legend class="select-none px-1.5 text-sm font-semibold text-slate-700" data-testid="reserves-title">
      {{ view.dated.value ? t('EconomyReserves.Dated.Title', { date }) : t('EconomyReserves.Title') }}
    </legend>

    <div v-if="view.dated.value" class="mb-2 space-y-1">
      <p v-if="view.locked.value" class="text-sm text-slate-800 dark:text-slate-800" data-testid="reserves-locked">{{ t('EconomyReserves.Dated.Locked') }}</p>
      <template v-else>
        <p class="text-sm text-slate-800 dark:text-slate-800" data-testid="reserves-dated-hint">{{ t('EconomyReserves.Dated.Hint') }}</p>
        <p v-if="view.restored.value" class="text-sm italic text-slate-700 dark:text-slate-700" data-testid="reserves-restored">{{ t('EconomyReserves.Dated.Restored') }}</p>
      </template>
    </div>

    <p v-if="view.failed.value" role="alert" class="mb-2 text-sm font-semibold text-red-800 dark:text-red-800" data-testid="reserves-load-error">{{ t('EconomyReserves.LoadError') }}</p>

    <div v-if="view.known.value" :class="view.active.value.length ? 'flex flex-col gap-2 tablet:flex-row tablet:items-start tablet:gap-x-4' :'flex flex-wrap items-center gap-x-4 gap-y-2 tablet:flex-nowrap'">
      <p v-if="!view.active.value.length" class="min-w-0 text-sm text-slate-700 dark:text-slate-700" data-testid="reserves-empty">
        {{ view.dated.value ? t('EconomyReserves.Dated.Empty') : t('EconomyReserves.Empty') }}
      </p>
      <!-- Deux colonnes, texte puis boutons : les boutons restent près du texte et s'alignent d'une réserve à l'autre. Un filet sépare les réserves. -->
      <ul v-else class="min-w-0 flex-1 divide-y divide-slate-300 tablet:grid tablet:grid-cols-[fit-content(36rem)_auto_1fr] tablet:gap-x-4" data-testid="reserves-active">
        <li v-for="reserve in view.active.value" :key="reserve.id" class="flex flex-wrap items-start gap-x-4 gap-y-1 py-2 tablet:col-span-3 tablet:grid tablet:[grid-template-columns:subgrid]" data-testid="reserve">
          <div class="min-w-0 text-sm">
            <p class="break-words font-bold text-slate-900 dark:text-slate-900">{{ reserve.name }}</p>
            <p class="break-words tabular-nums text-slate-700 dark:text-slate-700">{{ details(reserve) }}</p>
          </div>
          <div v-if="view.canEdit.value" class="flex flex-wrap gap-2 min-[1400px]:flex-nowrap">
            <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="view.busy.value" :aria-label="`${t('EconomyReserves.Edit')} : ${reserve.name}`" data-testid="reserve-edit" @click="view.open(reserve)">
              <v-icon name="fa-edit" aria-hidden="true" />{{ t('EconomyReserves.Edit') }}
            </button>
            <button v-if="view.dated.value" type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--red" :aria-label="`${t('EconomyReserves.Dated.Remove')} : ${reserve.name}`" data-testid="reserve-remove" @click="view.remove(reserve)">
              <v-icon name="fa-trash-alt" aria-hidden="true" />{{ t('EconomyReserves.Dated.Remove') }}
            </button>
            <button v-else type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" :disabled="view.busy.value" :aria-label="`${t('EconomyReserves.Deactivate')} : ${reserve.name}`" data-testid="reserve-deactivate" @click="view.toggle(reserve)">
              <v-icon name="fa-pause" aria-hidden="true" />{{ t('EconomyReserves.Deactivate') }}
            </button>
          </div>
        </li>
      </ul>
      <button v-if="view.canEdit.value" type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green shrink-0" :class="{ 'self-end tablet:mt-2 tablet:self-start': view.active.value.length }" data-testid="reserve-new" @click="view.open()">
        <v-icon name="fa-plus" aria-hidden="true" />{{ t('EconomyReserves.New') }}
      </button>
    </div>

    <p v-if="view.message.value" role="alert" class="mt-2 text-sm font-semibold text-red-800 dark:text-red-800" data-testid="reserves-message">{{ view.message.value }}</p>
    <p v-if="view.alert.value" role="alert" class="mt-2 rounded-lg border border-yellow-600 bg-yellow-50 p-2 text-sm font-semibold text-slate-900 dark:text-slate-900" data-testid="reserves-alert">
      <v-icon name="fa-exclamation-triangle" class="mr-1 text-yellow-800" aria-hidden="true" />{{ view.alert.value }}
    </p>

    <details v-if="view.inactive.value.length" class="mt-2" data-testid="reserves-inactive">
      <summary class="cursor-pointer py-1 text-sm font-semibold text-slate-700">{{ t('EconomyReserves.Inactive', { n: view.inactive.value.length }) }}</summary>
      <ul class="divide-y divide-slate-300 tablet:grid tablet:grid-cols-[fit-content(36rem)_auto_1fr] tablet:gap-x-4">
        <li v-for="reserve in view.inactive.value" :key="reserve.id" class="flex flex-wrap items-start gap-x-4 gap-y-1 py-2 tablet:col-span-3 tablet:grid tablet:[grid-template-columns:subgrid]" data-testid="reserve-off">
          <div class="min-w-0 text-sm">
            <p class="break-words font-bold text-slate-700 dark:text-slate-700">{{ reserve.name }}</p>
            <p class="break-words tabular-nums text-slate-700 dark:text-slate-700">{{ details(reserve) }}</p>
          </div>
          <div v-if="view.canEdit.value" class="flex flex-wrap gap-2 min-[1400px]:flex-nowrap">
            <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="view.busy.value" :aria-label="`${t('EconomyReserves.Edit')} : ${reserve.name}`" data-testid="reserve-off-edit" @click="view.open(reserve)">
              <v-icon name="fa-edit" aria-hidden="true" />{{ t('EconomyReserves.Edit') }}
            </button>
            <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="view.busy.value" :aria-label="`${t('EconomyReserves.Reactivate')} : ${reserve.name}`" data-testid="reserve-reactivate" @click="view.toggle(reserve)">
              <v-icon name="fa-play" aria-hidden="true" />{{ t('EconomyReserves.Reactivate') }}
            </button>
          </div>
        </li>
      </ul>
    </details>

    <InventoryReserveModal
      :show="!!view.form.value"
      :reserve="editing"
      :items="items"
      :others="others"
      :dated="view.dated.value"
      :busy="view.busy.value"
      :error="view.formError.value"
      @close="view.closeForm"
      @submit="view.submit"
    />
  </fieldset>
</template>
