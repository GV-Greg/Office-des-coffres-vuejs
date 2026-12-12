<script setup>
import { useI18n } from "vue-i18n";
import { useCookieStore } from '@/stores/cookieStore';
import { onMounted, ref, computed } from 'vue';
import { push } from 'notivue';
import CookiesModal from './CookiesModal.vue';

const { t } = useI18n();
const cookieStore = useCookieStore();
const showBanner = ref(false);

// Une seule catégorie visible : les préférences (thème, langue, saisies mémorisées).
// L'ancienne catégorie "Session" a disparu — le jeton d'auth est strictement nécessaire
// au service demandé, donc exempté de consentement et documenté comme tel dans la
// politique. Voir ODC-strategie-cookies.md.
const preferences = computed(() => [
  {
    title: t('Cookies.Preferences.Comfort.Title'),
    description: t('Cookies.Preferences.Comfort.Description'),
    items: [
      {
        label: t('Cookies.Preferences.Comfort.Label'),
        value: 'preferences',
        isRequired: false,
      },
    ],
  },
]);

// La bannière s'affiche tant qu'aucun choix n'a été fait, ET quand le choix date de plus de six mois (recommandation CNIL :
// `needsRenewal()` du magasin, qui n'était appelée nulle part — corrections du contrôleur, lot 4). Une action, pas un getter :
// elle se réévalue à chaque appel. Le choix ancien reste en vigueur tant que la personne n'a pas répondu.
const bannerNeeded = () => !cookieStore.hasUserChoice || cookieStore.needsRenewal();

// Un choix existe déjà : c'est un rappel, pas une première demande (le texte le dit).
const isRenewal = computed(() => showBanner.value && cookieStore.hasUserChoice);

const handleAcceptAll = () => {
  cookieStore.acceptPreferences();
  showBanner.value = false;
};

const handleDeclineAll = () => {
  cookieStore.declinePreferences();
  showBanner.value = false;
};

// Gérer la fermeture de la modale sans sauvegarder. La bannière ne doit réapparaître
// que si l'utilisateur n'a encore jamais répondu (choiceMadeAt null) ou si son choix est à renouveler —
// sinon "Annuler" depuis la modale ouverte via NavBar/ProfilView (post-choix récent) la ferait réapparaître à tort.
const handleModalClose = () => {
  cookieStore.closePreferencesModal();
  showBanner.value = bannerNeeded();
};

// Sauvegarder les préférences depuis la modale
const handleSavePreferences = (selectedCookies) => {
  const saved = cookieStore.setConsent(selectedCookies.includes('preferences'));
  cookieStore.closePreferencesModal();
  showBanner.value = false;

  if (saved) {
    push.success(t('Cookies.Saved'));
  } else {
    push.error(t('Cookies.SaveError'));
  }
};

onMounted(() => {
  cookieStore.initializeCookies();
  showBanner.value = bannerNeeded();
});
</script>

<template>
  <Transition name="slide-up">
    <div v-if="showBanner" class="fixed bottom-0 left-0 right-0 px-4 py-5 bg-slate-300 dark:bg-slate-900 shadow-lg z-50">
      <div class="max-w-screen-desktop mx-auto">
        <!-- Mise en page (12/12/2026, demande de Greg) : texte aligné à gauche sur une colonne de lecture, boutons regroupés à
             droite et centrés en hauteur à partir de laptop. Sur téléphone : le texte, « Refuser » et « Accepter » côte à côte
             de même largeur, puis « Gérer mes préférences » sur toute la largeur. La même pour la première visite et le rappel. -->
        <div class="flex flex-col laptop:flex-row laptop:items-center laptop:justify-between gap-4 laptop:gap-8">
          <div class="text-left text-slate-700 dark:text-slate-200 laptop:flex-1">
            <!-- Couleur explicite : le bleu-800 hérité des <h2> du site était illisible sur le fond
                 slate-900 de la bannière en thème sombre. -->
            <!-- `text-left` sur le titre ET le paragraphe : une règle globale des <h2> du site les centre. -->
            <h2 class="text-left text-balance text-lg font-semibold mb-1 text-slate-800 dark:text-slate-100">{{ t(isRenewal ? 'Cookies.Banner.RenewalTitle' : 'Cookies.Banner.Title') }}</h2>
            <!-- `whitespace-pre-line` : le rappel écrit sa seconde phrase sur sa propre ligne (un « \n » dans le texte). -->
            <p class="text-left text-pretty text-sm leading-relaxed whitespace-pre-line">{{ t(isRenewal ? 'Cookies.Banner.RenewalDescription' : 'Cookies.Banner.Description') }}</p>
          </div>

          <!-- Boutons odc-* (27/09/2026). « Refuser » et « Accepter » au MÊME niveau et dans le
               même style : la CNIL demande un refus aussi simple et visible que l'acceptation —
               l'ancien rouge « danger » présentait le refus comme une faute. « Gérer mes
               préférences » au même niveau, en standard ardoise (charte §6.6). Sous laptop, la grille met « Gérer » en dernier
               (order-3) ; à partir de laptop, il revient en premier (l'ordre du DOM). -->
          <div class="grid grid-cols-2 gap-3 laptop:flex laptop:flex-none laptop:items-center">
            <button type="button" class="odc-btn odc-btn--soft odc--slate col-span-2 order-3 laptop:order-none" @click="cookieStore.openPreferencesModal()">
              <v-icon name="fa-sliders-h" />
              {{ t('Cookies.Button.Preferences') }}
            </button>
            <button type="button" class="odc-btn odc-btn--soft odc--slate" @click="handleDeclineAll">
              {{ t('Cookies.Button.Decline') }}
            </button>
            <button type="button" class="odc-btn odc-btn--soft odc--slate" @click="handleAcceptAll">
              {{ t('Cookies.Button.Accept') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>

  <!-- Modal des préférences -->
  <CookiesModal
    :show="cookieStore.isPreferencesModalOpen"
    :preferences="preferences"
    @close="handleModalClose"
    @save="handleSavePreferences"
  />
</template>

<style scoped>
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.3s ease-out;
}

.slide-up-enter-from {
  transform: translateY(100%);
  opacity: 0;
}

.slide-up-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
</style>