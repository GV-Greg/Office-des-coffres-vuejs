<script setup>
  import { ref, computed, watch } from 'vue'
  import { useRoute, useRouter, RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { push } from 'notivue'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage, apiFieldErrors } from '@/stores/mandateStore'
  import { formatFieldDate } from '@/modules/playerDates'
  import { placeLines } from '@/modules/carrouselPlace'
  import useCarrousel from '@/use/useCarrousel'
  import useNavigationLoading from '@/use/useNavigationLoading'
  import CarrouselHero from '@/components/anim/CarrouselHero.vue'
  import CarrouselBack from '@/components/anim/CarrouselBack.vue'
  import CarrouselCompetitionForm from '@/components/anim/CarrouselCompetitionForm.vue'
  import CarrouselDeleteModal from '@/components/anim/CarrouselDeleteModal.vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    « Gérer ma compétition » : UNE compétition du personnage actif, désignée par son identifiant dans l'adresse. Dans l'encadré : la page
    partagée, la copie de son lien, « Clore » ou « Rouvrir ». Dans la carte de présentation : le lieu, le décor, « Modifier » et, à côté,
    « Supprimer ». Il n'y a pas de lecture d'une compétition seule par son identifiant : la liste du personnage les renvoie
    complètes, la page y prend la sienne — celle d'un autre personnage n'y est donc pas.
    ⚠️ Aucune règle ici : le serveur juge, ses refus s'affichent tels quels.
  */
  const { t, locale } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const authStore = useAuthStore()
  const api = useCarrousel()
  const { trackApiCall } = useNavigationLoading()

  const character = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter : null))
  const competition = ref(null)
  const loading = ref(false)
  const error = ref('')
  const eventTypes = ref([]) // types d'épreuve ouverts : sans aucun, pas de bouton « Ajouter une épreuve »
  let turn = 0 // changement de personnage ou de compétition en cours de lecture : la réponse précédente est ignorée

  async function load() {
    const current = ++turn
    competition.value = null
    eventTypes.value = []
    error.value = ''
    editing.value = false
    loading.value = !!character.value
    if (!character.value) return
    try {
      const [list, open] = await Promise.all([api.list(character.value.id), api.eventTypes()])
      if (current !== turn) return
      competition.value = list.find(c => String(c.id) === String(route.params.id)) ?? null
      eventTypes.value = open
    } catch (e) {
      if (current !== turn) return
      error.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    }
    loading.value = false
  }

  const isClosed = computed(() => competition.value?.status === 'closed')
  const place = computed(() => placeLines(competition.value?.place, locale.value))
  const dateOf = (field, value) => (value ? formatFieldDate(field, value, locale.value) : '')

  // ── La page partagée et son lien ──
  const publicPath = computed(() => (competition.value ? router.resolve({ name: 'animation-carrousel-public', params: { slug: competition.value.slug } }).href : ''))
  const publicLink = computed(() => (publicPath.value ? `${window.location.origin}${publicPath.value}` : ''))
  // Copie réussie : message en haut à droite, comme les autres gestes de la page (retouche de Greg, 21/12/2026).
  // Copie refusée : le lien reste écrit dans la page, pour être lu et recopié à la main (un message qui s'efface ne le permet pas).
  const copyNotice = ref('')
  async function copyLink() {
    copyNotice.value = ''
    try {
      await navigator.clipboard.writeText(publicLink.value)
      push.success(t('Carrousel.Page.Copied'))
    } catch {
      // Presse-papiers refusé (contexte non sécurisé, permission).
      copyNotice.value = t('Carrousel.Page.CopyFailed', { link: publicLink.value })
    }
  }

  // ── Les gestes ──
  const busy = ref(false)
  function gesture(call, done) {
    if (busy.value) return
    busy.value = true
    trackApiCall(call())
      .then(done)
      .catch(e => push.error(apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))))
      .finally(() => { busy.value = false })
  }
  const close = () => gesture(() => api.close(competition.value.id), (updated) => {
    competition.value = updated
    editing.value = false
    push.success(t('Carrousel.Page.Closed'))
  })
  const reopen = () => gesture(() => api.reopen(competition.value.id), (updated) => {
    competition.value = updated
    push.success(t('Carrousel.Page.Reopened'))
  })

  const editing = ref(false)
  const fieldErrors = ref({})
  function startEditing() {
    fieldErrors.value = {}
    editing.value = true
  }
  function save(payload) {
    if (busy.value) return
    busy.value = true
    fieldErrors.value = {}
    trackApiCall(api.update(competition.value.id, payload))
      .then((updated) => {
        competition.value = updated
        editing.value = false
        push.success(t('Carrousel.Form.Saved'))
      })
      .catch((e) => {
        fieldErrors.value = apiFieldErrors(e, locale.value)
        const shown = ['name', 'place', 'kingdom_id', 'province_id', 'city_id', 'setting']
        if (!shown.some(field => fieldErrors.value[field])) push.error(apiMessage(e, locale.value, t('Auth.Errors.NetworkError')))
      })
      .finally(() => { busy.value = false })
  }

  const deleting = ref(false)
  const remove = () => gesture(() => api.remove(competition.value.id), () => {
    deleting.value = false
    push.success(t('Carrousel.Page.Deleted'))
    // Supprimée, la compétition n'a plus de page : retour à la liste, sans laisser son adresse dans l'historique du navigateur.
    router.replace({ name: 'animation-carrousel' })
  })

  // Une source par valeur : relire le compte (même personnage, nouvel objet) ne recharge pas la page, et n'efface pas une saisie en cours.
  watch([() => character.value?.id, () => route.params.id], load, { immediate: true })
