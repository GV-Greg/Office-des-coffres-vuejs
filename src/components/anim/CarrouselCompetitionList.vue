<script setup>
  import { computed } from 'vue'
  import { RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { formatFieldDate } from '@/modules/playerDates'
  import CarrouselVisual from '@/components/anim/CarrouselVisual.vue'

  /*
    Les compétitions du personnage actif, en cartes sur l'entrée du Carrousel. Les ouvertes viennent en tête (il peut y en avoir plusieurs) ;
    chacune se gère sur sa page. `canCreate` dit si le Carrousel est ouvert (l'interrupteur, lu par le cadre du module) : fermé, le bouton
    s'efface et une phrase le dit — les compétitions déjà créées restent gérables. ⚠️ Aucune règle ici : le serveur refuserait de toute façon.
  */
  const props = defineProps({
    competitions: { type: Array, required: true },
    character: { type: Object, required: true },
    canCreate: { type: Boolean, default: true },
  })
  const { t, locale } = useI18n()

  const isOpen = competition => competition.status !== 'closed'
  const rows = computed(() => [...props.competitions.filter(isOpen), ...props.competitions.filter(c => !isOpen(c))])

  const dateLine = competition => (competition.status === 'closed' && competition.closed_at
    ? t('Carrousel.List.ClosedOn', { date: formatFieldDate('competition_closed_at', competition.closed_at, locale.value) })
    : (competition.created_at ? t('Carrousel.List.CreatedOn', { date: formatFieldDate('competition_created_at', competition.created_at, locale.value) }) : ''))
</script>

<template>
  <div data-testid="carrousel-list">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <span class="text-sm text-slate-700 dark:text-slate-700" data-testid="carrousel-list-intro">{{ t('Carrousel.List.Intro', { character: character.pseudo }) }}</span>
      <RouterLink v-if="canCreate" :to="{ name: 'animation-carrousel-new' }" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="carrousel-list-new">
        <v-icon name="fa-plus" aria-hidden="true" />{{ t('Carrousel.List.Create') }}
      </RouterLink>
    </div>
    <span v-if="!canCreate" role="note" class="mt-3 block text-sm italic text-slate-700 dark:text-slate-700" data-testid="carrousel-list-closed">{{ t('Carrousel.List.CreateClosed') }}</span>

    <span v-if="!rows.length" class="mt-4 block text-center text-sm italic text-slate-700 dark:text-slate-700" data-testid="carrousel-list-empty">{{ t('Carrousel.List.Empty') }}</span>

    <ul v-else class="!mb-0 mt-4 grid list-none gap-4 p-0 tablet:grid-cols-2 desktop:grid-cols-3">
      <li v-for="competition in rows" :key="competition.id" :data-open="isOpen(competition)" :data-testid="`carrousel-row-${competition.id}`">
        <article class="flex h-full overflow-hidden rounded-xl bg-white shadow-md motion-safe:transition-shadow hover:shadow-lg" :class="isOpen(competition) ? 'border-2 border-teal-700' : 'border border-slate-300'">
          <div class="flex w-24 shrink-0 items-center justify-center bg-slate-900 p-3" :style="{ backgroundImage: 'radial-gradient(ellipse at 50% 50%, rgba(13,148,136,.45), transparent 75%)' }" aria-hidden="true">
            <CarrouselVisual size="title" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col items-start p-4">
            <h3 class="!m-0 w-full break-words text-lg font-extrabold leading-tight text-slate-900 dark:text-slate-900" data-testid="carrousel-row-name">{{ competition.name }}</h3>
            <span class="mt-2 rounded-full px-2.5 py-0.5 text-xs font-bold" :class="isOpen(competition) ? 'bg-teal-800 text-white dark:text-white' : 'bg-slate-200 text-slate-800 dark:text-slate-800'" data-testid="carrousel-row-status">{{ t(`Carrousel.Status.${competition.status}`) }}</span>
            <span v-if="dateLine(competition)" class="mt-3 text-sm text-slate-700 dark:text-slate-700" data-testid="carrousel-row-date">{{ dateLine(competition) }}</span>
            <span class="flex-1" aria-hidden="true"></span>
            <RouterLink
              :to="{ name: 'animation-carrousel-competition', params: { id: competition.id } }"
              class="odc-btn odc-btn--soft odc-btn--sm odc--teal mt-3 self-end"
              :aria-label="t('Carrousel.List.ManageLabel', { name: competition.name })"
              :data-testid="`carrousel-manage-${competition.id}`"
            >
              <v-icon name="gi-entry-door" aria-hidden="true" />{{ t('Carrousel.List.Manage') }}
            </RouterLink>
          </div>
        </article>
      </li>
    </ul>
  </div>
</template>
