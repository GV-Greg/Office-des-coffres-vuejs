<script setup>
  import NavMenu from '@/components/NavMenu.vue'
  import AnnouncementBanner from '@/components/AnnouncementBanner.vue'
  import { computed } from 'vue'
  import { RouterLink } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useAuthStore } from '@/stores/authStore'
  import whatsNew from '@/data/whatsNew.json'

  const { t, locale } = useI18n()
  const authStore = useAuthStore()

  function newsOfType(...types) {
    return whatsNew
      .filter((item) => types.includes(item.type) && (item.scope === 'public' || authStore.isLoggedIn))
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date))
  }

  const visibleNews = computed(() => newsOfType('feature'))
  // Le registre porte deux types dans UNE liste, distingués par un badge : « fix » (réparation) et « improvement » (amélioration d'une salle ou d'un module déjà annoncé dans les chroniques —, 11/11/2026).
  const visibleRegistry = computed(() => newsOfType('fix', 'improvement'))

  // Le sens est porté par le TEXTE du badge ; la couleur ne fait que le redoubler (carte claire dans les deux thèmes : mêmes classes en dark:).
  // Les quatre badges ont la MÊME écriture : majuscules, semi-gras, interlettrage léger, 0,65 rem (comme la date à côté et le badge « Nouveau »
  // de la Balance des stocks). C'est du CSS : le texte reste « Avec compte » pour les lecteurs d'écran et les tests.
  // Badges à fond foncé et texte blanc (Greg, 12/12/2026) : les teintes sont celles dont la charte (§ 9) mesure le contraste du texte blanc
  // (blue-600 5,17 ; violet-600 5,70 ; green-700 5,02 ; orange-700 5,18), jamais plus clair.
  // La pastille de la ligne reprend la couleur du badge de SON TYPE, en plus foncé : bleu pour une réparation, violet pour une amélioration (plus contrasté avec le vert de « Avec compte »), que
  // l'entrée demande un compte ou non. Les badges « Avec compte » / « Sans compte » ont la même couleur partout (vert / orange, comme dans les
  // chroniques) : la couleur d'un badge dit toujours la même chose (Greg, 12/12/2026 ; avant : pastille violette pour une entrée « membres »).
  const dotClass = (item) => item.type === 'improvement' ? 'odc--violet' : 'odc--blue'

  const TAG = {
    fix: { key: 'Home.TagFix', cls: 'bg-blue-600 text-white dark:bg-blue-600 dark:text-white' },
    improvement: { key: 'Home.TagImprovement', cls: 'bg-violet-600 text-white dark:bg-violet-600 dark:text-white' },
  }

  function formatNewsDate(dateStr) {
    return new Intl.DateTimeFormat(locale.value === 'fr' ? 'fr-FR' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(dateStr))
  }
</script>

