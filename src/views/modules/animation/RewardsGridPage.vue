<script setup>
  import { ref, computed, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage } from '@/stores/mandateStore'
  import useRewardsGrid from '@/use/useRewardsGrid'
  import RewardsGridCard from '@/components/anim/RewardsGridCard.vue'
  import RewardsGridHero from '@/components/anim/RewardsGridHero.vue'
  import RewardsGridBack from '@/components/anim/RewardsGridBack.vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    « Gérer une grille » (avec un compte) : UNE grille du personnage actif, désignée par son identifiant dans l'adresse. La carte porte tous les
    gestes (lots, tirage, attribution, clôture, réouverture, suppression, exports). Il n'y a pas de lecture d'une grille seule : la liste du
    personnage les renvoie complètes, la page y prend la sienne — une grille d'un autre personnage n'y est donc pas.
    ⚠️ Aucune règle ici : le serveur juge, ses refus s'affichent tels quels.
  */
  const { t, locale } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const authStore = useAuthStore()
  const api = useRewardsGrid()
  const gestures = api.asOrganizer()

  const character = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter : null))
  const grid = ref(null)
  const loading = ref(false)
  const error = ref('')
  let turn = 0 // changement de personnage ou de grille en cours de lecture : la réponse précédente est ignorée

  async function load() {
    const current = ++turn
    grid.value = null
    error.value = ''
    loading.value = !!character.value
    if (!character.value) return
    try {
      const grids = await api.list(character.value.id)
      if (current !== turn) return
      grid.value = grids.find(g => String(g.id) === String(route.params.id)) ?? null
    } catch (e) {
      if (current !== turn) return
      error.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    }
    loading.value = false
  }
  // Une source par valeur : relire le compte (même personnage, nouvel objet) ne recharge pas la page, et n'efface pas une saisie en cours.
  watch([() => character.value?.id, () => route.params.id], load, { immediate: true })

  const replace = updated => { grid.value = updated }
  // Supprimée, la grille n'a plus de page : on retourne à la liste, sans laisser son adresse dans l'historique du navigateur.
  const removed = () => { router.replace({ name: 'animation-rewards' }) }
</script>

<template>
  <div class="w-full text-slate-800 dark:text-slate-800">
    <ChestLoader :loading="loading" :error="error" accent="teal" error-testid="grid-page-error" @retry="load">
      <!-- Pendant l'attente et en panne, pas de carte : le titre et le « Retour » restent au-dessus du coffre. -->
      <template #title>
        <RewardsGridHero :title="t('Animation.Grid.ManageTitle')" :divider="false" title-testid="grid-page-title" class="mb-5">
          <template #back><RewardsGridBack /></template>
        </RewardsGridHero>
      </template>
      <RewardsGridCard v-if="grid" :key="grid.id" :grid="grid" :gestures="gestures" @update="replace" @removed="removed">
        <template #back><RewardsGridBack /></template>
      </RewardsGridCard>
      <!-- Sans carte, la page garde un titre et dit pourquoi elle est vide. -->
      <template v-else>
        <RewardsGridHero :title="t('Animation.Grid.ManageTitle')" :divider="false" title-testid="grid-page-title" class="mb-5">
          <template #back><RewardsGridBack /></template>
        </RewardsGridHero>
        <p v-if="!character" class="text-center py-10 text-slate-700 dark:text-slate-700" data-testid="grid-page-no-character">{{ t('Animation.Grid.NoCharacter') }}</p>
        <p v-else class="text-center py-10 text-slate-700 dark:text-slate-700" data-testid="grid-page-not-yours">{{ t('Animation.Grid.NotYours', { character: character.pseudo }) }}</p>
      </template>
    </ChestLoader>
  </div>
</template>
