<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import useNavigationLoading from '@/use/useNavigationLoading'
import useMaintenance from '@/use/useMaintenance'
import { accentOf } from '@/modules/moduleAccents'
import { portalColor } from '@/modules/navigationPortal'
import GateIllustration from '@/components/loading/GateIllustration.vue'

/*
  Écran plein GLOBAL : le portique d'un changement de module, ou un envoi à l'API. Quand, quelle phrase et quelle couleur :
  modules/navigationPortal.js. Le coffre est réservé au chargement INTERNE d'une page (ChestLoader).
  Envoi : le parchemin du greffe, à la couleur du module où l'on est, se dévoile de haut en bas (une fois). Mouvement fini (charte §8).
*/
const { t } = useI18n()
const { isNavigationLoading, navigationContext, navigationAccent, currentModule } = useNavigationLoading()
// Vérification de démarrage du mode maintenance : elle couvre l'arrivée sur le site, avec le portique de la page demandée — celui que
// la première navigation du routeur a déjà posé.
const { isChecking } = useMaintenance()

const PHRASES = { room: 'Common.LoadingRoom', entry: 'Common.LoadingOffice', hall: 'Common.LoadingHall', api: 'Common.LoadingApi' }
const isApi = computed(() => !isChecking.value && navigationContext.value === 'api')
const loadingText = computed(() => t(PHRASES[navigationContext.value] ?? PHRASES.entry))
const scrollVars = computed(() => {
  const { tint, rgb, face } = accentOf(portalColor(currentModule.value))
  return { '--greffe-ink': face, '--greffe-ink-dark': tint, '--greffe-rgb': rgb }
})
</script>

<template>
  <Transition name="loading-fade">
    <div
      v-if="isNavigationLoading || isChecking"
      class="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-slate-200/95 dark:bg-slate-800/95 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <v-icon
        v-if="isApi"
        name="gi-scroll-unfurled"
        scale="6"
        class="greffe-in"
        :style="scrollVars"
        aria-hidden="true"
      />
      <GateIllustration v-else :accent="navigationAccent" />
      <p class="text-slate-800 dark:text-slate-200 text-lg font-medium italic">
        {{ loadingText }}
      </p>
    </div>
  </Transition>
</template>

<style scoped>
/* Il paraît d'un coup (150 ms au moins à l'écran : un fondu d'entrée les mangerait) et se retire en fondu. */
.loading-fade-leave-active {
  transition: opacity 150ms ease;
}
.loading-fade-leave-to {
  opacity: 0;
}

/* Le parchemin se dévoile de haut en bas, une fois, puis il reste. */
.greffe-in { color: var(--greffe-ink); filter: drop-shadow(0 0 12px rgba(var(--greffe-rgb), 0.5)); animation: greffe-in 1.1s ease-out 0.15s 1 both; }
@keyframes greffe-in {
  from { clip-path: inset(0 0 100% 0); }
  to { clip-path: inset(0); }
}
</style>

<!-- Hors `scoped`, comme GateIllustration : la teinte claire en thème sombre. -->
<style>
.dark .greffe-in { color: var(--greffe-ink-dark); }
</style>
