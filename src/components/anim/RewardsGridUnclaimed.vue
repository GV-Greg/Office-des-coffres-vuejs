<script setup>
  import { computed } from 'vue'
  import useAnimKind from '@/use/useAnimKind'

  /*
    La liste des lots non attribués d'une grille SANS COMPTE close après son tirage (page publique) : la clôture est définitive, donc le serveur
    envoie le nom de tous les lots. Une grille avec compte, rouvrable, ne reçoit jamais ces noms (elle n'affiche rien ici). ⚠️ Aucune règle ici :
    la liste ne montre que ce que l'API envoie, et `RewardsGridPublicView` ne la place que pour ce cas.
  */
  const props = defineProps({
    grid: { type: Object, required: true },
    bare: { type: Boolean, default: false }, // sans cadre ni fond blanc : la page publique laisse la liste sur le fond de la page
  })
  const { kt, t } = useAnimKind('rewards')

  const unclaimed = computed(() => (props.grid.lots ?? []).filter(l => !l.player && l.name).sort((a, b) => a.place - b.place))
</script>

<template>
  <section v-if="unclaimed.length" :class="bare ? 'p-4' : 'rounded-xl border border-slate-300 bg-white p-4'" data-testid="grid-unclaimed-section">
    <h3 class="!mt-0 mb-2 flex items-center gap-2 text-base font-bold text-slate-800 dark:text-slate-800">
      {{ kt('Public.UnclaimedTitle') }}
      <span class="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-bold text-white dark:text-white" data-testid="unclaimed-count">{{ unclaimed.length }}</span>
    </h3>
    <p class="mb-2 text-sm italic text-slate-700 dark:text-slate-700">{{ kt('Public.UnclaimedIntro') }}</p>
    <ul class="m-0 p-0 list-none" data-testid="unclaimed-list">
      <li v-for="lot in unclaimed" :key="`unclaimed-${lot.id}`" class="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span class="shrink-0 rounded-full border border-slate-500 bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 dark:text-slate-800">{{ t('Animation.Grid.Cell', { n: lot.place }) }}</span>
        <span class="min-w-0 flex-1 text-slate-800 dark:text-slate-800"><strong>{{ lot.name }}</strong></span>
      </li>
    </ul>
  </section>
</template>
