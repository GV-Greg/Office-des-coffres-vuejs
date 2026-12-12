<script setup>
  import { ref, computed, watch, useSlots } from 'vue'
  import { RouterLink, useRouter } from 'vue-router'
  import { useAuthStore } from '@/stores/authStore'
  import { useCookieStore } from '@/stores/cookieStore'
  import { apiMessage } from '@/stores/mandateStore'
  import useDecodeActivities from '@/use/useDecodeActivities'
  import useRewardsGrid from '@/use/useRewardsGrid'
  import useAnimKind from '@/use/useAnimKind'
  import ChestLoader from '@/components/loading/ChestLoader.vue'

  /*
    « Votre activité » — le point de départ de la page d'entrée d'une activité d'Animation (`kind`), sans adresse. Il dit quoi faire selon QUI arrive :
      connecté, sans personnage ........ user-no-character : ajouter un personnage (ou organiser sans compte)
      connecté, en cours de lecture .... user-loading
      connecté, une activité ........... user-resume : la reprendre (« Ma salle »)
      connecté, aucune activité ........ user-create : la créer (« Ma salle »)
      déconnecté, adresse mémorisée .... guest-resume : la reprendre (adresse préremplie) et voir sa page
      déconnecté, rien de mémorisé ..... guest-start : créer sans compte, ou retrouver la sienne (adresse + mot de passe)
    Une activité EN COURS retrouvée (connecté : la sienne ; déconnecté : l'adresse mémorisée) envoie directement sur sa page de gestion,
    sauf si l'on vient de l'intérieur du module. Pas d'invitation à se connecter dans la page : le bouton est dans le menu du haut.
    L'adresse mémorisée (comfort data `anim_decode_slug`, D4/D22) n'existe que si les préférences sont acceptées ; sinon on le dit, une
    fois, à qui n'a rien de mémorisé. Elle est VÉRIFIÉE auprès du serveur (lecture publique) : une activité inconnue ou close n'est pas
    proposée à la reprise. ⚠️ Aucune règle ici : le serveur dit ce qui existe, l'écran ne fait que router.
  */
  const props = defineProps({ kind: { type: String, required: true } })
  const { kind, kt, t, locale } = useAnimKind(props.kind)
  const api = props.kind === 'rewards' ? useRewardsGrid() : useDecodeActivities()
  const authStore = useAuthStore()
  const cookieStore = useCookieStore()
  const router = useRouter()
  const slots = useSlots()

  const SLUG_KEY = kind.slugKey

  const loading = ref(false)
  const mine = ref(null)      // l'activité privée du personnage actif (en cours en priorité), ou null
  const list = ref([])        // toutes les siennes, pour un type qui les liste ici (créneau `mine`)
  const listError = ref('')
  const remembered = ref(null) // l'activité sans compte dont l'adresse est mémorisée, si elle existe encore et n'est pas close

  const character = computed(() => authStore.activeCharacter ?? null)
  let turn = 0 // un changement de personnage relance la lecture : la réponse précédente est alors ignorée

  async function loadMine(current) {
    mine.value = null
    list.value = []
    listError.value = ''
    if (!authStore.isLoggedIn || !character.value) return
    try {
      const found = await api.list(character.value.id)
      if (current !== turn) return
      list.value = found
      mine.value = found.find(a => a.status !== 'closed') ?? found[0] ?? null
    } catch (e) {
      if (current !== turn) return
      // Sans réponse, Décode propose de créer (« Ma salle » dira la vérité) ; une liste, elle, dit la panne et propose de réessayer.
      listError.value = apiMessage(e, locale.value, t('Auth.Errors.NetworkError'))
    }
  }

  async function loadRemembered() {
    remembered.value = null
    const slug = String(cookieStore.getComfortData(SLUG_KEY, '') ?? '')
    if (!slug) return
    try {
      const found = await api.show(slug)
      remembered.value = found.status === 'closed' ? null : { ...found, public: true }
    } catch {
      // Inconnue, PAS ENCORE PUBLIQUE (une grille se montre au tirage) ou panne : la page publique ne dit rien. L'adresse, elle, est publique
      // (aperçu du slug) : prise = l'activité existe, on la propose à la reprise, sans lien vers une page qui n'est pas encore là.
      try {
        const preview = await api.slug({ slug })
        remembered.value = preview?.taken ? { slug, name: slug, public: false } : null
      } catch {
        remembered.value = null
      }
    }
  }

  // Arrivé de l'EXTÉRIEUR du module (menu, carte d'accueil, lien), on va droit à son activité ; revenu de l'intérieur (un lien « Décode le
  // code » depuis sa page), on n'y renvoie pas : il serait impossible de lire la page.
  // Un type qui liste ses activités ici compte aussi le « précédent » du navigateur (on revient d'une page du module, gardée en `forward`) :
  // sans cela, la redirection renverrait aussitôt sur la grille quittée et la liste ne serait jamais atteinte.
  const fromModule = path => String(path ?? '').startsWith('/app/anim')
  const cameFromModule = () => fromModule(window.history.state?.back) || (!!slots.mine && fromModule(window.history.state?.forward))

  async function load() {
    const current = ++turn
    loading.value = true
    await Promise.all([loadMine(current), loadRemembered()])
    if (current !== turn) return
    loading.value = false
    if (cameFromModule()) return
    if (authStore.isLoggedIn && mine.value && mine.value.status !== 'closed') router.replace(kind.mineRoute(mine.value))
    else if (!authStore.isLoggedIn && remembered.value) router.replace({ name: kind.routes.manage })
  }
  watch([() => authStore.isLoggedIn, () => character.value?.id], load, { immediate: true }) // une source par valeur : relire le compte ne relit pas tout

  const scenario = computed(() => {
    if (authStore.isLoggedIn) {
      if (!character.value) return 'user-no-character'
      if (loading.value) return 'user-loading'
      return mine.value ? 'user-resume' : 'user-create'
    }
    if (loading.value) return 'guest-loading'
    return remembered.value ? 'guest-resume' : 'guest-start'
  })

  const showRemembered = computed(() => authStore.isLoggedIn && !!remembered.value)
  const rememberPreferencesHint = computed(() => !authStore.isLoggedIn && !remembered.value && !cookieStore.hasAcceptedPreferences)
