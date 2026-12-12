<script setup>
  import AnimStartPanel from '@/components/anim/AnimStartPanel.vue'
  import RewardsGridList from '@/components/anim/RewardsGridList.vue'
  // « Votre grille » de la Grille des lots : le panneau est celui de toutes les activités d'Animation (voir AnimStartPanel). Avec un compte et un
  // personnage, la grille liste ici TOUTES ses grilles au lieu de n'en proposer qu'une.
</script>

<template>
  <AnimStartPanel kind="rewards">
    <template #mine="{ list, character, error, retry }">
      <RewardsGridList :grids="list" :character="character" :error="error" @retry="retry" />
    </template>
  </AnimStartPanel>
</template>
