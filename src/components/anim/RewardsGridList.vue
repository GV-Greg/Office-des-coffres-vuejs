<script setup>
  import { computed } from 'vue'
  import { RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { formatFieldDate } from '@/modules/playerDates'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    Les grilles AVEC COMPTE du personnage actif, en cartes sur l'accueil de la Grille des lots. Chaque grille se gère sur sa page.
    La grille non close (il n'y en a qu'une) vient en tête et se distingue ; les autres gardent l'ordre du serveur (la plus récente d'abord).
    Le serveur n'envoie pas de date de création : la carte donne la date du dernier geste connu (tirage, clôture), rien avant le tirage.
    ⚠️ Aucune règle ici : « Créer une grille » s'efface tant qu'une grille court, et le serveur refuserait de toute façon.
  */
  const props = defineProps({
    grids: { type: Array, required: true },
    character: { type: Object, required: true },
    error: { type: String, default: '' },
  })
  const emit = defineEmits(['retry'])
  const { t, locale } = useI18n()

  const isOpen = grid => grid.status !== 'closed'
  const rows = computed(() => [...props.grids.filter(isOpen), ...props.grids.filter(g => !isOpen(g))])
  const hasOpen = computed(() => props.grids.some(isOpen))

  // La miniature : la vraie grille jusqu'à 12 cases de côté ; au-delà, réduite en gardant ses proportions (illisible sinon). Les cases réclamées y
  // sont claires, sur la vraie grille seulement : réduite, elle n'a plus les mêmes places.
  const MINI_LIMIT = 12
  const miniSize = grid => {
    const scale = Math.min(1, MINI_LIMIT / Math.max(grid.width, grid.height))
    return [grid.width, grid.height].map(side => Math.max(1, Math.round(side * scale)))
  }
  const miniCells = grid => {
    const [width, height] = miniSize(grid)
    const exact = width === grid.width && height === grid.height
    const claimed = exact ? new Set((grid.lots ?? []).filter(l => l.player).map(l => l.place)) : new Set()
    return Array.from({ length: width * height }, (_, i) => ({ n: i + 1, claimed: claimed.has(i + 1) }))
  }
  // La miniature tient dans un cadre plus haut que large (en px) : une grille carrée reste modeste, une grille étroite garde des cases lisibles.
  const MINI_BOX = { width: 104, height: 152 }
  const miniStyle = grid => {
    const [width, height] = miniSize(grid)
    const cell = Math.min(MINI_BOX.width / width, MINI_BOX.height / height)
    return { gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`, width: `${Math.round(cell * width)}px` }
  }
  // Les mêmes couleurs pour toutes les grilles : c'est la pastille qui dit l'état.
  const cellClass = cell => (cell.claimed ? 'border-teal-200 bg-teal-300' : 'border-teal-600 bg-slate-800')

  function eventLine(grid) {
    if (grid.status === 'closed') {
      return grid.closed_at ? t('Animation.Grid.ClosedOn', { date: formatFieldDate('grid_closed_at', grid.closed_at, locale.value) }) : ''
    }
    return grid.drawn_at ? t('Animation.Grid.DrawnOn', { date: formatFieldDate('grid_drawn_at', grid.drawn_at, locale.value) }) : ''
  }
</script>

<template>
  <div data-testid="grid-list">
    <!-- En panne : le coffre commun dit le message et propose « Réessayer » ; ni liste, ni bouton de création. -->
    <ChestLoader :loading="false" :error="error" accent="teal" error-testid="grid-list-error" @retry="emit('retry')">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="!my-0 text-sm text-slate-700 dark:text-slate-700" data-testid="grid-list-intro">{{ t('Animation.Grid.ListIntro', { character: character.pseudo }) }}</p>
        <RouterLink v-if="!hasOpen" :to="{ name: 'animation-rewards-new' }" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="grid-list-new">
          <v-icon name="fa-plus" aria-hidden="true" />{{ t('Animation.Grid.CreateTitle') }}
        </RouterLink>
      </div>

      <p v-if="!rows.length" class="!mb-0 mt-4 text-center text-sm italic text-slate-700 dark:text-slate-700" data-testid="grid-list-empty">{{ t('Animation.Grid.Empty') }}</p>

      <ul v-else class="!mb-0 mt-4 grid list-none gap-4 p-0 tablet:grid-cols-2 desktop:grid-cols-3">
        <li v-for="grid in rows" :key="grid.id" :data-open="isOpen(grid)" :data-testid="`grid-row-${grid.id}`">
          <!-- La carte : la grille en miniature, à ses dimensions, sur le fond sombre de l'encadré de tête ; à côté, de quoi la reconnaître et la gérer. -->
          <article
            class="flex h-full overflow-hidden rounded-xl bg-white shadow-md motion-safe:transition-shadow hover:shadow-lg"
            :class="isOpen(grid) ? 'border-2 border-teal-700' : 'border border-slate-300'"
          >
            <div
              class="flex w-32 shrink-0 items-center justify-center bg-slate-900 p-3"
              :style="{ backgroundImage: 'radial-gradient(ellipse at 50% 50%, rgba(13,148,136,.45), transparent 75%)' }"
              aria-hidden="true"
              data-testid="grid-row-board"
            >
              <div class="grid gap-0.5" :style="miniStyle(grid)">
                <span v-for="cell in miniCells(grid)" :key="cell.n" class="aspect-square rounded-[2px] border" :class="cellClass(cell)"></span>
              </div>
            </div>

            <div class="flex min-w-0 flex-1 flex-col items-start p-4">
              <h4 class="!m-0 w-full break-words text-lg font-extrabold leading-tight text-slate-900 dark:text-slate-900" data-testid="grid-row-name">{{ grid.name }}</h4>
              <span
                class="mt-2 rounded-full px-2.5 py-0.5 text-xs font-bold"
                :class="isOpen(grid) ? 'bg-teal-800 text-white dark:text-white' : 'bg-slate-200 text-slate-800 dark:text-slate-800'"
                data-testid="grid-row-status"
              >{{ t(`Animation.GridStatus.${grid.status}`) }}</span>
              <!-- Des `span` et non des `p` : la règle globale des paragraphes en thème sombre rendrait ce texte invisible sur la carte claire. -->
              <span class="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-800" data-testid="grid-row-size">{{ grid.width }} × {{ grid.height }}</span>
              <span v-if="eventLine(grid)" class="text-sm text-slate-700 dark:text-slate-700" data-testid="grid-row-date">{{ eventLine(grid) }}</span>
              <span class="flex-1" aria-hidden="true"></span>
              <RouterLink
                :to="{ name: 'animation-rewards-grid', params: { id: grid.id } }"
                class="odc-btn odc-btn--soft odc-btn--sm odc--teal mt-3 self-end"
                :aria-label="t('Animation.Grid.ManageLabel', { name: grid.name })"
                :data-testid="`grid-manage-${grid.id}`"
              >
                <v-icon name="gi-entry-door" aria-hidden="true" />{{ t('Animation.Grid.Manage') }}
              </RouterLink>
            </div>
          </article>
        </li>
      </ul>
    </ChestLoader>
  </div>
</template>
