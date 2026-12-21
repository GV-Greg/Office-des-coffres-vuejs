<script setup>
  import { ref, computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { push } from 'notivue'
  import { useAuthStore } from '@/stores/authStore'
  import { apiMessage, apiFieldErrors } from '@/stores/mandateStore'
  import useCarrousel from '@/use/useCarrousel'
  import useNavigationLoading from '@/use/useNavigationLoading'
  import CarrouselHero from '@/components/anim/CarrouselHero.vue'
  import CarrouselBack from '@/components/anim/CarrouselBack.vue'
  import CarrouselCompetitionForm from '@/components/anim/CarrouselCompetitionForm.vue'

  /*
    « Ouvrir une compétition » : le formulaire seul, sur sa page. Un personnage peut tenir plusieurs compétitions ouvertes à la fois : rien
    à lire avant d'afficher le formulaire. La compétition créée s'ouvre sur sa page de gestion.
    ⚠️ Aucune règle ici : l'interrupteur, l'adresse et le lieu sont jugés par le serveur, ses refus s'affichent tels quels.
  */
  const { t, locale } = useI18n()
  const router = useRouter()
  const authStore = useAuthStore()
  const api = useCarrousel()
  const { trackApiCall } = useNavigationLoading()

  const character = computed(() => (authStore.isLoggedIn ? authStore.activeCharacter : null))
  const fieldErrors = ref({})
  const creating = ref(false)

  function create(payload) {
    creating.value = true
    fieldErrors.value = {}
    trackApiCall(api.create(character.value.id, payload))
      .then((created) => {
        push.success(t('Carrousel.Form.Created'))
        // `replace` : « précédent » ne doit pas ramener sur un formulaire qui créerait la compétition une seconde fois.
        router.replace({ name: 'animation-carrousel-competition', params: { id: created.id } })
      })
      .catch((e) => {
        fieldErrors.value = apiFieldErrors(e, locale.value)
        // Un refus sans champ à l'écran (l'interrupteur éteint, une panne) se dit en message.
        const shown = ['name', 'slug', 'place', 'kingdom_id', 'province_id', 'city_id', 'setting']
        if (!shown.some(field => fieldErrors.value[field])) push.error(apiMessage(e, locale.value, t('Auth.Errors.NetworkError')))
      })
      .finally(() => { creating.value = false })
  }
</script>

<template>
  <div class="w-full text-slate-800 dark:text-slate-800">
    <CarrouselHero :title="t('Carrousel.Form.CreateTitle')" title-testid="carrousel-new-title" class="mb-5">
      <template #back><CarrouselBack /></template>
    </CarrouselHero>

    <span v-if="!character" class="block py-10 text-center text-slate-700 dark:text-slate-700" data-testid="carrousel-new-no-character">{{ t('Carrousel.Page.NoCharacter') }}</span>

    <section v-else class="mx-auto max-w-3xl rounded-xl border border-slate-300 bg-white p-5" data-testid="carrousel-new-form">
      <h2 class="!mt-0 text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-teal-700 to-green-600">{{ t('Carrousel.Form.Heading') }}</h2>
      <CarrouselCompetitionForm :key="character.id" :residence-city-id="character.city_id ?? ''" :errors="fieldErrors" :submitting="creating" @confirm="create" />
    </section>
  </div>
</template>
