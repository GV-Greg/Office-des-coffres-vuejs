<script setup>
  import { useI18n } from 'vue-i18n'

  /*
    La frise des étapes de la création d'une épreuve. Une étape est faite (avant l'étape en cours), en cours, ou à venir. Seule une étape
    faite se clique : elle émet `select` avec sa clé. L'état est toujours écrit en toutes lettres, jamais porté par la seule couleur.
    Les noms des étapes viennent de la page ; le composant ne porte que les mots d'état.
  */
  const props = defineProps({
    steps: { type: Array, required: true }, // [{ key, label }]
    current: { type: Number, default: 0 },
    // Le choix de l'étape en cours est fait : elle se colore comme une étape faite (sans se cliquer), et le trait suivant aussi.
    completed: { type: Boolean, default: false },
  })
  defineEmits(['select'])
  const { t } = useI18n()

  const stateOf = index => (index < props.current ? 'done' : index === props.current ? 'current' : 'upcoming')
  const lookOf = index => (props.completed && index === props.current ? 'done' : stateOf(index))
  const reached = index => index <= props.current + (props.completed ? 1 : 0)
  // Classes littérales (jamais construites).
  const CIRCLE = {
    done: 'border-teal-700 bg-teal-700 text-white dark:text-white',
    current: 'border-teal-700 bg-white text-teal-800 dark:text-teal-800 ring-4 ring-teal-100',
    upcoming: 'border-slate-500 bg-white text-slate-600 dark:text-slate-600',
  }
  const NAME = {
    done: 'text-teal-800 dark:text-teal-800',
    current: 'text-teal-800 dark:text-teal-800',
    upcoming: 'text-slate-600 dark:text-slate-600',
  }
  const WORD = { done: 'Done', current: 'Current', upcoming: 'Upcoming' }
</script>

<template>
  <nav :aria-label="t('Carrousel.Steps.Label')" data-testid="carrousel-steps">
    <ol class="!m-0 !p-0 flex list-none items-center">
      <li v-for="(step, index) in steps" :key="step.key" class="flex items-center" :class="index ? 'flex-1' : ''" :aria-current="stateOf(index) === 'current' ? 'step' : undefined" :data-testid="`carrousel-step-${step.key}`">
        <!-- Le trait tient la place entre deux étapes, sans jamais se superposer à un cercle. Décoratif : le numéro et l'état écrit disent où l'on en est. -->
        <span v-if="index" class="mx-3 h-[3px] min-w-[1rem] flex-1 rounded-full" :class="reached(index) ? 'bg-teal-700' : 'bg-slate-300'" aria-hidden="true"></span>
        <component
          :is="stateOf(index) === 'done' ? 'button' : 'div'"
          :type="stateOf(index) === 'done' ? 'button' : undefined"
          class="flex items-center gap-2 rounded-lg p-1 text-left"
          :class="stateOf(index) === 'done' ? 'cursor-pointer hover:underline' : ''"
          @click="stateOf(index) === 'done' && $emit('select', step.key)"
        >
          <span class="grid h-8 w-8 flex-none place-items-center rounded-full border-2 text-sm font-extrabold" :class="CIRCLE[lookOf(index)]" aria-hidden="true">
            <v-icon v-if="lookOf(index) === 'done'" name="fa-check" />
            <template v-else>{{ index + 1 }}</template>
          </span>
          <span class="block leading-tight">
            <span class="block font-bold" :class="NAME[stateOf(index)]">{{ step.label }}</span>
            <span class="block text-xs text-slate-600 dark:text-slate-600">{{ t(`Carrousel.Steps.${WORD[lookOf(index)]}`) }}</span>
          </span>
        </component>
      </li>
    </ol>
  </nav>
</template>
