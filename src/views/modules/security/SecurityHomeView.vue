<script setup>
  import { computed, inject, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import ModuleHomeCards from '@/components/ModuleHomeCards.vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    Page principale du module Sécurité (Greg, 15/12/2026) : une carte par page que le personnage peut ouvrir. Les droits sont ceux du menu
    de gauche, lus une seule fois par MainSecurity et passés ici par `provide` ; une carte absente n'est pas annoncée.
  */
  const { t } = useI18n()
  const canOpenCustoms = inject('securityCanOpenCustoms', ref(false))
  const canOpenTable = inject('securityCanOpenTable', ref(false))
  const ready = inject('securityAccessReady', ref(true))

  const items = computed(() => [
    { key: 'guet', title: t('Security.EntriesExits'), description: t('SecurityHome.Cards.guet'), to: { name: 'security-guet' }, icon: 'gi-chest', open: true },
    { key: 'customs', title: t('SecurityCustoms.Link'), description: t('SecurityHome.Cards.customs'), to: { name: 'security-customs' }, icon: 'gi-chest', open: canOpenCustoms.value },
    { key: 'table', title: t('SecurityCustomsTable.Link'), description: t('SecurityHome.Cards.table'), to: { name: 'security-customs-table' }, icon: 'gi-chest', open: canOpenTable.value },
  ].filter(item => item.open))
</script>

<template>
  <div class="w-full max-w-6xl mx-auto">
    <header class="text-center mb-6">
      <h1 class="page-title title-secu !mb-1" data-testid="security-home-title">{{ t('SecurityHome.Title') }}</h1>
      <div class="flex items-center justify-center gap-3 text-rose-700 dark:text-rose-700" aria-hidden="true">
        <span class="h-px w-16 bg-rose-700/40"></span>
        <v-icon name="gi-swords-emblem" scale="1.4" />
        <span class="h-px w-16 bg-rose-700/40"></span>
      </div>
      <p class="!mt-1 !mb-0 text-base tablet:text-lg italic leading-relaxed text-slate-600 dark:text-slate-600" data-testid="security-home-intro">{{ t('SecurityHome.Intro') }}</p>
    </header>

    <ChestLoader :loading="!ready" accent="rose" illustration="gate">
      <ModuleHomeCards :items="items" accent="rose" :heading-level="2" testid="security-cards" />
    </ChestLoader>
  </div>
</template>
