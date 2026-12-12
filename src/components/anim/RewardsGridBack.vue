<script setup>
  import { RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  // « Retour » vers l'accueil de la Grille des lots, où est la liste : ardoise, à gauche de l'encadré du titre (charte §6.7).
  const { t } = useI18n()
</script>

<template>
  <RouterLink :to="{ name: 'animation-rewards' }" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" data-testid="grid-back">
    <v-icon name="fa-reply" aria-hidden="true" />{{ t('Animation.Grid.Back') }}
  </RouterLink>
</template>
