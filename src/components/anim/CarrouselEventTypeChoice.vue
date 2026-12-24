<script setup>
  import { useI18n } from 'vue-i18n'
  import { EVENT_TYPE_ICONS } from '@/components/anim/carrouselEventIcons'

  /*
    Le premier choix d'une épreuve : son type. Une carte par type ouvert, dans un groupe de boutons radio (le clavier passe de l'un à
    l'autre avec les flèches). La liste des types vient de la page ; aucune règle ici.
  */
  defineProps({
    types: { type: Array, required: true }, // clés des types ouverts, dans l'ordre d'affichage
    modelValue: { type: String, default: '' },
  })
  defineEmits(['update:modelValue'])
  const { t } = useI18n()
</script>

<template>
  <fieldset class="!m-0 !border-0 !p-0" data-testid="carrousel-type-choice">
    <legend class="mb-2 p-0 text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Event.TypeQuestion') }}</legend>
    <div class="grid gap-3 tablet:grid-cols-2">
      <label v-for="key in types" :key="key" class="relative block cursor-pointer" :data-testid="`carrousel-type-${key}`">
        <input type="radio" name="carrousel-event-type" class="peer sr-only" :value="key" :checked="modelValue === key" @change="$emit('update:modelValue', key)">
        <span
          class="flex h-full items-start gap-3 rounded-xl border-[3px] p-2 transition-shadow motion-reduce:transition-none hover:shadow-[0_0_0_3px_rgba(251,191,36,.4)] peer-focus-visible:[outline:2px_solid_var(--odc-focus-outer)] peer-focus-visible:[outline-offset:2px] peer-focus-visible:[box-shadow:0_0_0_2px_var(--odc-focus-inner)]"
          :class="modelValue === key ? 'border-teal-600 bg-teal-50' : 'border-slate-300 bg-white'"
        >
          <span class="inline-grid h-14 w-14 flex-none place-items-center rounded-lg border border-teal-600 bg-slate-800 text-teal-300 dark:text-teal-300 shadow-inner" aria-hidden="true">
            <v-icon :name="EVENT_TYPE_ICONS[key]" scale="2.4" />
          </span>
          <span class="block flex-1">
            <span class="block text-lg font-extrabold text-slate-800 dark:text-slate-800">{{ t(`Carrousel.Event.Types.${key}.Name`) }}</span>
            <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t(`Carrousel.Event.Types.${key}.Summary`) }}</span>
          </span>
          <span class="grid h-6 w-6 flex-none place-items-center rounded-full bg-teal-700 text-white dark:text-white" :class="modelValue === key ? '' : 'invisible'" aria-hidden="true">
            <v-icon name="fa-check" scale="0.8" />
          </span>
        </span>
      </label>
    </div>
  </fieldset>
</template>
