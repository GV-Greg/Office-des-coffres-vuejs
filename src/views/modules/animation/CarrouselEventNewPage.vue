<script setup>
  import { ref, computed, watch, nextTick } from 'vue'
  import { useRoute, RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage } from '@/stores/mandateStore'
  import useCarrousel from '@/use/useCarrousel'
  import CarrouselHero from '@/components/anim/CarrouselHero.vue'
  import CarrouselSteps from '@/components/anim/CarrouselSteps.vue'
  import CarrouselEventTypeChoice from '@/components/anim/CarrouselEventTypeChoice.vue'
  import { EVENT_TYPE_ICONS } from '@/components/anim/carrouselEventIcons'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    « Ajouter une épreuve » à une compétition : une page à part, avec la frise des étapes. Après le choix du type, sa fiche et
    « Confirmer », qui mène à l'étape des options : elle n'annonce encore que l'arrivée des réglages, et rien n'est enregistré. On revient
    au type par la frise, le choix est gardé.
    Textes hors-jeu : à partir d'ici, on parle à l'organisateur.
    ⚠️ Aucune règle ici : les types ouverts viennent de `useCarrousel`, la compétition de la liste du personnage actif.
  */
  const { t, locale } = useI18n()
  const route = useRoute()
  const authStore = useAuthStore()
  const api = useCarrousel()

  const character = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter : null))
  const competition = ref(null)
  const types = ref([])
  const chosen = ref('')
  const step = ref(0) // 0 : le type ; 1 : les options
  const optionsTitle = ref(null)
  const loading = ref(false)
  const error = ref('')

  // L'étape change sur place : le focus suit, sur le titre de l'étape ouverte.
  async function confirm() {
    step.value = 1
    await nextTick()
    optionsTitle.value?.focus()
  }
  let turn = 0 // changement de personnage ou de compétition en cours de lecture : la réponse précédente est ignorée

  async function load() {
    const current = ++turn
    competition.value = null
    types.value = []
    chosen.value = ''
    step.value = 0
    error.value = ''
    loading.value = !!character.value
    if (!character.value) return
    try {
      const [list, open] = await Promise.all([api.list(character.value.id), api.eventTypes()])
      if (current !== turn) return
      competition.value = list.find(c => String(c.id) === String(route.params.id)) ?? null
      types.value = open
    } catch (e) {
      if (current !== turn) return
      error.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    }
    loading.value = false
  }

  const isClosed = computed(() => competition.value?.status === 'closed')
  const back = computed(() => (competition.value
    ? { name: 'animation-carrousel-competition', params: { id: competition.value.id } }
    : { name: 'animation-carrousel' }))
  const steps = computed(() => ['Type', 'Options', 'Rules'].map(key => ({ key, label: t(`Carrousel.Steps.${key}`) })))
  // Une icône simple par ligne de la fiche, décorative : le libellé reste écrit à côté.
  const SHEET = [
    { key: 'Gesture', icon: 'fa-sync-alt' },
    { key: 'Counts', icon: 'fa-bullseye' },
    { key: 'Winner', icon: 'fa-trophy' },
    { key: 'Competitors', icon: 'fa-users' },
  ]

  watch([() => character.value?.id, () => route.params.id], load, { immediate: true })
</script>

