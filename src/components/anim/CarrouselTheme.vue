<script setup>
  import { useI18n } from 'vue-i18n'

  /*
    Un thème de réglages replié : un titre de section avec un chevron, le nombre de réglages et « modifié » en toutes lettres.
    Replié, son contenu sort de la tabulation (`v-show`). Un seul thème ouvert à la fois : c'est le parent qui le tient.
  */
  defineProps({
    name: { type: String, required: true },
    title: { type: String, required: true },
    count: { type: Number, required: true },
    modified: { type: Boolean, default: false },
    open: { type: Boolean, default: false },
  })
  defineEmits(['toggle'])
  const { t } = useI18n()
</script>

<template>
  <section class="rounded-xl border border-slate-300 bg-white px-4 py-1" :data-testid="`carrousel-theme-${name}`">
    <h3 class="!m-0 text-base">
      <button type="button" class="flex w-full items-center gap-2 py-1 text-left font-extrabold text-teal-800 dark:text-teal-800" :aria-expanded="open ? 'true' : 'false'" :aria-controls="`carrousel-theme-${name}-body`" :data-testid="`carrousel-theme-${name}-toggle`" @click="$emit('toggle')">
        <v-icon :name="open ? 'fa-chevron-down' : 'fa-chevron-right'" class="flex-none" scale="0.8" aria-hidden="true" />
        <span class="flex-1">{{ title }}</span>
        <span class="text-xs font-normal text-slate-700 dark:text-slate-700">{{ t('Carrousel.Options.Count', { n: count }, count) }}</span>
        <span v-if="modified" class="rounded-full bg-yellow-100 px-2 text-xs font-bold text-yellow-900 dark:text-yellow-900" data-testid="carrousel-theme-modified">{{ t('Carrousel.Options.Modified') }}</span>
      </button>
    </h3>
    <div v-show="open" :id="`carrousel-theme-${name}-body`" class="divide-y divide-teal-200/30">
      <slot />
    </div>
  </section>
</template>
