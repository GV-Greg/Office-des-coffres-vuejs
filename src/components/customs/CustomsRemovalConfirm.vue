<script setup>
  import { ref, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import useDialogFocus from '@/use/useDialogFocus'
  import ModalCloseButton from '@/components/buttons/ModalCloseButton.vue'

  /*
    Confirmer une inscription qui RETIRE une section du relevé déjà inscrit (Greg, 13/12/2026) : ouverte seulement dans ce cas,
    jamais pour un remplacement ou un complément. Une modale (charte §6.7) : la croix, Échap et le clic sur le fond ferment sans rien
    envoyer, il n'y a pas de bouton « Annuler » ; en bas à droite, le seul bouton qui valide. Le focus va à la croix, pas au bouton
    qui inscrit. `kind` : `visions`, `armies_groups` ou `both` (les deux sections dites en une fois).
  */
  const props = defineProps({
    show: { type: Boolean, required: true },
    kind: { type: String, required: true },
    cityName: { type: String, required: true },
    dayLabel: { type: String, required: true },
  })
  const emit = defineEmits(['close', 'confirm'])

  const { t } = useI18n()
  const panel = ref(null)
  const close = () => emit('close')
  useDialogFocus(computed(() => props.show), panel, close)
</script>

<template>
  <div
    v-if="show"
    class="fixed inset-0 z-50 flex items-center justify-center p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="guet-removal-title"
    aria-describedby="guet-removal-text"
    data-testid="guet-removal-modal"
  >
    <div class="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm" data-testid="guet-removal-backdrop" @click="close"></div>

    <div ref="panel" class="relative w-full max-w-md flex flex-col bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-left">
      <div class="h-1.5 bg-gradient-to-r from-orange-400 to-red-600 shrink-0"></div>

      <div class="p-6 space-y-4">
        <div class="flex items-start justify-between gap-4">
          <h3 id="guet-removal-title" class="!m-0 break-words text-lg font-bold text-slate-800 dark:text-slate-100">{{ t('SecurityWatch.Removal.Title') }}</h3>
          <ModalCloseButton @click="close" />
        </div>

        <p id="guet-removal-text" class="!m-0 text-sm text-slate-700 dark:text-slate-300" data-testid="guet-removal-text">{{ t(`SecurityWatch.Removal.Text.${kind}`, { date: dayLabel, city: cityName }) }}</p>

        <div class="flex items-center justify-end">
          <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="guet-removal-confirm" @click="emit('confirm')">
            <v-icon name="fa-check" aria-hidden="true" />{{ t('SecurityWatch.Removal.Confirm') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