</script>

<template>
  <div class="w-full text-slate-800 dark:text-slate-800">
    <ChestLoader :loading="loading" :error="error" accent="teal" error-testid="carrousel-page-error" @retry="load">
      <!-- Pendant l'attente et en panne : le titre et le « Retour » restent au-dessus du coffre. -->
      <template #title>
        <CarrouselHero :title="t('Carrousel.Page.ManageTitle')" title-testid="carrousel-page-title" class="mb-5">
          <template #back><CarrouselBack /></template>
        </CarrouselHero>
      </template>

      <template v-if="competition">
        <CarrouselHero
          :title="competition.name"
          :status-label="t(`Carrousel.Status.${competition.status}`)"
          :closed-notice="isClosed ? t('Carrousel.Page.ClosedNotice') : ''"
          title-testid="carrousel-page-name"
          status-testid="carrousel-page-status"
          class="mb-5"
        >
          <template #back><CarrouselBack /></template>
          <a :href="publicPath" target="_blank" rel="noopener noreferrer" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" data-testid="carrousel-view-public">
            <v-icon name="fa-external-link-alt" aria-hidden="true" />{{ t('Carrousel.Page.Shared') }}
          </a>
          <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--teal" :aria-label="t('Carrousel.Page.CopyLabel')" data-testid="carrousel-copy" @click="copyLink">
            <v-icon name="fa-copy" aria-hidden="true" />{{ t('Carrousel.Page.Copy') }}
          </button>
          <button v-if="!isClosed" type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--red" :disabled="busy" data-testid="carrousel-close" @click="close">
            <v-icon name="fa-lock" aria-hidden="true" />{{ t('Carrousel.Page.Close') }}
          </button>
          <button v-else type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--teal" :disabled="busy" data-testid="carrousel-reopen" @click="reopen">
            <v-icon name="fa-undo" aria-hidden="true" />{{ t('Carrousel.Page.Reopen') }}
          </button>
        </CarrouselHero>

        <!-- Si le presse-papiers refuse, le lien est donné à lire. -->
        <span role="status" class="mb-4 block break-all text-center text-sm font-semibold text-red-700 dark:text-red-700" :class="copyNotice ? '' : 'sr-only'" data-testid="carrousel-copy-status">{{ copyNotice }}</span>

        <!-- Deux colonnes égales : la présentation sur la moitié de la page, les épreuves sur l'autre (retouche de Greg, 21/12/2026). -->
        <div class="grid gap-5 laptop:grid-cols-2 items-start">
          <!-- Présentation : le lieu, le décor, « Modifier » et « Supprimer ». -->
          <section class="rounded-xl border border-slate-300 bg-white p-5" data-testid="carrousel-presentation">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="!m-0 text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ editing ? t('Carrousel.Page.EditTitle') : t('Carrousel.Page.Presentation') }}</h2>
              <!-- « Modifier » (ouverte seulement) puis « Supprimer » (ouverte ou close), hors de l'encadré : retouche de Greg, 21/12/2026. -->
              <div v-if="!editing" class="flex flex-wrap items-center gap-3">
                <button v-if="!isClosed" type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="busy" data-testid="carrousel-edit" @click="startEditing">
                  <v-icon name="fa-edit" aria-hidden="true" />{{ t('Carrousel.Page.Edit') }}
                </button>
                <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--red" :disabled="busy" data-testid="carrousel-delete" @click="deleting = true">
                  <v-icon name="fa-trash-alt" aria-hidden="true" />{{ t('Carrousel.Page.Delete') }}
                </button>
              </div>
            </div>

            <CarrouselCompetitionForm v-if="editing" class="mt-4" :competition="competition" :errors="fieldErrors" :submitting="busy" @confirm="save" @cancel="editing = false" />

            <template v-else>
              <span v-if="isClosed" class="mt-2 block text-sm italic text-slate-700 dark:text-slate-700" data-testid="carrousel-edit-closed">{{ t('Carrousel.Page.EditClosed') }}</span>
              <dl class="mt-4 grid gap-x-6 gap-y-3 tablet:grid-cols-[auto_1fr]">
                <dt class="text-sm font-bold text-slate-700 dark:text-slate-700">{{ t('Carrousel.Page.Host') }}</dt>
                <dd class="m-0" data-testid="carrousel-host">{{ competition.organizer }}</dd>
                <dt class="text-sm font-bold text-slate-700 dark:text-slate-700">{{ t('Carrousel.Page.Place') }}</dt>
                <dd class="m-0" data-testid="carrousel-place">
                  <span v-for="line in place" :key="line.level" class="block">{{ t('Carrousel.Form.PlaceLine', { level: t(`Carrousel.Form.${line.level}`), name: line.name }) }}</span>
                </dd>
                <dt class="text-sm font-bold text-slate-700 dark:text-slate-700">{{ t('Carrousel.Page.Setting') }}</dt>
                <!-- Texte brut : jamais interprété, les retours à la ligne sont gardés. -->
                <dd v-if="competition.setting" class="m-0 whitespace-pre-line break-words" data-testid="carrousel-setting-text">{{ competition.setting }}</dd>
                <dd v-else class="m-0 italic text-slate-700 dark:text-slate-700" data-testid="carrousel-setting-empty">{{ t('Carrousel.Page.NoSetting') }}</dd>
              </dl>
              <span class="mt-4 block text-sm text-slate-700 dark:text-slate-700" data-testid="carrousel-dates">
                <span class="block">{{ t('Carrousel.Page.CreatedOn', { date: dateOf('competition_created_at', competition.created_at) }) }}</span>
                <span v-if="isClosed && competition.closed_at" class="block">{{ t('Carrousel.Page.ClosedOn', { date: dateOf('competition_closed_at', competition.closed_at) }) }}</span>
              </span>
            </template>
          </section>

          <!-- Les épreuves : rien à ce jour. -->
          <section class="rounded-xl border border-slate-300 bg-white p-5" data-testid="carrousel-events">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h2 class="!m-0 text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ t('Carrousel.Page.Events') }}</h2>
              <RouterLink v-if="!isClosed && eventTypes.length" :to="{ name: 'animation-carrousel-event-new', params: { id: competition.id } }" class="odc-btn odc-btn--soft odc-btn--sm odc--green" data-testid="carrousel-add-event">
                <v-icon name="fa-plus" aria-hidden="true" />{{ t('Carrousel.Event.Add') }}
              </RouterLink>
            </div>
            <span class="mt-4 block text-sm text-slate-700 dark:text-slate-700">{{ t('Carrousel.Page.EventsSoon') }}</span>
          </section>
        </div>

        <CarrouselDeleteModal :show="deleting" :name="competition.name" :busy="busy" @close="deleting = false" @confirm="remove" />
      </template>

      <!-- Sans compétition, la page garde un titre et dit pourquoi elle est vide. -->
      <template v-else>
        <CarrouselHero :title="t('Carrousel.Page.ManageTitle')" title-testid="carrousel-page-title" class="mb-5">
          <template #back><CarrouselBack /></template>
        </CarrouselHero>
        <span v-if="!character" class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-page-no-character">{{ t('Carrousel.Page.NoCharacter') }}</span>
        <span v-else class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-page-not-yours">{{ t('Carrousel.Page.NotYours', { character: character.pseudo }) }}</span>
      </template>
    </ChestLoader>
  </div>
</template>
