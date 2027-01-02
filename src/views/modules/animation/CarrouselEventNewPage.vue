<script setup>
  import { ref, computed, watch, nextTick } from 'vue'
  import { useRoute, RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { push } from 'notivue'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage } from '@/stores/mandateStore'
  import useCarrousel from '@/use/useCarrousel'
  import CarrouselHero from '@/components/anim/CarrouselHero.vue'
  import CarrouselSteps from '@/components/anim/CarrouselSteps.vue'
  import CarrouselEventTypeChoice from '@/components/anim/CarrouselEventTypeChoice.vue'
  import CarrouselOptionsForm from '@/components/anim/CarrouselOptionsForm.vue'
  import CarrouselRules from '@/components/anim/CarrouselRules.vue'
  import { EVENT_TYPE_ICONS } from '@/components/anim/carrouselEventIcons'
  import { missingForLaunch, startValues, themeOf } from '@/modules/carrouselOptions'
  import course from '@/modules/carrouselCourse'
  import { rulesBBcode } from '@/modules/carrouselBBcode'
  import { placeLines } from '@/modules/carrouselPlace'
  import ChestLoader from '@/components/loading/ChestLoader.vue'
  import AccessDenied from '@/components/loading/AccessDenied.vue'

  /*
    « Ajouter une épreuve » à une compétition : une page à part, avec la frise des étapes. Après le choix du type, sa fiche et
    « Confirmer », qui mène à l'étape des options, puis à la relecture du règlement. Un type sans description annonce encore l'arrivée
    de ses réglages. Rien n'est enregistré, ni au serveur ni dans le navigateur : les réglages vivent tant qu'on reste sur la page.
    Textes hors-jeu : à partir d'ici, on parle à l'organisateur.
    ⚠️ Les types ouverts viennent de `useCarrousel`, la compétition de la liste du personnage actif.
  */
  const DESCRIPTIONS = { course }

  const { t, locale } = useI18n()
  const route = useRoute()
  const authStore = useAuthStore()
  const api = useCarrousel()

  const character = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter : null))
  const competition = ref(null)
  const types = ref([])
  const chosen = ref('')
  const step = ref(0) // 0 : le type ; 1 : les options ; 2 : le règlement
  const stepBox = ref(null)
  const loading = ref(false)
  const error = ref('')

  const saved = ref({}) // valeurs saisies, par type
  const openTheme = ref(null)
  const copyState = ref('') // '' ou 'CopyFailed'

  const description = computed(() => DESCRIPTIONS[chosen.value] ?? null)
  const values = computed({
    get: () => saved.value[chosen.value] ?? (description.value ? startValues(description.value) : null),
    set: next => { saved.value = { ...saved.value, [chosen.value]: next } },
  })

  const settingLabel = key => t(`Carrousel.Options.${chosen.value}.${key}.Label`)
  const lines = computed(() => (description.value
    ? description.value.sentences(values.value).map(({ setting, code, params, n }) => {
      const key = `Carrousel.Options.${chosen.value}.Rules.${code}`
      return { id: setting, label: settingLabel(setting), text: n === undefined ? t(key, params) : t(key, params, n) }
    })
    : []))
  const eventName = ref('')
  const missing = computed(() => (description.value ? missingForLaunch(description.value, values.value) : []))

  // L'étape change sur place : le focus suit, sur le titre de l'étape ouverte.
  async function go(next) {
    step.value = next
    copyState.value = ''
    await nextTick()
    stepBox.value?.querySelector('[data-focus]')?.focus()
  }

  // Une ligne « à compléter » ramène au réglage, son thème ouvert.
  async function goTo(key) {
    openTheme.value = themeOf(description.value, key) ?? openTheme.value
    await go(1)
    await nextTick()
    stepBox.value?.querySelector(`#carrousel-opt-${key}`)?.focus()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(rulesBBcode({
        competition: competition.value.name,
        place: placeLines(competition.value.place, locale.value),
        host: character.value.pseudo,
        event: eventName.value.trim() || t(`Carrousel.Event.Types.${chosen.value}.Name`),
        sentences: lines.value.map(line => line.text),
        locale: locale.value,
      }))
      // Réussie : alerte en haut à droite (retouche de Greg). Refusée : le message reste dans la page.
      copyState.value = ''
      push.success(t('Carrousel.Options.Copied'))
    } catch {
      copyState.value = 'CopyFailed'
    }
  }

  let turn = 0 // changement de personnage ou de compétition en cours de lecture : la réponse précédente est ignorée

  async function load() {
    const current = ++turn
    competition.value = null
    types.value = []
    chosen.value = ''
    step.value = 0
    saved.value = {}
    openTheme.value = null
    eventName.value = ''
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
  const STEP_KEYS = ['Type', 'Options', 'Rules']
  const steps = computed(() => STEP_KEYS.map(key => ({ key, label: t(`Carrousel.Steps.${key}`) })))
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
      <AccessDenied v-else-if="isClosed" :message="t('Carrousel.Event.Closed')" testid="carrousel-event-closed" />
      <AccessDenied v-else-if="!types.length" :message="t('Carrousel.Event.NoType')" testid="carrousel-event-none" />

      <!-- Deux colonnes : la frise et l'étape à gauche ; à droite la fiche du type, puis le règlement en clair dès les options. -->
      <div v-else ref="stepBox" class="grid items-start gap-3 desktop:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section class="rounded-xl border border-slate-300 bg-white px-5 py-2 desktop:col-start-1 desktop:row-start-1">
          <CarrouselSteps :steps="steps" :current="step" :completed="step === 0 && !!chosen" @select="go(STEP_KEYS.indexOf($event))" />
        </section>

        <section v-if="step === 0" class="rounded-xl border border-slate-300 bg-white px-4 py-3 desktop:col-start-1 desktop:row-start-2">
          <CarrouselEventTypeChoice v-model="chosen" :types="types" />
        </section>

        <div v-else-if="step === 1 && description" class="desktop:col-start-1 desktop:row-start-2" data-testid="carrousel-options">
          <CarrouselOptionsForm v-model:values="values" v-model:event-name="eventName" v-model:open-theme="openTheme" :description="description">
            <template #actions>
              <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--teal" data-testid="carrousel-review" @click="go(2)">
                {{ t('Carrousel.Options.Review') }}<v-icon name="fa-arrow-right" aria-hidden="true" />
              </button>
            </template>
          </CarrouselOptionsForm>
        </div>

        <section v-else-if="step === 1" class="rounded-xl border border-slate-300 bg-white px-4 py-3 desktop:col-start-1 desktop:row-start-2" data-testid="carrousel-options">
          <h2 data-focus tabindex="-1" class="!mt-0 !mb-2 text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Steps.Options') }}</h2>
          <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t('Carrousel.Event.SettingsSoon') }}</span>
        </section>

        <!-- La relecture : rien ne s'y règle. -->
        <div v-else class="grid gap-3 desktop:contents" data-testid="carrousel-review-step">
          <section class="rounded-xl border border-slate-300 bg-white px-5 py-4 desktop:col-start-1 desktop:row-start-2">
            <h2 data-focus tabindex="-1" class="!mt-0 !mb-3 text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Options.Rules') }}</h2>
            <CarrouselRules :lines="lines" />
          </section>

          <section class="rounded-xl border border-slate-300 bg-white px-5 py-4 desktop:sticky desktop:top-3 desktop:col-start-2 desktop:row-start-2">
            <div class="mb-4 flex items-center justify-center gap-3">
              <span class="inline-grid h-11 w-11 flex-none place-items-center rounded-lg border border-teal-600 bg-slate-800 text-teal-300 dark:text-teal-300 shadow-inner" aria-hidden="true">
                <v-icon :name="EVENT_TYPE_ICONS[chosen]" scale="1.9" />
              </span>
              <div>
                <span class="block text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t(`Carrousel.Event.Types.${chosen}.Name`) }}</span>
                <span class="block text-sm text-slate-700 dark:text-slate-700">{{ competition.name }}</span>
              </div>
            </div>

            <div v-if="missing.length" class="mb-4 rounded-lg border border-yellow-500 bg-yellow-50 px-3 py-2" data-testid="carrousel-missing">
              <h3 class="!m-0 !mb-1 text-sm font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Options.Missing') }}</h3>
              <ul class="!m-0 !p-0 list-none">
                <li v-for="key in missing" :key="key">
                  <button type="button" class="text-sm font-bold text-teal-800 dark:text-teal-800 underline" :data-testid="`carrousel-missing-${key}`" @click="goTo(key)">{{ settingLabel(key) }}</button>
                </li>
              </ul>
            </div>

            <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t('Carrousel.Options.NotSaved') }}</span>

            <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
              <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" data-testid="carrousel-review-back" @click="go(1)">
                <v-icon name="fa-reply" aria-hidden="true" />{{ t('Carrousel.Options.Back') }}
              </button>
              <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="carrousel-copy" @click="copy">
                <v-icon name="gi-quill" aria-hidden="true" />{{ t('Carrousel.Options.Copy') }}
              </button>
            </div>
            <span role="status" class="mt-2 block text-right text-sm text-slate-700 dark:text-slate-700" data-testid="carrousel-copy-status">{{ copyState ? t(`Carrousel.Options.${copyState}`) : '' }}</span>
          </section>
        </div>

        <!-- Le règlement en clair, collant, qui s'écrit à mesure. -->
        <aside v-if="step === 1 && description" class="max-h-[70vh] overflow-y-auto rounded-xl border border-slate-300 bg-white px-4 py-3 desktop:sticky desktop:top-3 desktop:col-start-2 desktop:row-span-2 desktop:row-start-1" tabindex="0" :aria-label="t('Carrousel.Options.Rules')" data-testid="carrousel-rules-panel">
          <div class="mb-2 flex items-center gap-3">
            <span class="inline-grid h-11 w-11 flex-none place-items-center rounded-lg border border-teal-600 bg-slate-800 text-teal-300 dark:text-teal-300 shadow-inner" aria-hidden="true">
              <v-icon :name="EVENT_TYPE_ICONS[chosen]" scale="1.9" />
            </span>
            <div>
              <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t(`Carrousel.Event.Types.${chosen}.Name`) }}</span>
              <h2 class="!m-0 text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Options.Rules') }}</h2>
            </div>
          </div>
          <CarrouselRules :lines="lines" />
        </aside>

        <!-- La fiche, au niveau du conteneur des types, glisse depuis la droite à chaque choix ; `overflow-hidden` évite une barre de
             défilement pendant le mouvement. -->
        <div v-else-if="step !== 2" class="overflow-hidden desktop:col-start-2 desktop:row-start-2">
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
                <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="carrousel-type-confirm" @click="go(1)">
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
