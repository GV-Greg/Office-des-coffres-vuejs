<script setup>
  import { ref, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import useDialogFocus from '@/use/useDialogFocus'
  import ModalCloseButton from '@/components/buttons/ModalCloseButton.vue'

  /*
    Confirmer la suppression d'une compétition : une modale (charte §6.7) — la croix, Échap et le clic sur le fond ferment, jamais de bouton
    « Annuler » ; en bas à droite, le seul bouton qui valide, rouge puisqu'il détruit. Le focus va à la croix, pas au bouton qui supprime.
  */
  const props = defineProps({
    show: { type: Boolean, required: true },
    name: { type: String, required: true },
    busy: { type: Boolean, default: false },
  })
  const emit = defineEmits(['close', 'confirm'])

  const { t } = useI18n()
  const panel = ref(null)
  const close = () => emit('close')
  useDialogFocus(computed(() => props.show), panel, close)
</script>

<template>
  <div v-if="show" class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="carrousel-delete-title" data-testid="carrousel-delete-modal">
    <div class="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm" data-testid="carrousel-delete-backdrop" @click="close"></div>

    <div ref="panel" class="relative w-full max-w-md flex flex-col bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-left">
      <div class="h-1.5 bg-gradient-to-r from-red-400 to-red-600 shrink-0"></div>

      <div class="p-6 space-y-4">
        <div class="flex items-start justify-between gap-4">
          <h3 id="carrousel-delete-title" class="!m-0 break-words text-lg font-bold text-slate-800 dark:text-slate-100">{{ t('Carrousel.Page.DeleteTitle', { name }) }}</h3>
          <ModalCloseButton @click="close" />
        </div>

        <p class="!m-0 text-sm text-slate-700 dark:text-slate-300">{{ t('Carrousel.Page.DeleteText') }}</p>

        <div class="flex items-center justify-end">
          <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--red" :disabled="busy" data-testid="carrousel-delete-confirm" @click="emit('confirm')">
            <v-icon name="fa-trash-alt" aria-hidden="true" />{{ t('Carrousel.Page.DeleteConfirm') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
