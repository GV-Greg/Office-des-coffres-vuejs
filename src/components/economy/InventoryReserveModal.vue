<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { availableOf, stockByName } from '@/modules/inventoryReserves'
import useDialogFocus from '@/use/useDialogFocus'
import ModalCloseButton from '@/components/buttons/ModalCloseButton.vue'

/*
  La fenêtre d'une réserve : un nom, puis des objets choisis dans l'inventaire affiché. Elle ne fait que saisir : le contrôle du stock et l'envoi
  vivent dans `useInventoryReserves`, dont le refus revient par `error`. `others` = ce que les AUTRES réserves mettent déjà de côté.
*/
const props = defineProps({
  show: { type: Boolean, required: true },
  reserve: { type: Object, default: null }, // null : nouvelle réserve
  items: { type: Array, required: true }, // l'inventaire affiché
  others: { type: Map, required: true },
  dated: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
const emit = defineEmits(['close', 'submit'])

const { t } = useI18n()

const panel = ref(null)
const close = () => emit('close')
useDialogFocus(computed(() => props.show), panel, close)

const name = ref('')
const rows = ref([]) // { key, name, quantity }
let lastKey = 0
const newRow = (item = {}) => ({ key: ++lastKey, name: item.name ?? '', quantity: item.quantity ?? '' })

watch(() => props.show, open => {
  if (!open) return
  name.value = props.reserve?.name ?? ''
  rows.value = props.reserve ? props.reserve.items.map(newRow) : [newRow()]
}, { immediate: true })

const stock = computed(() => stockByName(props.items))
// L'inventaire affiché, plus les objets déjà dans la réserve : un objet disparu du stock doit pouvoir être retiré ou corrigé.
const names = computed(() => [...new Set([...props.items, ...(props.reserve?.items ?? [])].map(item => item.name))].sort((a, b) => a.localeCompare(b, 'fr')))
const optionsFor = row => names.value.filter(option => option === row.name || !rows.value.some(other => other.name === option))

const lineOf = row => {
  const reserved = (props.others.get(row.name) ?? 0) + (Number(row.quantity) || 0)
  return t('EconomyReserves.ItemLine', { reserved, available: availableOf(stock.value.get(row.name) ?? 0, reserved) })
}
// Une réserve désactivée ne compte pas dans le stock : elle n'annonce aucun disponible.
const showLine = row => row.name !== '' && (props.dated || !props.reserve || props.reserve.active)

const submit = () => emit('submit', { name: name.value, items: rows.value.map(row => ({ name: row.name, quantity: Number(row.quantity) })) })
</script>

<template>
  <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="reserve-modal-title" data-testid="reserve-modal">
    <div class="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm" @click="close"></div>
    <div ref="panel" class="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
      <div class="h-1.5 bg-gradient-to-r from-yellow-400 to-yellow-600 shrink-0"></div>
      <form class="p-6 overflow-y-auto space-y-4" @submit.prevent="submit">
        <div class="flex items-start justify-between gap-4">
          <h3 id="reserve-modal-title" class="!mb-0 text-lg font-bold text-slate-800 dark:text-slate-100">{{ reserve ? t('EconomyReserves.EditTitle') : t('EconomyReserves.New') }}</h3>
          <ModalCloseButton @click="close" />
        </div>

        <label class="block text-sm font-semibold text-slate-700 dark:text-slate-300">
          {{ t('EconomyReserves.Name') }}
          <input
            v-model="name"
            type="text"
            required
            maxlength="60"
            autocomplete="off"
            class="mt-1 block h-9 w-full rounded-md border border-slate-400 bg-white px-2 py-1.5 text-sm font-normal text-slate-900 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-100"
            data-testid="reserve-name"
          >
        </label>

        <ul class="space-y-3">
          <li v-for="row in rows" :key="row.key" data-testid="reserve-row">
            <div class="flex flex-wrap items-end gap-2">
              <label class="min-w-0 flex-1 basis-48 text-sm font-semibold text-slate-700 dark:text-slate-300">
                {{ t('EconomyReserves.Item') }}
                <select
                  v-model="row.name"
                  required
                  class="mt-1 block h-9 w-full rounded-md border border-slate-400 bg-white px-2 py-1.5 text-sm font-normal text-slate-900 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-100"
                  data-testid="reserve-item"
                >
                  <option v-for="option in optionsFor(row)" :key="option" :value="option">{{ option }}</option>
                </select>
              </label>
              <label class="w-28 text-sm font-semibold text-slate-700 dark:text-slate-300">
                {{ t('EconomyReserves.Quantity') }}
                <input
                  v-model="row.quantity"
                  type="number"
                  required
                  min="1"
                  step="1"
                  inputmode="numeric"
                  class="mt-1 block h-9 w-full rounded-md border border-slate-400 bg-white px-2 py-1.5 text-right text-sm font-normal tabular-nums text-slate-900 dark:border-slate-500 dark:bg-slate-700 dark:text-slate-100"
                  data-testid="reserve-quantity"
                >
              </label>
              <button
                v-if="rows.length > 1"
                type="button"
                class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc-btn--sm odc--red"
                :aria-label="t('EconomyReserves.RemoveItem', { item: row.name })"
                :title="t('EconomyReserves.RemoveItem', { item: row.name })"
                data-testid="reserve-remove-item"
                @click="rows = rows.filter(other => other.key !== row.key)"
              >
                <v-icon name="fa-trash-alt" aria-hidden="true" />
              </button>
            </div>
            <p v-if="showLine(row)" class="mt-1 text-xs tabular-nums text-slate-700 dark:text-slate-300" data-testid="reserve-row-line">{{ lineOf(row) }}</p>
          </li>
        </ul>

        <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="rows.length >= names.length" data-testid="reserve-add-item" @click="rows.push(newRow())">
          <v-icon name="fa-plus" aria-hidden="true" />{{ t('EconomyReserves.AddItem') }}
        </button>

        <p v-if="error" role="alert" class="text-sm font-bold text-red-700 dark:text-red-300" data-testid="reserve-error">{{ error }}</p>

        <div class="flex flex-wrap items-center justify-end gap-3">
          <button type="submit" class="odc-btn odc-btn--soft odc--green" :disabled="busy" :aria-busy="busy" data-testid="reserve-submit">
            <v-icon :name="dated ? 'fa-check' : 'fa-save'" aria-hidden="true" />{{ dated ? t('EconomyReserves.Dated.Confirm') : t('EconomyReserves.Save') }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
