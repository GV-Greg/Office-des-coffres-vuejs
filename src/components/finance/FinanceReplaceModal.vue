<script setup>
  import { ref, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import useDialogFocus from '@/use/useDialogFocus'
  import ModalCloseButton from '@/components/buttons/ModalCloseButton.vue'

  /*
    Remplacer le bilan déjà inscrit ce jour-là (Registre financier). Une modale (charte §6.7) : la croix, Échap et le clic sur le fond
    ferment sans rien envoyer, il n'y a pas de bouton « Annuler » ; en bas à droite, le seul bouton qui remplace. Le focus va à la
    croix. Elle dit la date et l'heure de l'inscription en place, et « vous » si c'est la vôtre, jamais un autre nom (Greg, Q2).
  */
  const props = defineProps({
    show: { type: Boolean, required: true },
    dayLabel: { type: String, required: true },
    dateLabel: { type: String, required: true },
    timeLabel: { type: String, required: true },
    byMe: { type: Boolean, default: false },
    sending: { type: Boolean, default: false },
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
    aria-labelledby="finance-replace-title"
    aria-describedby="finance-replace-text"
    data-testid="finance-replace-modal"
  >
    <div class="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm" data-testid="finance-replace-backdrop" @click="close"></div>

    <div ref="panel" class="relative w-full max-w-md flex flex-col bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-left">
      <div class="h-1.5 bg-gradient-to-r from-yellow-500 to-yellow-700 shrink-0"></div>

      <div class="p-6 space-y-4">
        <div class="flex items-start justify-between gap-4">
          <h3 id="finance-replace-title" class="!m-0 break-words text-lg font-bold text-slate-800 dark:text-slate-100">{{ t('EconomyFinance.ReplaceTitle') }}</h3>
          <ModalCloseButton @click="close" />
        </div>

        <p id="finance-replace-text" class="!m-0 text-sm text-slate-700 dark:text-slate-300" data-testid="finance-replace-text">
          {{ t(byMe ? 'EconomyFinance.ReplaceBodyByYou' : 'EconomyFinance.ReplaceBody', { day: dayLabel, date: dateLabel, time: timeLabel }) }}
        </p>

        <div class="flex items-center justify-end">
          <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="sending" data-testid="finance-replace-confirm" @click="emit('confirm')">
            <v-icon name="gi-quill" aria-hidden="true" />{{ t('EconomyFinance.ReplaceConfirm') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
