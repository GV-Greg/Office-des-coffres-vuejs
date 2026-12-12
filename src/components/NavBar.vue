<script setup>
/*
 imports
*/
  import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { RouterLink, useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { push } from 'notivue'
  import SelectorMenu from '@/components/SelectorMenu.vue'
  import SelectorCharacter from '@/components/SelectorCharacter.vue'
  import { useAuthStore } from '@/stores/authStore'
  import { useCookieStore } from '@/stores/cookieStore'
  import useNavigationLoading from '@/use/useNavigationLoading'
  import useMediaQuery from '@/use/useMediaQuery'
  import { ADMIN_ORIGIN } from '@/api.js'
  import logoHorizontal from '@/assets/logo/logo-horizontal.svg'
  import logoEcu from '@/assets/logo/ecu.svg'

  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n()
  const authStore = useAuthStore()
  const { trackApiCall } = useNavigationLoading()
  const cookieStore = useCookieStore()

  const logout = async () => {
    await trackApiCall(authStore.logout(), { navigates: true })
    push.success(t('NavBar.LoggedOut'))
    router.push({ name: 'welcome' })
  }

/*
  Petit écran : un menu (Greg, 12/12/2026). La barre garde le logo, « Accueil » (icône seule), le sélecteur de personnage et un bouton menu ;
  le reste s'ouvre dans un panneau sous la barre. Le seuil est le point de rupture `desktop` de tailwind.config.js : en dessous,
  les trois colonnes de la barre complète se chevauchent.
*/
  const wide = useMediaQuery('(min-width: 1280px)', true)
  const open = ref(false)
  const toggleButton = ref(null)
  const panel = ref(null)

  const close = (restoreFocus = false) => {
    if (!open.value) return
    open.value = false
    if (restoreFocus) toggleButton.value?.focus()
  }

  const onKeydown = (event) => { if (event.key === 'Escape') close(true) }

  const onPointerDown = (event) => {
    if (!panel.value?.contains(event.target) && !toggleButton.value?.contains(event.target)) close()
  }

  // Un choix dans le panneau le referme ; le focus revient au bouton menu au lieu de se perdre dans un panneau masqué.
  const onChoice = (event) => { if (event.target.closest('button, a')) close(true) }

  watch(wide, () => close())
  watch(() => route.fullPath, () => close())

  onMounted(() => {
    document.addEventListener('keydown', onKeydown)
    document.addEventListener('pointerdown', onPointerDown)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown)
    document.removeEventListener('pointerdown', onPointerDown)
  })
</script>