<template>
  <div class="w-full text-slate-800 dark:text-slate-800">
    <CarrouselHero compact :title="t('Carrousel.Event.Title')" :subtitle="competition?.name ?? ''" title-testid="carrousel-event-title" class="mb-3">
      <template #back>
        <RouterLink :to="back" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" data-testid="carrousel-event-back">
          <v-icon name="fa-reply" aria-hidden="true" />{{ t('Carrousel.Form.Back') }}
        </RouterLink>
      </template>
    </CarrouselHero>

    <ChestLoader :loading="loading" :error="error" accent="teal" error-testid="carrousel-event-error" @retry="load">
      <span v-if="!character" class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-event-no-character">{{ t('Carrousel.Event.NoCharacter') }}</span>
      <span v-else-if="!competition" class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-event-not-yours">{{ t('Carrousel.Page.NotYours', { character: character.pseudo }) }}</span>
      <span v-else-if="isClosed" class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-event-closed">{{ t('Carrousel.Event.Closed') }}</span>
      <span v-else-if="!types.length" class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-event-none">{{ t('Carrousel.Event.NoType') }}</span>

      <!-- Deux colonnes : la frise et les types à gauche, la fiche du type choisi à droite. La page tient à l'écran avec le menu du bas. -->
      <div v-else class="grid items-start gap-3 desktop:grid-cols-2">
        <section class="rounded-xl border border-slate-300 bg-white px-5 py-2 desktop:col-start-1 desktop:row-start-1">
          <CarrouselSteps :steps="steps" :current="step" :completed="step === 0 && !!chosen" @select="step = 0" />
        </section>

        <section v-if="step === 0" class="rounded-xl border border-slate-300 bg-white px-4 py-3 desktop:col-start-1 desktop:row-start-2">
          <CarrouselEventTypeChoice v-model="chosen" :types="types" />
        </section>
        <section v-else class="rounded-xl border border-slate-300 bg-white px-4 py-3 desktop:col-start-1 desktop:row-start-2" data-testid="carrousel-options">
          <h2 ref="optionsTitle" tabindex="-1" class="!mt-0 !mb-2 text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Steps.Options') }}</h2>
          <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t('Carrousel.Event.SettingsSoon') }}</span>
        </section>

        <!-- La fiche, au niveau du conteneur des types, glisse depuis la droite à chaque choix ; `overflow-hidden` évite une barre de
             défilement pendant le mouvement. -->
        <div class="overflow-hidden desktop:col-start-2 desktop:row-start-2">
          <!-- Une seule annonce courte par choix ; la fiche elle-même se lit ensuite. -->
          <span role="status" class="sr-only" data-testid="carrousel-sheet-status">{{ chosen ? t('Carrousel.Event.SheetShown', { type: t(`Carrousel.Event.Types.${chosen}.Name`) }) : '' }}</span>

          <!-- La fiche et son bouton glissent ensemble ; la fiche quittée est cachée aussitôt, pour ne pas pousser la nouvelle. -->
          <Transition enter-active-class="transition duration-200 ease-out motion-reduce:transition-none" enter-from-class="translate-x-full opacity-0" leave-active-class="hidden">
            <div v-if="chosen" :key="chosen">
            <section class="rounded-xl border border-slate-300 bg-white px-4 py-3" data-testid="carrousel-type-sheet">
              <div class="mb-3 flex items-center justify-center gap-3">
                <span class="inline-grid h-11 w-11 flex-none place-items-center rounded-lg border border-teal-600 bg-slate-800 text-teal-300 dark:text-teal-300 shadow-inner" aria-hidden="true">
                  <v-icon :name="EVENT_TYPE_ICONS[chosen]" scale="1.9" />
                </span>
                <h2 class="!m-0 text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t(`Carrousel.Event.Types.${chosen}.Name`) }}</h2>
              </div>
              <dl class="!m-0 grid gap-x-6 gap-y-2 tablet:grid-cols-[auto_1fr]">
                <template v-for="row in SHEET" :key="row.key">
                  <dt class="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-700">
                    <v-icon :name="row.icon" class="flex-none text-teal-700" aria-hidden="true" />{{ t(`Carrousel.Event.Sheet.${row.key}`) }}
                  </dt>
                  <dd class="m-0">{{ t(`Carrousel.Event.Types.${chosen}.${row.key}`) }}</dd>
                </template>
              </dl>
            </section>
              <div v-if="step === 0" class="mt-3 flex justify-center pb-2">
                <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="carrousel-type-confirm" @click="confirm">
                  <v-icon name="fa-check" aria-hidden="true" />{{ t('Carrousel.Event.Confirm') }}
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </ChestLoader>
  </div>
</template>
