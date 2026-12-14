<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import useNavigationLoading from '@/use/useNavigationLoading'
import useMaintenance from '@/use/useMaintenance'
import GateIllustration from '@/components/loading/GateIllustration.vue'

/*
  Overlay GLOBAL : un changement de page ou un envoi à l'API. Mise en scène (maquette validée) : on ENTRE dans la salle — le portique aux torches surgit dans une lueur à la
  couleur du module (neutre hors module) ; le coffre est réservé au chargement INTERNE d'une page (ChestLoader).
  Envoi : le parchemin et la plume du greffe apparaissent de haut en bas (une fois). Mouvement fini (charte §8) : le portique surgit, la lueur pulse deux fois puis reste fixe.
*/
const { t } = useI18n()
const { isNavigationLoading, navigationContext, navigationAccent } = useNavigationLoading()
// Vérification de démarrage du mode maintenance : même écran que l'entrée dans une salle, sans délai (voir maintenanceProbe.js).
const { isChecking } = useMaintenance()

// Pendant la vérification de démarrage, le loader est TOUJOURS celui de l'Office (halo orange), jamais la couleur du module de la page d'arrivée ni le parchemin d'un envoi.
const isApi = computed(() => !isChecking.value && navigationContext.value === 'api')
// On entre dans l'Office : vérification de démarrage, ou arrivée sur l'Accueil (contexte 'entry').
const isOffice = computed(() => isChecking.value || navigationContext.value === 'entry')
// Couleur : orange, celle de l'Accueil (charte, 13/12/2026), quand on entre dans l'Office (Greg, 14/12/2026) ; celle du module quand
// on ouvre la salle d'un module (contexte 'chest') ; violet, la couleur de Mon bureau, pour le reste (navigation générale, envoi à
// l'API). Le violet venait de ce que l'ambre d'avant était trop proche de l'or d'Économie, passée depuis au jaune.
const accent = computed(() => {
  if (isOffice.value) return 'orange'
  return navigationContext.value === 'chest' ? navigationAccent.value : 'violet'
})
// À l'arrivée sur le site ou sur l'Accueil on entre dans l'Office ; ensuite, de salle en salle.
const loadingText = computed(() => {
  if (isOffice.value) return t('Common.LoadingOffice')
  return t(isApi.value ? 'Common.LoadingApi' : 'Common.LoadingRoom')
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
        class="greffe-in text-violet-600 dark:text-violet-400 drop-shadow-[0_0_12px_rgba(167,139,250,0.5)]"
        aria-hidden="true"
      />
      <GateIllustration v-else :accent="accent" />
      <p class="text-slate-800 dark:text-slate-200 text-lg font-medium italic">
        {{ loadingText }}
      </p>
    </div>
  </Transition>
</template>

<style scoped>
.loading-fade-enter-active,
.loading-fade-leave-active {
  transition: opacity 150ms ease;
}
.loading-fade-enter-from,
.loading-fade-leave-to {
  opacity: 0;
}

/* Le parchemin déroulé se dévoilent de haut en bas, une fois, puis restent. */
.greffe-in { animation: greffe-in 1.1s ease-out 0.15s 1 both; }
@keyframes greffe-in {
  from { clip-path: inset(0 0 100% 0); }
  to { clip-path: inset(0); }
}
</style>
