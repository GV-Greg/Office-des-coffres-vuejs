<script setup>
  import { ref, computed, watch, inject } from 'vue'
  import { RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage } from '@/stores/mandateStore'
  import useCarrousel from '@/use/useCarrousel'
  import CarrouselHero from '@/components/anim/CarrouselHero.vue'
  import CarrouselCompetitionList from '@/components/anim/CarrouselCompetitionList.vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    Le Carrousel — PAGE D'ENTRÉE (/app/anim/carrousel) : l'encadré sombre en tête, puis les compétitions du personnage actif (3/4) et une
    aide courte (1/4), comme l'entrée de la Grille des lots. Le Carrousel se tient toujours avec un compte : sans compte, le routeur
    renvoie à la connexion, comme pour les autres pages réservées.
    ⚠️ Aucune règle ici : le serveur dit si le Carrousel est ouvert (liste des types, lue par le cadre du module) et ce que chacun gère.
  */
  const { t, locale } = useI18n()
  const authStore = useAuthStore()
  const api = useCarrousel()
  const openTypes = inject('animationTypes', ref([]))

  const loggedIn = computed(() => authStore.isLoggedIn)
  const character = computed(() => (loggedIn.value ? authStore.activeCharacter : null))
  const canCreate = computed(() => (openTypes.value ?? []).includes('carrousel'))

  const competitions = ref([])
  const loading = ref(false)
  const error = ref('')
  let turn = 0 // changement de personnage en cours de lecture : la réponse précédente est ignorée

  async function load() {
    const current = ++turn
    competitions.value = []
    error.value = ''
    loading.value = !!character.value
    if (!character.value) return
    try {
      const list = await api.list(character.value.id)
      if (current !== turn) return
      competitions.value = list
    } catch (e) {
      if (current !== turn) return
      error.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    }
    loading.value = false
  }
  watch(() => character.value?.id, load, { immediate: true })
</script>

<template>
  <div class="w-full">
    <CarrouselHero :title="t('Carrousel.Title')" :subtitle="t('Carrousel.Entry.Subtitle')" title-testid="carrousel-entry-title" visual-testid="carrousel-entry-visual" class="mb-5" />

    <div class="grid gap-5 laptop:grid-cols-4 items-start">
      <section class="laptop:col-span-3 rounded-xl border border-slate-300 bg-white p-5 text-slate-800 dark:text-slate-800" data-testid="carrousel-entry-mine">
        <h2 class="!mt-0 text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ t('Carrousel.List.Title') }}</h2>

        <!-- Avec un compte, sans personnage (sans compte, le routeur n'ouvre pas la page). -->
        <div v-if="!character" class="py-6 text-center" data-testid="carrousel-entry-no-character">
          <span class="block text-slate-700 dark:text-slate-700">{{ t('Carrousel.Entry.NoCharacter') }}</span>
          <RouterLink :to="{ name: 'character-new' }" class="odc-btn odc-btn--soft odc-btn--sm odc--green mt-4" data-testid="carrousel-entry-add-character">
            <v-icon name="fa-user-plus" aria-hidden="true" />{{ t('Carrousel.Entry.AddCharacter') }}
          </RouterLink>
        </div>

        <ChestLoader v-else :loading="loading" :error="error" accent="teal" error-testid="carrousel-entry-error" @retry="load">
          <CarrouselCompetitionList :competitions="competitions" :character="character" :can-create="canCreate" />
        </ChestLoader>
      </section>

      <!-- Colonne droite : aide rapide. -->
      <section class="laptop:col-span-1 rounded-xl border border-slate-300 bg-white p-4 text-slate-800 dark:text-slate-800" data-testid="carrousel-entry-how">
        <h2 class="!mt-0 text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ t('Carrousel.Entry.HowTitle') }}</h2>
        <ol class="!my-0 space-y-1.5 text-sm text-slate-700 dark:text-slate-700 pl-4 list-decimal">
          <li>{{ t('Carrousel.Entry.HowStep1') }}</li>
          <li>{{ t('Carrousel.Entry.HowStep2') }}</li>
          <li>{{ t('Carrousel.Entry.HowStep3') }}</li>
        </ol>
      </section>
    </div>
  </div>
</template>
