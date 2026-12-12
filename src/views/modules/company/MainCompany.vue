<script setup>
  import { useI18n } from 'vue-i18n'
  import NavMenu from '@/components/NavMenu.vue'

  const { t } = useI18n()
</script>

<template>
  <div class="page-card">
    <div class="overflow-y-auto flex flex-col flex-grow">
      <!-- Module sans couleur au menu circulaire : le bleu des titres du site. -->
      <h1 class="page-title text-blue-800">{{ t('Company.Title') }}</h1>
    </div>
    <NavMenu />
  </div>
</template>