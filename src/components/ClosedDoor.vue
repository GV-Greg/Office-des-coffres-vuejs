<script setup>
  /*
    La page demandée n'a pas pu être chargée à l'arrivée : il n'y aurait rien à l'écran.
    Rendue par App.vue à la place de la page, sans changer l'adresse : « Recharger » retente
    exactement la page voulue. Importée directement, jamais à la demande : elle doit s'afficher
    quand les fichiers ne se chargent plus.
  */
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import SelectorMenu from '@/components/SelectorMenu.vue'
  import logoVertical from '@/assets/logo/logo-vertical.svg'

  const { t } = useI18n()
  const router = useRouter()

  const reload = () => window.location.reload()
  // Le portail est embarqué dans le programme : il s'ouvre même quand plus rien ne se charge.
  const goToEntrance = () => router.push({ name: 'welcome' })
</script>

<template>
  <div class="relative">
    <div class="absolute top-4 right-4">
      <SelectorMenu />
    </div>

    <div class="flex flex-col items-center px-4 pt-16 tablet:pt-24 pb-16">
      <div class="max-w-2xl w-full space-y-6 text-center">
        <img :src="logoVertical" :alt="t('Common.SiteName')" class="mx-auto h-40 tablet:h-48 w-auto">

        <h1>{{ t('ClosedDoor.Title') }}</h1>

        <p class="italic max-w-xl mx-auto">{{ t('ClosedDoor.Lead') }}</p>

        <p class="text-sm text-slate-700 dark:text-slate-300 max-w-xl mx-auto">
          {{ t('ClosedDoor.Hint') }}
        </p>

        <div class="flex flex-wrap justify-center gap-4 pt-2">
          <button type="button" class="odc-btn odc-btn--soft odc--violet" data-testid="closed-door-reload" @click="reload">
            <v-icon name="fa-sync-alt" aria-hidden="true" />
            {{ t('ClosedDoor.Reload') }}
          </button>
          <button type="button" class="odc-btn odc-btn--soft odc--slate" @click="goToEntrance">
            <v-icon name="fa-reply" aria-hidden="true" />
            {{ t('ClosedDoor.Back') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
