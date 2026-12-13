<script setup>
  import { useI18n } from 'vue-i18n'
  import NavMenu from '@/components/NavMenu.vue'

  const { t } = useI18n()
</script>

<template>
  <div class="page-card">
    <div class="overflow-y-auto flex flex-col flex-grow">
      <!-- Le bleu est la couleur de « Compagnie » (Greg, 13/12/2026) : l'Accueil est passé à l'orange. -->
      <h1 class="page-title text-blue-800">{{ t('Company.Title') }}</h1>
    </div>
    <NavMenu />
  </div>
</template>