</script>

<template>
  <section
    class="rounded-xl border border-slate-300 bg-white p-5"
    :aria-labelledby="`${kind.key}-start-title`"
    :data-scenario="scenario"
    :data-testid="`${kind.key}-start`"
  >
    <h3 :id="`${kind.key}-start-title`" class="!mt-0 !mb-2 text-xl font-extrabold" :class="kind.titleClass">{{ $slots.mine && authStore.isLoggedIn && character ? t('Animation.Grid.ListTitle') : kt('Start.Title') }}</h3>

    <!-- Le coffre du registre pendant la recherche (rien avant 150 ms : une réponse rapide n'en montre pas). -->
    <ChestLoader :loading="scenario.endsWith('loading')" accent="teal">
    <!-- Connecté, sans personnage : l'activité privée est liée à un personnage. -->
    <template v-if="scenario === 'user-no-character'">
      <p class="text-slate-700 dark:text-slate-700" data-testid="start-no-character">{{ kt('Start.NoCharacter') }}</p>
      <div class="mt-4 flex flex-wrap gap-3">
        <RouterLink :to="{ name: 'character-new' }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--green" :data-testid="`${kind.key}-action-character`">
          <v-icon name="fa-plus" scale="2" aria-hidden="true" />{{ kt('Start.AddCharacter') }}
        </RouterLink>
      </div>
    </template>

    <!-- Connecté, avec un personnage : un type qui liste ses activités ici prend la place des deux cas suivants (Grille des lots). -->
    <template v-else-if="$slots.mine && (scenario === 'user-resume' || scenario === 'user-create')">
      <slot name="mine" :list="list" :character="character" :error="listError" :retry="load" />
    </template>

    <!-- Connecté, activité existante : la reprendre. -->
    <template v-else-if="scenario === 'user-resume'">
      <p class="text-slate-700 dark:text-slate-700" data-testid="start-mine-text">
        {{ kt('Start.MineFound', { name: mine.name, character: character.pseudo }) }}
        <span class="ml-1 px-2 py-0.5 rounded-full border border-teal-700 bg-teal-50 text-teal-900 text-xs font-bold" data-testid="start-mine-status">{{ t(`${kind.statusNs}.${mine.status}`) }}</span>
      </p>
      <div class="mt-4 flex flex-wrap gap-3">
        <RouterLink :to="{ name: kind.routes.mine }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--teal" :data-testid="`${kind.key}-action-mine`">
          <v-icon :name="kind.icons.manage" scale="2" aria-hidden="true" />{{ mine.status === 'closed' ? kt('Start.SeeMine') : kt('Start.ResumeMine') }}
        </RouterLink>
      </div>
    </template>

    <!-- Connecté, aucune activité : la créer. -->
    <template v-else-if="scenario === 'user-create'">
      <p class="text-slate-700 dark:text-slate-700" data-testid="start-mine-none">{{ kt('Start.MineNone', { character: character.pseudo }) }}</p>
      <div class="mt-4 flex flex-wrap gap-3">
        <RouterLink :to="{ name: kind.routes.mine }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--green" :data-testid="`${kind.key}-action-mine`">
          <v-icon :name="kind.icons.create" scale="2" aria-hidden="true" />{{ kt('Start.CreateMine') }}
        </RouterLink>
      </div>
    </template>

    <!-- Déconnecté, une adresse mémorisée et vérifiée : la reprendre. -->
    <template v-else-if="scenario === 'guest-resume'">
      <p class="text-slate-700 dark:text-slate-700" data-testid="start-remembered-text">{{ kt('Start.RememberedFound', { name: remembered.name }) }}</p>
      <div class="mt-4 flex flex-wrap gap-3">
        <RouterLink :to="{ name: kind.routes.manage }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--teal" :data-testid="`${kind.key}-action-manage`">
          <v-icon :name="kind.icons.manage" scale="2" aria-hidden="true" />{{ kt('Start.ResumeRemembered') }}
        </RouterLink>
        <RouterLink v-if="remembered.public" :to="{ name: kind.routes.public, params: { slug: remembered.slug } }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--slate" :data-testid="`${kind.key}-action-page`">
          <v-icon name="fa-search" scale="2" aria-hidden="true" />{{ kt('Start.SeePage') }}
        </RouterLink>
      </div>
    </template>

    <!-- Déconnecté, rien de mémorisé : créer sans compte, ou retrouver la sienne. -->
    <template v-else>
      <p class="text-slate-700 dark:text-slate-700" data-testid="start-guest-text">{{ kt('Start.GuestIntro') }}</p>
      <div class="mt-4 flex flex-wrap gap-3">
        <RouterLink :to="{ name: kind.routes.create }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--green" :data-testid="`${kind.key}-action-create`">
          <v-icon :name="kind.icons.create" scale="2" aria-hidden="true" />{{ kt('Start.CreateGuest') }}
        </RouterLink>
        <RouterLink :to="{ name: kind.routes.manage }" class="odc-btn odc-btn--soft odc-btn--rect flex-col !gap-1 !min-h-[5.5rem] min-w-[10rem] px-8 text-base odc--teal" :data-testid="`${kind.key}-action-manage`">
          <v-icon :name="kind.icons.manage" scale="2" aria-hidden="true" />{{ kt('Start.FindGuest') }}
        </RouterLink>
      </div>
      <p v-if="rememberPreferencesHint" class="mt-3 text-xs italic text-slate-600 dark:text-slate-600" data-testid="start-cookie-hint">{{ kt('Start.CookieHint') }}</p>
    </template>

    <!-- Connecté qui a aussi une activité sans compte mémorisée sur cet appareil : elle reste atteignable. -->
    <p v-if="showRemembered" class="mt-3 text-sm text-slate-700 dark:text-slate-700" data-testid="start-also-remembered">
      {{ kt('Start.AlsoRemembered', { name: remembered.name }) }}
      <RouterLink :to="{ name: kind.routes.manage }" class="font-bold underline text-blue-800" :data-testid="`${kind.key}-action-manage`">{{ kt('Start.ResumeRemembered') }}</RouterLink>
    </p>
    </ChestLoader>
  </section>
</template>
