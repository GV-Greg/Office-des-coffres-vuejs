<script setup>
  import CarrouselVisual from '@/components/anim/CarrouselVisual.vue'

  /*
    L'encadré de tête du Carrousel — le même sur ses quatre pages : le trophée à gauche du titre, la pastille d'état à droite, puis la ligne
    d'informations. Police blanche sur fond sombre, dans les deux thèmes. Analogue à RewardsGridHero, avec le trophée à la place de la
    mini-grille. ⚠️ Aucun texte lu ici : tous viennent par les props (ce composant est aussi déclaré dans `animHeroes.js`, hors des pages
    du Carrousel, là où ses textes ne sont pas chargés).
  */
  defineProps({
    title: { type: String, required: true },
    statusLabel: { type: String, default: '' },
    subtitle: { type: String, default: '' },
    closedNotice: { type: String, default: '' },
    titleTestid: { type: String, default: 'carrousel-title' },
    visualTestid: { type: String, default: 'carrousel-hero-visual' },
    statusTestid: { type: String, default: 'carrousel-status' },
    closedTestid: { type: String, default: 'carrousel-closed' },
    // Une seule ligne : « Retour », trophée, titre et sous-titre. Ni pastille d'état, ni avis, ni actions à droite.
    compact: { type: Boolean, default: false },
  })
</script>

<template>
  <header class="relative overflow-hidden rounded-2xl border border-teal-700 text-white dark:text-white bg-slate-900 shadow-lg" :class="compact ? 'px-4 py-3' : 'px-5 py-6 tablet:px-8 tablet:py-8'" :style="{ backgroundImage: 'radial-gradient(ellipse at 15% 50%, rgba(13,148,136,.5), transparent 60%)' }">
    <!-- Sur grand écran : « Retour », trophée et sous-titre à gauche, le titre au centre de la largeur, le tout sur une ligne. -->
    <div v-if="compact" class="grid items-center gap-x-4 gap-y-2 desktop:grid-cols-[1fr_auto_1fr]">
      <div class="flex min-w-0 items-center gap-4">
        <slot name="back" />
        <CarrouselVisual size="small" :data-testid="visualTestid" />
        <span v-if="subtitle" class="min-w-0 break-words text-2xl font-bold text-teal-200 dark:text-teal-200">{{ subtitle }}</span>
      </div>
      <h1 class="!m-0 page-title break-words text-white dark:text-white" :data-testid="titleTestid">{{ title }}</h1>
    </div>
    <!-- Avec des actions à droite ou un « Retour » à gauche (grand écran), le titre se centre dans la place qui reste. -->
    <div v-else class="flex flex-col items-center text-center" :class="[$slots.back ? 'desktop:pl-32' : '', $slots.default ? 'desktop:pr-[26rem]' : ($slots.back ? 'desktop:pr-32' : '')]">
      <div v-if="$slots.back" class="mb-4 self-start desktop:mb-0 desktop:absolute desktop:left-8 desktop:top-1/2 desktop:-translate-y-1/2"><slot name="back" /></div>
      <div class="flex flex-wrap items-center justify-center gap-3">
        <CarrouselVisual size="title" :data-testid="visualTestid" />
        <h1 class="!m-0 page-title break-words text-white dark:text-white" :data-testid="titleTestid">{{ title }}</h1>
        <span v-if="statusLabel" class="inline-block px-3 py-0.5 rounded-full border border-teal-300 bg-teal-900 text-teal-100 dark:text-teal-100 text-xs font-bold" :data-testid="statusTestid">{{ statusLabel }}</span>
      </div>
      <!-- Filet orné, comme les encadrés de Décode le code et de la Grille des lots : le dé d'Animation entre deux traits. -->
      <div class="my-3 flex w-full max-w-md items-center gap-3" aria-hidden="true" data-testid="carrousel-divider">
        <span class="h-px flex-1 bg-slate-500"></span>
        <v-icon name="gi-rolling-dice-cup" scale="1.3" class="text-teal-300" />
        <span class="h-px flex-1 bg-slate-500"></span>
      </div>
      <p v-if="subtitle" class="!m-0 text-sm text-slate-200 dark:text-slate-200">{{ subtitle }}</p>
      <p v-if="closedNotice" role="note" class="!mt-3 !mb-0 rounded border border-yellow-300 bg-yellow-900/60 px-3 py-1 text-sm font-semibold text-yellow-100 dark:text-yellow-100" :data-testid="closedTestid">{{ closedNotice }}</p>
      <!-- Les actions propres à l'écran : à droite de l'encadré sur grand écran, sous le titre en dessous. -->
      <div v-if="$slots.default" class="mt-4 flex flex-wrap items-center justify-center gap-3 desktop:mt-0 desktop:absolute desktop:right-8 desktop:top-1/2 desktop:-translate-y-1/2"><slot /></div>
    </div>
  </header>
</template>