<template>
  <header class="w-full mx-0 flex flex-col">
    <div v-if="wide" class="w-full">
      <div class="flex items-center justify-end p-4">
        <nav :aria-label="t('NavBar.Label')" class="w-full grid grid-cols-3 justify-items-stretch">
          <div class="space-x-3 justify-self-start flex items-center">
            <!-- Boutons odc-* au niveau STANDARD (`--soft`, sans laiton : le relief complet est
                 réservé au menu M1), tous à la même hauteur (44 px, taille par défaut). La taille
                 des icônes est fixée par `.odc-btn > svg`, pas par `scale`. -->
            <RouterLink :to="{ name: 'home' }" class="odc-btn odc-btn--soft odc-btn--rect odc--orange">
              <v-icon name="gi-medieval-pavilion" />{{ t('NavBar.Home') }}
            </RouterLink>
            <a
              v-if="authStore.isLoggedIn && authStore.isAdmin"
              :href="`${ADMIN_ORIGIN}/dashboard`"
              target="_blank"
              rel="noopener noreferrer"
              class="odc-btn odc-btn--soft odc-btn--rect odc--dark"
            >
              <v-icon name="ri-home-gear-line" />{{ t('NavBar.Admin') }}
            </a>
            <button
              type="button"
              class="odc-btn odc-btn--soft odc-btn--rect odc--slate"
              @click="cookieStore.openPreferencesModal()"
            >
              <v-icon name="fa-sliders-h" />
              {{ t('Cookies.Button.Preferences') }}
            </button>
          </div>
          <div class="space-x-3 justify-self-center flex items-center">
            <!-- Logo visible sur toutes les pages /app/*, accueil compris (Greg, 27/09/2026 —
                 l'ancien titre texte était masqué sur `home`). Sous `tablet`, l'écu seul : le
                 logo horizontal (≈ 165 px) ne tient pas dans la colonne centrale.
                 Texte du logo vectorisé dans le SVG : aucune police à charger. -->
            <RouterLink
              :to="{ name: 'home' }"
              class="flex items-center"
              data-testid="site-logo"
            >
              <picture>
                <source :srcset="logoHorizontal" media="(min-width: 640px)">
                <img :src="logoEcu" :alt="t('Common.SiteName')" class="h-12 laptop:h-14 w-auto">
              </picture>
            </RouterLink>
          </div>
          <div class="space-x-3 justify-self-end flex items-center">
            <SelectorCharacter />
            <SelectorMenu />
            <button
              v-if="authStore.isLoggedIn"
              type="button"
              @click="logout"
              class="odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc--red z-50"
              :aria-label="t('NavBar.Logout')"
              :title="t('NavBar.Logout')"
            >
              <v-icon name="fa-power-off" />
            </button>
          </div>
        </nav>
      </div>
    </div>

    <!-- Petit écran. -->
    <nav v-else :aria-label="t('NavBar.Label')" class="navbar-mobile relative w-full flex items-center gap-2 p-2 tablet:p-4">
      <RouterLink :to="{ name: 'home' }" class="shrink-0 flex items-center" data-testid="site-logo">
        <picture>
          <source :srcset="logoHorizontal" media="(min-width: 640px)">
          <img :src="logoEcu" :alt="t('Common.SiteName')" class="h-12 w-auto">
        </picture>
      </RouterLink>
      <!-- « Accueil » en icône seule sur petit écran (Greg, 12/12/2026) : le nom reste pour les lecteurs d'écran. -->
      <RouterLink
        :to="{ name: 'home' }"
        class="shrink-0 odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc--orange"
        :aria-label="t('NavBar.Home')"
        :title="t('NavBar.Home')"
        data-testid="navbar-home"
      >
        <v-icon name="gi-medieval-pavilion" />
      </RouterLink>
      <!-- Le pseudo trop long se tronque. -->
      <div class="flex-1 min-w-0 flex justify-end">
        <SelectorCharacter />
      </div>
      <button
        ref="toggleButton"
        type="button"
        class="shrink-0 odc-btn odc-btn--soft odc-btn--rect odc-btn--icon odc--slate"
        :aria-expanded="open ? 'true' : 'false'"
        aria-controls="navbar-menu"
        :aria-label="t('NavBar.Menu')"
        data-testid="navbar-menu-toggle"
        @click="open = !open"
      >
        <v-icon :name="open ? 'fa-times' : 'fa-bars'" />
      </button>

      <!-- `v-show` et non `v-if` : SelectorTheme applique le thème à son montage, menu fermé compris. -->
      <div
        v-show="open"
        id="navbar-menu"
        ref="panel"
        class="absolute right-2 top-full z-50 flex w-64 flex-col items-stretch gap-2 rounded-xl border border-slate-300 bg-slate-50 p-3 shadow-xl dark:bg-gray-200"
        data-testid="navbar-menu"
        @click="onChoice"
      >
        <div class="flex justify-center">
          <SelectorMenu />
        </div>
        <button
          type="button"
          class="odc-btn odc-btn--soft odc-btn--rect odc--slate"
          data-testid="navbar-menu-preferences"
          @click="cookieStore.openPreferencesModal()"
        >
          <v-icon name="fa-sliders-h" />
          {{ t('Cookies.Button.Preferences') }}
        </button>
        <a
          v-if="authStore.isLoggedIn && authStore.isAdmin"
          :href="`${ADMIN_ORIGIN}/dashboard`"
          target="_blank"
          rel="noopener noreferrer"
          class="odc-btn odc-btn--soft odc-btn--rect odc--dark"
          data-testid="navbar-menu-admin"
        >
          <v-icon name="ri-home-gear-line" />{{ t('NavBar.Admin') }}
        </a>
        <button
          v-if="authStore.isLoggedIn"
          type="button"
          class="odc-btn odc-btn--soft odc-btn--rect odc--red"
          data-testid="navbar-menu-logout"
          @click="logout"
        >
          <v-icon name="fa-power-off" />{{ t('NavBar.Logout') }}
        </button>
        <RouterLink
          v-else
          :to="{ name: 'login' }"
          class="odc-btn odc-btn--soft odc-btn--rect odc--orange"
          data-testid="navbar-menu-login"
        >
          <v-icon name="fa-unlock-alt" />{{ t('NavBar.Login') }}
        </RouterLink>
      </div>
    </nav>
  </header>
</template>

<style scoped>
/* L'anneau or des boutons odc-* ne se voit pas sur le panneau clair (≈ 1,2:1). Dans la barre sur petit écran, les deux
   tons de base.css : l'or contre le bouton, le brun autour. */
.navbar-mobile :deep(:is(.odc-btn, .odc-round):focus-visible) {
  outline: 3px solid var(--odc-focus-outer);
  outline-offset: 2px;
  box-shadow: 0 0 0 2px var(--odc-focus-inner);
}
</style>
