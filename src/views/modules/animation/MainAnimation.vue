<script setup>
  import { ref, computed, onMounted, provide } from 'vue'
  import { RouterLink, RouterView } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import NavMenu from '../../../components/NavMenu.vue'
  import ModuleMenu from '@/components/ModuleMenu.vue'
  import InnerPageLoader from '@/components/loading/InnerPageLoader.vue'
  import useDecodeActivities from '@/use/useDecodeActivities'
  import { useAuthStore } from '@/stores/authStore'

  /*
    Module Animation (à jour : tour 12). Coquille du module : un menu à gauche et la page à droite.

    Le menu ne porte QUE les liens des pages du module — aujourd'hui « Décode le code » seule. Les gestes d'une activité (organiser sans
    compte, retrouver la sienne, mes activités) vivent sur la page de l'activité, pas ici. Le titre du module ramène à son ACCUEIL
    (AnimationHomeView : une carte par activité), que chaque module aura sur le même modèle (ModuleHomeCards).

    Le serveur dit quelles activités sont ouvertes (les types désactivés ne s'affichent pas) : la liste est chargée UNE fois ici, pour le
    menu, et passée à l'accueil par `provide` — pas de seconde requête. Ajouter une activité = une ligne dans TYPE_ROUTES, sans refaire
    cette page.
  */
  const { t } = useI18n()
  const api = useDecodeActivities()
  const authStore = useAuthStore()

  // clé de type (serveur) → route de la page de l'activité. Une clé inconnue du site n'est pas affichée.
  const TYPE_ROUTES = { decode: 'animation-decode', rewards: 'animation-rewards', carrousel: 'animation-carrousel' }

  // Les activités tenues AVEC UN COMPTE seulement : cachées au visiteur sans compte, au menu comme à l'accueil (retouche de Greg,
  // 21/12/2026). Affichage seul : le routeur ferme leurs pages, et le serveur refuse leurs gestes.
  const ACCOUNT_ONLY = ['carrousel']

  const serverTypes = ref([])
  const types = computed(() => (authStore.isLoggedIn ? serverTypes.value : serverTypes.value.filter(key => !ACCOUNT_ONLY.includes(key))))
  const links = computed(() => types.value.filter(key => TYPE_ROUTES[key]).map(key => ({ key, route: TYPE_ROUTES[key] })))
  const typesReady = ref(false)
  provide('animationTypes', types)
  provide('animationTypesReady', typesReady)

  onMounted(async () => {
    try {
      serverTypes.value = await api.types()
    } catch {
      serverTypes.value = [] // sans réponse, on n'affiche pas un type peut-être fermé
    } finally {
      typesReady.value = true
    }
  })
</script>

<template>
  <div class="page-card">
    <div class="w-full flex flex-col laptop:flex-row flex-grow mb-2">
      <ModuleMenu :ready="typesReady" min-height="5rem" icon-class="text-teal-700">
        <template #title>
          <RouterLink :to="{ name: 'animation' }" class="module-menu-title text-teal-700" data-testid="anim-home-link">{{ t('Animation.Title') }}</RouterLink>
        </template>
        <RouterLink
          v-for="link in links"
          :key="link.key"
          :to="{ name: link.route }"
          class="inline-flex items-center font-bold text-teal-800"
          :data-testid="`anim-type-${link.key}`"
        >
          <v-icon name="gi-chest" scale="2" class="mr-1" aria-hidden="true" />
          {{ t(`Animation.Types.${link.key}.Name`) }}
        </RouterLink>
      </ModuleMenu>
      <div class="w-full laptop:w-auto laptop:flex-1 laptop:min-w-0 mt-2 laptop:mt-0 laptop:ml-2 p-1">
        <InnerPageLoader accent="teal"><RouterView /></InnerPageLoader>
      </div>
    </div>
    <NavMenu />
  </div>
</template>
