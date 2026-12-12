<script setup>
  import { ref, computed, watch } from 'vue'
  import { useRouter, RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { push } from 'notivue'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage, apiFieldErrors } from '@/stores/mandateStore'
  import useRewardsGrid from '@/use/useRewardsGrid'
  import useNavigationLoading from '@/use/useNavigationLoading'
  import RewardsCreateForm from '@/components/anim/RewardsCreateForm.vue'
  import RewardsGridHero from '@/components/anim/RewardsGridHero.vue'
  import RewardsGridBack from '@/components/anim/RewardsGridBack.vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    « Créer une grille » (avec un compte) : le formulaire seul. Une seule grille non close à la fois : s'il y en a une, la page ne propose pas le
    formulaire mais renvoie vers elle. La grille créée s'ouvre sur sa page de gestion.
    ⚠️ Aucune règle ici : adresse, lieu, dimensions sont jugés par le serveur, ses refus s'affichent tels quels.
  */
  const { t, locale } = useI18n()
  const router = useRouter()
  const authStore = useAuthStore()
  const api = useRewardsGrid()
  const { trackApiCall } = useNavigationLoading()

  const character = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter : null))
  const open = ref(null) // la grille non close du personnage, s'il en a une
  const loading = ref(false)
  const error = ref('')
  let turn = 0 // changement de personnage en cours de lecture : la réponse précédente est ignorée

  async function load() {
    const current = ++turn
    open.value = null
    error.value = ''
    loading.value = !!character.value
    if (!character.value) return
    try {
      const grids = await api.list(character.value.id)
      if (current !== turn) return
      open.value = grids.find(g => g.status !== 'closed') ?? null
    } catch (e) {
      if (current !== turn) return
      error.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    }
    loading.value = false
  }
  watch(() => character.value?.id, load, { immediate: true })

  const fieldErrors = ref({})
  const creating = ref(false)

  function create(payload) {
    creating.value = true
    fieldErrors.value = {}
    trackApiCall(api.create(character.value.id, payload))
      .then((created) => {
        push.success(t('Animation.Grid.Created'))
        // `replace` : « précédent » ne doit pas ramener sur un formulaire qui créerait la grille une seconde fois.
        router.replace({ name: 'animation-rewards-grid', params: { id: created.id } })
      })
      .catch((e) => {
        fieldErrors.value = apiFieldErrors(e, locale.value)
        if (!Object.keys(fieldErrors.value).length) push.error(apiMessage(e, locale.value, t('Auth.Errors.NetworkError')))
      })
      .finally(() => { creating.value = false })
  }
</script>

<template>
  <div class="w-full text-slate-800 dark:text-slate-800">
    <RewardsGridHero :title="t('Animation.Grid.CreateTitle')" :divider="false" title-testid="grid-new-title" class="mb-5">
      <template #back><RewardsGridBack /></template>
    </RewardsGridHero>

    <ChestLoader :loading="loading" :error="error" accent="teal" error-testid="grid-new-error" @retry="load">
      <p v-if="!character" class="text-center py-10 text-slate-700 dark:text-slate-700" data-testid="grid-new-no-character">{{ t('Animation.Grid.NoCharacter') }}</p>

      <section v-else-if="open" class="rounded-xl border border-slate-300 bg-white p-5" data-testid="grid-new-already-open">
        <p class="!mt-0 text-slate-700 dark:text-slate-700">{{ t('Animation.Grid.OneAtATime', { name: open.name }) }}</p>
        <RouterLink :to="{ name: 'animation-rewards-grid', params: { id: open.id } }" class="odc-btn odc-btn--soft odc-btn--sm odc--teal" data-testid="grid-new-open-link">
          <v-icon name="gi-entry-door" aria-hidden="true" />{{ t('Animation.Rewards.Start.ResumeMine') }}
        </RouterLink>
      </section>

      <section v-else class="rounded-xl border border-slate-300 bg-white p-5" data-testid="grid-new-form">
        <RewardsCreateForm mode="private" :errors="fieldErrors" :submitting="creating" @confirm="create" />
      </section>
    </ChestLoader>
  </div>
</template>
