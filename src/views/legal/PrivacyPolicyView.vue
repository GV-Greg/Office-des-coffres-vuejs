<script setup>
  import { computed } from 'vue'
  import { RouterLink, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import SelectorMenu from '@/components/SelectorMenu.vue'
  import { goBackOrWelcome } from '@/modules/goBackOrWelcome'
  import { DATA_PAGE_SECTIONS } from '@/modules/dataPageSections'
  import { formatLegalDate } from '@/modules/legalDate'

  const { t, tm, rt, locale } = useI18n()
  const router = useRouter()

  // Obfuscation `[at]` uniquement nécessaire dans le JSON source (voir project_vue_i18n_at_symbol_bug).
  const contactEmail = computed(() => t('Legal.Common.Contact.Email').replace('[at]', '@'))

  // Date de dernière publication du contenu de cette politique — à mettre à jour manuellement
  // à chaque modification substantielle (Legal.Privacy.Section10 / draft).
  // Date de la dernière modification (le jour du commit : la PR est fusionnée peu après). La page « Vos
  // données » (DataPageView.vue) tient sa propre date, qui n'a pas à suivre celle-ci.
  const LAST_UPDATED = '2026-12-17'
  const lastUpdated = computed(() => formatLegalDate(LAST_UPDATED, locale.value))

  const accountFields = computed(() => tm('Legal.Privacy.Section3.AccountFields'))
  const characterFields = computed(() => tm('Legal.Privacy.Section3.CharacterFields'))
  const dataRows = computed(() => tm('Legal.Privacy.Section4.Rows'))
  const mineRegistryFields = computed(() => tm('Legal.Privacy.Section3.MineRegistryFields'))
  const minePricesFields = computed(() => tm('Legal.Privacy.Section3.MinePricesFields'))
  const birthFields = computed(() => tm('Legal.Privacy.Section3.BirthFields'))
const financeFields = computed(() => tm('Legal.Privacy.Section3.FinanceFields'))
  const animFields = computed(() => tm('Legal.Privacy.Section3.AnimFields'))
  const animActivities = computed(() => tm('Legal.Privacy.Section3.AnimActivities'))
  const inventoryFields = computed(() => tm('Legal.Privacy.Section3.InventoryFields'))
  const securityFields = computed(() => tm('Legal.Privacy.Section3.SecurityFields'))
  const rights = computed(() => tm('Legal.Privacy.Section7.Rights'))
  const measures = computed(() => tm('Legal.Privacy.Section8.Measures'))
</script>

<template>
  <div class="page-container relative">
    <div class="absolute top-4 right-4">
      <SelectorMenu />
    </div>

    <div class="flex flex-col items-center px-4 pt-16 tablet:pt-24 pb-16">
      <div class="max-w-3xl w-full space-y-6">
        <button
          type="button"
          class="odc-btn odc-btn--soft odc-btn--sm odc--slate"
          @click="goBackOrWelcome(router)"
        >
          <v-icon name="fa-reply" aria-hidden="true" />
          {{ t('Common.SiteName') }}
        </button>

        <h1>{{ t('Legal.Privacy.PageTitle') }}</h1>

        <div
          data-testid="privacy-policy-content"
          class="bg-white dark:bg-gray-800 text-slate-800 dark:text-white rounded-lg shadow-md p-6 tablet:p-10 space-y-8"
        >
          <p>
            <i18n-t keypath="Legal.Privacy.Preamble" scope="global">
              <template #cookiesLink>
                <RouterLink
                  :to="{ name: 'legal-cookies' }"
                  data-testid="cookies-policy-link"
                  class="underline text-blue-600 dark:text-blue-400"
                >{{ t('Legal.Privacy.CookiesPolicyLink') }}</RouterLink>
              </template>
            </i18n-t>
          </p>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section1.Title') }}</h3>
            <p>{{ t('Legal.Privacy.Section1.Content') }}</p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section2.Title') }}</h3>
            <ul class="list-none space-y-1">
              <li><strong>{{ t('Legal.Common.Contact.NameLabel') }}</strong> : {{ t('Legal.Common.Contact.Name') }}</li>
              <li><strong>{{ t('Legal.Common.Contact.AddressLabel') }}</strong> : {{ t('Legal.Common.Contact.Address') }}</li>
              <li>
                <strong>{{ t('Legal.Common.Contact.EmailLabel') }}</strong> :
                <a :href="`mailto:${contactEmail}`" class="underline text-blue-600 dark:text-blue-400">{{ contactEmail }}</a>
              </li>
            </ul>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section3.Title') }}</h3>
            <p>{{ t('Legal.Privacy.Section3.Intro') }}</p>

            <p class="mt-4">{{ t('Legal.Privacy.Section3.AccountFieldsIntro') }}</p>
            <ul class="list-disc list-inside space-y-1">
              <li v-for="(field, index) in accountFields" :key="`account-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <p class="mt-4">{{ t('Legal.Privacy.Section3.CharacterFieldsIntro') }}</p>
            <ul class="list-disc list-inside space-y-1">
              <li v-for="(field, index) in characterFields" :key="`character-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <!-- Registre des mines (validé le 06/10/2026) : posé AVANT l'ouverture de
                 l'écriture — une règle ne s'applique qu'après que le texte la dit. -->
            <p class="mt-4">{{ t('Legal.Privacy.Section3.MineRegistryIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-mine-registry">
              <li v-for="(field, index) in mineRegistryFields" :key="`mine-registry-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <!-- Prix des mines de la province (validé le 16/10/2026). -->
            <p class="mt-4">{{ t('Legal.Privacy.Section3.MinePricesIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-mine-prices">
              <li v-for="(field, index) in minePricesFields" :key="`mine-prices-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <p class="mt-4">{{ t('Legal.Privacy.Section3.BirthIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-births">
              <li v-for="(field, index) in birthFields" :key="`birth-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <!-- Registre financier (texte validé par Greg, échange module-finances 28 et 29, 17/12/2026). -->
            <p class="mt-4">{{ t('Legal.Privacy.Section3.FinanceIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-finance">
              <li v-for="(field, index) in financeFields" :key="`finance-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <!-- Animation (Décode le code, Grille des lots) : UN chapitre commun aux activités, une phrase
                 par activité pour ce qui les distingue. Texte analysé
                 par Cowork (11/11/2026). Un type d'activité de plus = une ligne
                 dans `AnimActivities`, pas un bloc de plus. Remplace le bloc « Décode le code » (28/10/2026). -->
            <p class="mt-4">{{ t('Legal.Privacy.Section3.AnimIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-anim">
              <li v-for="(field, index) in animFields" :key="`anim-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>
            <p class="mt-2">{{ t('Legal.Privacy.Section3.AnimNote') }}</p>
            <p class="mt-2">{{ t('Legal.Privacy.Section3.AnimActivitiesIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-anim-activities">
              <li v-for="(field, index) in animActivities" :key="`anim-activity-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>

            <!-- Gestion des stocks (inventaires) : texte de Cowork, validé par Greg le 11/11/2026. Phrase d'accès de l'éditeur : la
                 « formulation retenue » de la stratégie des données utilisateur -->
            <p class="mt-4">{{ t('Legal.Privacy.Section3.InventoryIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-inventory">
              <li v-for="(field, index) in inventoryFields" :key="`inventory-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>
            <p class="mt-2">{{ t('Legal.Privacy.Section3.InventoryNote') }}</p>

            <!-- La Salle des gardes (module Sécurité) : texte de Cowork du 22/11/2026, repris par la v2 de Claude Code
 et validée par Greg. Premier module qui conserve des
                 pseudos de tiers sans compte : durée sans limite assumée au §5, aucune procédure de retrait annoncée
                 (Greg, 22/11/2026), inconsultabilité par l'éditeur gardée par SecurityNotConsultableTest côté backend. -->
            <p class="mt-4">{{ t('Legal.Privacy.Section3.SecurityIntro') }}</p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-security">
              <li v-for="(field, index) in securityFields" :key="`security-${index}`">
                <strong>{{ rt(field.Label) }}</strong> — {{ rt(field.Text) }}
              </li>
            </ul>
            <p class="mt-2">{{ t('Legal.Privacy.Section3.SecurityNote') }}</p>

            <!-- Une ligne par outil, avec son lien. AJOUT seulement : les énumérations de la politique
                 (§4, §5, §6) ne perdent jamais une ligne, la page porte l'usage et le contenu de
                 chaque outil et renvoie ici pour la durée et les destinataires (fil
                 pages-donnees-joueur, 06 et 07, version B choisie par Greg le 06/10/2026). -->
            <p class="mt-4">
              <i18n-t keypath="Legal.Privacy.Section3.ToolsIntro" scope="global">
                <template #dataLink>
                  <RouterLink :to="{ name: 'legal-data' }" class="underline text-blue-600 dark:text-blue-400">{{ t('Legal.Privacy.DataPageLink') }}</RouterLink>
                </template>
              </i18n-t>
            </p>
            <ul class="list-disc list-inside space-y-1" data-testid="privacy-tools-links">
              <li v-for="section in DATA_PAGE_SECTIONS" :key="section.id">
                <RouterLink :to="{ name: 'legal-data', hash: `#${section.id}` }" class="underline text-blue-600 dark:text-blue-400">
                  {{ t(`Legal.Data.${section.key}.Title`) }}
                </RouterLink>
              </li>
            </ul>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section4.Title') }}</h3>
            <div class="overflow-x-auto">
              <table class="w-full text-sm border-collapse">
                <thead class="from-orange-700 to-red-700 text-white">
                  <tr class="border-b border-slate-200 dark:border-slate-600">
                    <th class="text-left py-2 pr-4">{{ t('Legal.Privacy.Section4.Headers.Data') }}</th>
                    <th class="text-left py-2 pr-4">{{ t('Legal.Privacy.Section4.Headers.Purpose') }}</th>
                    <th class="text-left py-2">{{ t('Legal.Privacy.Section4.Headers.LegalBasis') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(row, index) in dataRows"
                    :key="index"
                    class="border-b border-slate-100 dark:border-slate-700"
                  >
                    <td class="py-2 pr-4">{{ rt(row.Data) }}</td>
                    <td class="py-2 pr-4">{{ rt(row.Purpose) }}</td>
                    <td class="py-2">{{ rt(row.LegalBasis) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="mt-4">{{ t('Legal.Privacy.Section4.NoCommercialUse') }}</p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section5.Title') }}</h3>
            <ul class="list-disc list-inside space-y-2">
              <li>{{ t('Legal.Privacy.Section5.ActiveAccount') }}</li>
              <li>{{ t('Legal.Privacy.Section5.InactiveAccount') }}</li>
              <li>{{ t('Legal.Privacy.Section5.UnverifiedAccount') }}</li>
              <li>{{ t('Legal.Privacy.Section5.PasswordReset') }}</li>
              <li>{{ t('Legal.Privacy.Section5.DeletedAccount') }}</li>
              <li>{{ t('Legal.Privacy.Section5.Mandates') }}</li>
              <li>{{ t('Legal.Privacy.Section5.MineRegistry') }}</li>
            <li>{{ t('Legal.Privacy.Section5.MinePrices') }}</li>
              <li>{{ t('Legal.Privacy.Section5.Births') }}</li>
              <li>{{ t('Legal.Privacy.Section5.Finance') }}</li>
              <li>{{ t('Legal.Privacy.Section5.Animation', { email: contactEmail }) }}</li>
              <li>{{ t('Legal.Privacy.Section5.Inventory') }}</li>
              <li>{{ t('Legal.Privacy.Section5.Security') }}</li>
              <li>{{ t('Legal.Privacy.Section5.TechnicalLogs') }}</li>
              <li>{{ t('Legal.Privacy.Section5.DeletionLog') }}</li>
            </ul>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section6.Title') }}</h3>
            <ul class="list-disc list-inside space-y-2">
              <li>{{ t('Legal.Privacy.Section6.Yourself') }}</li>
              <li>{{ t('Legal.Privacy.Section6.Editor') }}</li>
              <li>{{ t('Legal.Privacy.Section6.AdminJournal') }}</li>
              <li>{{ t('Legal.Privacy.Section6.CouncilOffices') }}</li>
              <li>{{ t('Legal.Privacy.Section6.ProvincePlayers') }}</li>
              <!-- Avant « Personne d'autre en dehors de ce qui précède », qui clôt l'énumération. -->
              <li>{{ t('Legal.Privacy.Section6.MineRegistryHolders') }}</li>
            <li>{{ t('Legal.Privacy.Section6.MinePricesHolders') }}</li>
              <li>{{ t('Legal.Privacy.Section6.BirthsHolders') }}</li>
              <li>{{ t('Legal.Privacy.Section6.FinanceHolders') }}</li>
              <li>{{ t('Legal.Privacy.Section6.AnimationHolders') }}</li>
              <li>{{ t('Legal.Privacy.Section6.InventoryHolders') }}</li>
              <li>{{ t('Legal.Privacy.Section6.SecurityHolders') }}</li>
              <li>{{ t('Legal.Privacy.Section6.NoOneElse') }}</li>
            </ul>
            <p class="mt-4">{{ t('Legal.Privacy.Section6.Hosting') }}</p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section7.Title') }}</h3>
            <p>{{ t('Legal.Privacy.Section7.Intro') }}</p>
            <ul class="list-disc list-inside space-y-1 mt-2">
              <li v-for="(right, index) in rights" :key="index">
                <strong>{{ rt(right.Label) }}</strong> — {{ rt(right.Text) }}
              </li>
              <li>
                <i18n-t keypath="Legal.Privacy.Section7.Complaint" scope="global">
                  <template #apdLink>
                    <a
                      href="https://www.autoriteprotectiondonnees.be"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="underline text-blue-600 dark:text-blue-400"
                    >APD</a>
                  </template>
                </i18n-t>
              </li>
            </ul>
            <p class="mt-4">
              <i18n-t keypath="Legal.Privacy.Section7.HowToExercise" scope="global">
                <template #email>
                  <a :href="`mailto:${contactEmail}`" class="underline text-blue-600 dark:text-blue-400">{{ contactEmail }}</a>
                </template>
              </i18n-t>
            </p>
            <p class="mt-4" data-testid="privacy-security-third-party">{{ t('Legal.Privacy.Section7.SecurityThirdParty') }}</p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section8.Title') }}</h3>
            <p>{{ t('Legal.Privacy.Section8.Intro') }}</p>
            <ul class="list-disc list-inside space-y-1 mt-2">
              <li v-for="(measure, index) in measures" :key="index">{{ rt(measure) }}</li>
            </ul>
            <p class="mt-4">{{ t('Legal.Privacy.Section8.BreachNotice') }}</p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section9.Title') }}</h3>
            <p>
              <i18n-t keypath="Legal.Privacy.Section9.Content" scope="global">
                <template #cookiesLink>
                  <RouterLink
                    :to="{ name: 'legal-cookies' }"
                    data-testid="cookies-policy-link"
                    class="underline text-blue-600 dark:text-blue-400"
                  >{{ t('Legal.Privacy.CookiesPolicyLink') }}</RouterLink>
                </template>
              </i18n-t>
            </p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section10.Title') }}</h3>
            <p>{{ t('Legal.Privacy.Section10.Content') }}</p>
          </section>

          <section>
            <h3 aria-level="2">{{ t('Legal.Privacy.Section11.Title') }}</h3>
            <p>
              <i18n-t keypath="Legal.Privacy.Section11.Content" scope="global">
                <template #email>
                  <a :href="`mailto:${contactEmail}`" class="underline text-blue-600 dark:text-blue-400">{{ contactEmail }}</a>
                </template>
              </i18n-t>
            </p>
          </section>

          <p class="text-sm text-slate-500 dark:text-slate-400 pt-4 border-t border-slate-200 dark:border-slate-600">
            {{ t('Legal.Privacy.LastUpdated', { date: lastUpdated }) }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
