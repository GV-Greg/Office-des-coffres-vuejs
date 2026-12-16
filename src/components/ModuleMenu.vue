<script setup>
  import { ref, watch, onBeforeUnmount } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { timing } from '@/modules/chestTiming'

  /*
    Menu de gauche d'un module (Greg, 15/12/2026) : tant que les droits ne sont pas connus, aucun lien ; un cadenas à la couleur du
    module, sans texte, tient la place dans un conteneur gris de la hauteur du menu. Les liens arrivent COMPLETS, en une fois.
      `ready`     : TOUTES les requêtes dont dépend un lien ont fini, succès ou échec.
      `minHeight` : hauteur du menu sans droit particulier, pour que la page ne saute pas.
      slot `title` : le titre du module, toujours visible.
    Au-delà de 10 s, le menu s'affiche avec les liens ouverts à tous ; un droit qui arrive ensuite ajoute son lien.
  */
  const props = defineProps({
    ready: { type: Boolean, required: true },
    minHeight: { type: String, required: true },
    iconClass: { type: String, required: true }, // classes LITTÉRALES : la couleur du module
    bar: { type: Boolean, default: false }, // une ligne d'onglets (Mon bureau) au lieu de la colonne de gauche
  })
  const { t } = useI18n()

  const gaveUp = ref(false)
  let timer = null
  watch(() => props.ready, (ready) => {
    clearTimeout(timer)
    gaveUp.value = false
    if (!ready) timer = setTimeout(() => { gaveUp.value = true }, timing.timeout)
  }, { immediate: true })
  onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="module-menu w-full" :class="{ 'laptop:w-52 laptop:shrink-0 flex flex-col justify-start': !bar }">
    <slot name="title" />
    <slot v-if="ready || gaveUp" />
    <div
      v-else
      class="menu-wait flex items-center justify-center rounded-xl bg-slate-200 dark:bg-slate-300"
      :class="{ 'mt-2': !bar }"
      :style="{ minHeight }"
      role="status"
      data-testid="module-menu-loader"
    >
      <v-icon name="gi-padlock" :scale="bar ? 1.4 : 2.4" :class="iconClass" aria-hidden="true" />
      <span class="sr-only">{{ t('Chest.Access') }}</span>
    </div>
  </div>
</template>

<style scoped>
  /* Rien ne se voit avant 150 ms (droits déjà là), mais la place est prise tout de suite. Fini, fixe en mouvement réduit (base.css). */
  .menu-wait { animation: menu-wait-in 0.2s ease-out 0.15s 1 both; }
  @keyframes menu-wait-in { from { opacity: 0; } to { opacity: 1; } }
</style>