<template>
  <div class="page-card">
    <div class="overflow-y-auto flex flex-col flex-grow">
      <!-- Annonce du site (maintenance à venir) : défile de droite à gauche, sert par l'API, absente sans annonce. -->
      <AnnouncementBanner />
      <!-- Le titre de bienvenue est le h1 de la page et garde son allure d'avant (Greg, 12/12/2026 : « tel quel ») ;
           seul son bleu est devenu l'ardoise du fond sombre (Greg, 13/12/2026). -->
      <i18n-t keypath="Home.WelcomeMessage" tag="h1" scope="global" class="!mt-2 !mb-3 bg-none bg-clip-border text-3xl laptop:text-3xl text-slate-800">
        <template #brand>
          <span class="font-bold text-transparent bg-clip-text bg-gradient-to-br from-orange-400 to-red-600">{{ t('Common.SiteName') }}</span>
        </template>
      </i18n-t>
      <div v-if="!authStore.isLoggedIn" class="flex justify-center mt-4">
        <RouterLink to="/login" class="odc-btn odc-btn--soft odc--orange">
          <v-icon name="fa-unlock-alt" scale="1" />
          {{ t('Home.LoginButton') }}
        </RouterLink>
      </div>
      <div
        v-if="visibleNews.length || visibleFixes.length"
        class="mt-5 max-w-6xl mx-auto w-full px-4 grid grid-cols-1 tablet:grid-cols-2 gap-x-16 gap-y-12"
      >
        <section v-if="visibleNews.length" class="news">
          <h3 id="home-news-title" class="flex items-center gap-2 text-orange-700 dark:text-orange-700 uppercase tracking-widest text-sm font-bold mb-5">
            <v-icon name="gi-scroll-unfurled" scale="1.1" />
            {{ t('Home.News') }}
          </h3>
          <!-- Hauteur plafonnée : la chronique défile dans son cadre au lieu d'allonger la page (et de repousser
               le footer) à chaque entrée. Marge gauche compensée : les pastilles dépassent de la ligne. -->
          <div class="chronicle-scroll max-h-[max(14rem,calc(100vh-28rem))] overflow-y-auto pl-4 -ml-4 pr-3 pb-8" tabindex="0" role="region" aria-labelledby="home-news-title">
          <ol class="relative border-l-2 border-slate-300 dark:border-slate-300 space-y-6">
            <li v-for="item in visibleNews" :key="item.id" class="relative pl-6">
              <span
                class="odc-dot absolute -left-[0.95rem] top-0"
                :class="item.scope === 'private' ? 'odc--green' : 'odc--orange'"
              >
                <v-icon name="gi-bugle-call" />
              </span>
              <div class="flex items-baseline gap-2 flex-wrap">
                <time class="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-600">{{ formatNewsDate(item.date) }}</time>
                <span
                  v-if="item.scope === 'private'"
                  class="text-[0.65rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-green-700 text-white dark:bg-green-700 dark:text-white"
                  data-testid="news-badge-account"
                >
                  {{ t('Home.NewsMembers') }}
                </span>
                <span
                  v-else-if="item.scope === 'public'"
                  class="text-[0.65rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-orange-700 text-white dark:bg-orange-700 dark:text-white"
                  data-testid="news-badge-no-account"
                >
                  {{ t('Home.NewsWithoutAccount') }}
                </span>
              </div>
              <p class="text-slate-800 dark:text-slate-800 text-sm mt-1">
                {{ locale === 'fr' ? item.fr : item.en }}
              </p>
            </li>
          </ol>
          </div>
        </section>
        <section v-if="visibleRegistry.length" class="fixes">
          <h3 id="home-fixes-title" class="flex items-center gap-2 text-slate-600 dark:text-slate-600 uppercase tracking-widest text-sm font-bold mb-5">
            <v-icon name="gi-hammer-nails" scale="1.1" />
            {{ t('Home.RegistryTitle') }}
          </h3>
          <div class="chronicle-scroll max-h-[max(14rem,calc(100vh-28rem))] overflow-y-auto pl-4 -ml-4 pr-3 pb-8" tabindex="0" role="region" aria-labelledby="home-fixes-title">
          <ol class="relative border-l-2 border-slate-300 dark:border-slate-300 space-y-6">
            <li v-for="item in visibleRegistry" :key="item.id" class="relative pl-6" :data-testid="`registry-${item.type}`">
              <span
                class="odc-dot absolute -left-[0.95rem] top-0"
                :class="dotClass(item)"
                :data-testid="`registry-dot-${item.type}`"
              >
                <v-icon name="gi-bugle-call" />
              </span>
              <div class="flex items-baseline gap-2 flex-wrap">
                <time class="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-600">{{ formatNewsDate(item.date) }}</time>
                <span
                  class="text-[0.65rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded"
                  :class="TAG[item.type].cls"
                  data-testid="registry-tag"
                >
                  {{ t(TAG[item.type].key) }}
                </span>
                <span
                  v-if="item.scope === 'private'"
                  class="text-[0.65rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-green-700 text-white dark:bg-green-700 dark:text-white"
                  data-testid="registry-badge-account"
                >
                  {{ t('Home.NewsMembers') }}
                </span>
                <span
                  v-else-if="item.scope === 'public'"
                  class="text-[0.65rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-orange-700 text-white dark:bg-orange-700 dark:text-white"
                  data-testid="registry-badge-no-account"
                >
                  {{ t('Home.NewsWithoutAccount') }}
                </span>
              </div>
              <p class="text-slate-800 dark:text-slate-800 text-sm mt-1">
                {{ locale === 'fr' ? item.fr : item.en }}
              </p>
            </li>
          </ol>
          </div>
        </section>
      </div>
    </div>
    <NavMenu />
  </div>
</template>

<style scoped>
  h1 {
    @apply font-normal
  }

  /* Cadre de la chronique : barre fine (celle du site, sombre et épaisse, est faite pour la page entière) et
     fondu sur les deux dernières rem, qui dit « la liste continue ». Le pb-8 du cadre laisse la dernière
     entrée hors du fondu une fois en bas. Les propriétés standard l'emportent sur ::-webkit-scrollbar. */
  .chronicle-scroll {
    scrollbar-width: thin;
    scrollbar-color: #94a3b8 transparent; /* slate-400, 2,45:1 contre la carte : voulu par Greg, sous les 3:1 de WCAG 1.4.11 */
    -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 2rem), transparent);
    mask-image: linear-gradient(to bottom, #000 calc(100% - 2rem), transparent);
  }
</style>