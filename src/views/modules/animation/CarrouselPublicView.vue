<script setup>
  import { ref, computed, onMounted } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { apiMessage } from '@/stores/mandateStore'
  import { formatFieldDate } from '@/modules/playerDates'
  import { placeLines } from '@/modules/carrouselPlace'
  import useCarrousel from '@/use/useCarrousel'
  import AnimPublicShell from '@/components/anim/AnimPublicShell.vue'
  import CarrouselHero from '@/components/anim/CarrouselHero.vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    Le Carrousel — page PARTAGÉE d'une compétition (`/public/activite/carrousel/<adresse>`), en lecture seule, sans compte. Lisible dès la
    création, ouverte ou close. La coquille (menu, thème, langue, mention « site non officiel ») est celle de toutes les pages publiques
    d'Animation (AnimPublicShell). Le Tenant se lit sur son personnage : quand son compte n'existe plus, le serveur n'envoie pas de nom et
    la page le dit d'une mention neutre. ⚠️ Aucune règle ici.
  */
  const { t, locale } = useI18n()
  const route = useRoute()
  const api = useCarrousel()

  const competition = ref(null)
  const loading = ref(false)
  const error = ref('')       // panne : le coffre se referme et propose « Réessayer »
  const notFound = ref(false) // adresse inconnue : un constat, rien à réessayer

  async function load() {
    competition.value = null
    error.value = ''
    notFound.value = false
    loading.value = true
    try {
      competition.value = await api.show(String(route.params.slug))
    } catch (e) {
      if (e?.response?.status === 404) notFound.value = true
      else error.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    } finally {
      loading.value = false
    }
  }
  onMounted(load)

  const isClosed = computed(() => competition.value?.status === 'closed')
  const place = computed(() => placeLines(competition.value?.place, locale.value))
  const host = computed(() => (competition.value?.organizer
    ? t('Carrousel.Public.Host', { name: competition.value.organizer })
    : t('Carrousel.Public.HostGone')))
  const createdOn = computed(() => (competition.value?.created_at
    ? t('Carrousel.Public.CreatedOn', { date: formatFieldDate('competition_created_at', competition.value.created_at, locale.value) })
    : ''))
</script>

<template>
  <AnimPublicShell>
    <ChestLoader :loading="loading" :error="error" accent="teal" error-testid="public-carrousel-error" @retry="load">
      <template #title><CarrouselHero :title="t('Carrousel.Title')" title-testid="public-carrousel-waiting-title" class="mb-5" /></template>

      <!-- Adresse inconnue -->
      <template v-if="notFound">
        <CarrouselHero :title="t('Carrousel.Title')" title-testid="public-carrousel-notfound-title" class="mb-5" />
        <div class="text-center py-10" role="alert" data-testid="public-carrousel-notfound">
          <v-icon name="gi-padlock" scale="2" class="text-slate-500" aria-hidden="true" />
          <span class="mt-2 block text-slate-700 dark:text-slate-700">{{ t('Carrousel.Public.NotFound') }}</span>
        </div>
      </template>

      <!-- La compétition -->
      <template v-else-if="competition">
        <CarrouselHero
          :title="competition.name"
          :status-label="t(`Carrousel.Status.${competition.status}`)"
          :subtitle="host"
          :closed-notice="isClosed ? t('Carrousel.Public.ClosedNotice') : ''"
          title-testid="public-carrousel-title"
          status-testid="public-carrousel-status"
          closed-testid="public-carrousel-closed"
          class="mb-5"
        />

        <!-- Deux moitiés, comme « Gérer ma compétition » : la présentation (lieu et décor dans la même carte, retouche de Greg du 21/12/2026), puis les épreuves. -->
        <div class="grid gap-5 laptop:grid-cols-2 items-start text-slate-800 dark:text-slate-800">
          <section class="rounded-xl border border-slate-300 bg-white p-5" data-testid="public-carrousel-presentation">
            <h2 class="!mt-0 text-left text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ t('Carrousel.Page.Presentation') }}</h2>
            <dl class="mt-4 grid gap-x-6 gap-y-3 tablet:grid-cols-[auto_1fr]">
              <dt class="text-sm font-bold text-slate-700 dark:text-slate-700">{{ t('Carrousel.Page.Place') }}</dt>
              <dd class="m-0" data-testid="public-carrousel-place">
                <span v-for="line in place" :key="line.level" class="block">{{ t('Carrousel.Form.PlaceLine', { level: t(`Carrousel.Form.${line.level}`), name: line.name }) }}</span>
              </dd>
              <dt class="text-sm font-bold text-slate-700 dark:text-slate-700">{{ t('Carrousel.Page.Setting') }}</dt>
              <!-- Texte brut : jamais interprété, les retours à la ligne sont gardés. -->
              <dd v-if="competition.setting" class="m-0 whitespace-pre-line break-words" data-testid="public-carrousel-setting-text">{{ competition.setting }}</dd>
              <dd v-else class="m-0 italic text-slate-700 dark:text-slate-700" data-testid="public-carrousel-setting-empty">{{ t('Carrousel.Public.NoSetting') }}</dd>
            </dl>
            <span v-if="createdOn" class="mt-4 block text-sm text-slate-700 dark:text-slate-700" data-testid="public-carrousel-date">{{ createdOn }}</span>
          </section>

          <section class="rounded-xl border border-slate-300 bg-white p-5" data-testid="public-carrousel-events">
            <h2 class="!mt-0 text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ t('Carrousel.Public.Events') }}</h2>
            <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t('Carrousel.Public.EventsSoon') }}</span>
          </section>
        </div>
      </template>
    </ChestLoader>
  </AnimPublicShell>
</template>
