<script setup>
  import ChestLoader from '@/components/loading/ChestLoader.vue'
  import useNavigationLoading from '@/use/useNavigationLoading'

  /*
    D'une page à l'autre dans le MÊME module : pas de portique. Si le code de la page demandée tarde (plus de 150 ms), le coffre du
    module prend la place du contenu ; menus et barre du haut restent. Ensuite, le coffre de la page elle-même attend ses données.
    La page quittée est seulement CACHÉE : si la navigation échoue, elle revient avec sa saisie.
  */
  defineOptions({ inheritAttrs: false }) // les classes de la page vont au conteneur du contenu
  defineProps({
    accent: { type: String, required: true },
    blockClass: { type: String, default: '' }, // fond clair du coffre, quand la page n'est pas une carte claire
  })
  const { innerRetry } = useNavigationLoading()
</script>

<template>
  <div v-show="!innerRetry" v-bind="$attrs"><slot /></div>
  <ChestLoader v-if="innerRetry" loading instant :accent="accent" :block-class="blockClass" data-testid="inner-page-loader" @retry="innerRetry" />
</template>
