<script setup>
/*
  imports
*/
  import { RouterView } from 'vue-router'
  import { ref, computed, provide } from 'vue'
  import { useI18n } from 'vue-i18n'
  import NavMenu from '../../../components/NavMenu.vue'
  import ModuleMenu from '@/components/ModuleMenu.vue'
  import InnerPageLoader from '@/components/loading/InnerPageLoader.vue'
  import HelpModal from '@/components/HelpModal.vue'
  import { useAuthStore } from '@/stores/authStore'
  import useCustomsAccess from '@/use/useCustomsAccess'
  
  const { t } = useI18n()
  const authStore = useAuthStore()

  // Registre de douane : le lien n'apparaît qu'à qui l'Office connaît un rôle dans la sécurité d'une province — la règle vient de l'API
  // (GET characters/{id}/customs-access), jamais recalculée ici.
  const { access, ready } = useCustomsAccess(() => (authStore.isLoggedIn ? authStore.activeCharacter?.id : null))
  const canOpenCustoms = computed(() => !!access.value)
  // Table des douanes (vue d'ensemble de la province) : seulement si le serveur dit AU MOINS DEUX villes lisibles (un maire simple a le Registre pour sa ville) — jamais recalculé ici.
  const canOpenTable = computed(() => (access.value?.readable_cities?.length ?? 0) >= 2)

  // La page principale du module lit les mêmes droits : pas de second appel.
  provide('securityCanOpenCustoms', canOpenCustoms)
  provide('securityCanOpenTable', canOpenTable)
  provide('securityAccessReady', ready)

  // Aides « i » du menu (même gabarit que les modules d'Économie) : une modale par page.
  const showGuetHelp = ref(false)
  const showCustomsHelp = ref(false)
  const showTableHelp = ref(false)
  const guetHelpSteps = computed(() => [1, 2, 3, 4, 5, 6].map(n => t(`Security.HelpStep${n}`)))
  const customsHelpSteps = computed(() => [1, 2, 3, 4, 5].map(n => t(`SecurityCustoms.HelpStep${n}`)))
  const tableHelpSteps = computed(() => [1, 2, 3, 4].map(n => t(`SecurityCustomsTable.HelpStep${n}`)))
  </script>

<template>
  <div class="page-card">
    <div class="w-full flex flex-col laptop:flex-row flex-grow mb-2">
      <ModuleMenu :ready="ready" min-height="3rem" icon-class="text-rose-600">
        <template #title>
          <RouterLink :to="{ name: 'security-home' }" class="module-menu-title text-rose-600 hover:opacity-80 transition-opacity">{{ t('Security.Title') }}</RouterLink>
        </template>
          <div class="inline-flex items-center gap-1.5">
            <RouterLink :to="{ name: 'security-guet'}" class="inline-flex items-center font-bold text-rose-700">
              <v-icon name="gi-chest" scale="2" class="mr-1"/>
              {{ t('Security.EntriesExits') }}
            </RouterLink>
            <button type="button" class="help-btn text-slate-600 dark:text-slate-600 hover:text-rose-600 dark:hover:text-rose-500"
                    :aria-label="t('Security.HelpButton')" :title="t('Security.HelpButton')" data-testid="guet-help" @click="showGuetHelp = true">
              <v-icon name="fa-info-circle" scale="0.9" />
            </button>
          </div>
          <div v-if="canOpenCustoms" class="inline-flex items-center gap-1.5 mt-2">
            <RouterLink :to="{ name: 'security-customs' }" class="inline-flex items-center font-bold text-rose-700" data-testid="customs-link">
              <v-icon name="gi-chest" scale="2" class="mr-1"/>
              {{ t('SecurityCustoms.Link') }}
            </RouterLink>
            <button type="button" class="help-btn text-slate-600 dark:text-slate-600 hover:text-rose-600 dark:hover:text-rose-500"
                    :aria-label="t('SecurityCustoms.HelpButton')" :title="t('SecurityCustoms.HelpButton')" data-testid="customs-help" @click="showCustomsHelp = true">
              <v-icon name="fa-info-circle" scale="0.9" />
            </button>
          </div>
          <div v-if="canOpenTable" class="inline-flex items-center gap-1.5 mt-2">
            <RouterLink :to="{ name: 'security-customs-table' }" class="inline-flex items-center font-bold text-rose-700" data-testid="customs-table-link">
              <v-icon name="gi-chest" scale="2" class="mr-1"/>
              {{ t('SecurityCustomsTable.Link') }}
            </RouterLink>
            <button type="button" class="help-btn text-slate-600 dark:text-slate-600 hover:text-rose-600 dark:hover:text-rose-500"
                    :aria-label="t('SecurityCustomsTable.HelpButton')" :title="t('SecurityCustomsTable.HelpButton')" data-testid="customs-table-help" @click="showTableHelp = true">
              <v-icon name="fa-info-circle" scale="0.9" />
            </button>
          </div>
      </ModuleMenu>
      <div class="w-full laptop:w-auto laptop:flex-1 laptop:min-w-0 mt-2 laptop:mt-0 laptop:ml-2 p-1">
        <InnerPageLoader accent="rose"><RouterView /></InnerPageLoader>
      </div>
    </div>
    <NavMenu />
    <HelpModal
      :show="showGuetHelp"
      :title="t('Security.HelpTitle')"
      :purpose="t('Security.HelpPurpose')"
      :overview="t('Security.HelpOverview')"
      :steps="guetHelpSteps"
      @close="showGuetHelp = false"
    />
    <HelpModal
      :show="showCustomsHelp"
      :title="t('SecurityCustoms.HelpTitle')"
      :purpose="t('SecurityCustoms.HelpPurpose')"
      :overview="t('SecurityCustoms.HelpOverview')"
      :steps="customsHelpSteps"
      @close="showCustomsHelp = false"
    />
    <HelpModal
      :show="showTableHelp"
      :title="t('SecurityCustomsTable.HelpTitle')"
      :purpose="t('SecurityCustomsTable.HelpPurpose')"
      :overview="t('SecurityCustomsTable.HelpOverview')"
      :steps="tableHelpSteps"
      @close="showTableHelp = false"
    />
  </div>
</template>