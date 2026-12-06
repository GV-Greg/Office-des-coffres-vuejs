<script setup>
  import { ref, nextTick, watch, onBeforeUnmount } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { http } from '@/api'
  import useMaintenance, { clearBypass, isMaintenanceError } from '@/use/useMaintenance'
  import { tryBypass } from '@/use/maintenanceProbe'
  import GateIllustration from '@/components/loading/GateIllustration.vue'
  import logoVertical from '@/assets/logo/logo-vertical.svg'

  /*
    Mode maintenance (18/11/2026) : deux pièces, une seule monture dans App.vue.
    - La page de maintenance : plein écran, le logo de l'Office (Greg, 18/11/2026), la porte de la salle et un message, sans lien ni navigation. Embarquée dans
      l'application, elle s'affiche sans aucun appel à l'API (celle-ci répond 503). La langue est celle déjà appliquée par
      main.js (préférence mémorisée, sinon navigateur) — l'API n'est pas consultée.
    - Un liseré pour l'administrateur qui a tapé le secret dans le champ de cette page : il voit l'Office alors qu'il est fermé au
      public, et doit le savoir (et pouvoir en sortir).
  */
  const { t } = useI18n()
  const { isMaintenance, hasBypass } = useMaintenance()

  // Rouverture : on sonde une route publique toute légère ; dès qu'elle répond autrement que par la
  // maintenance, on recharge — l'interface retrouve l'Office sans que le joueur ait à y penser.
  const POLL_MS = 30000
  let timer = null

  const probe = async () => {
    try {
      await http.get('anim/activity-types')
      window.location.reload()
    } catch (error) {
      // Toujours fermé (l'intercepteur de api.js garde la page), ou réseau coupé : on retente.
      if (!isMaintenanceError(error)) return
    }
  }

  const stopPolling = () => {
    clearInterval(timer)
    timer = null
  }

  watch(isMaintenance, (active) => {
    stopPolling()
    if (active) timer = setInterval(probe, POLL_MS)
  }, { immediate: true })

  onBeforeUnmount(stopPolling)

  const leaveBypass = () => {
    clearBypass()
    window.location.reload()
  }

  // Accès administrateur depuis la page elle-même (Greg, 18/11/2026) : un lien discret ouvre un champ ; le secret tapé est échangé
  // auprès de l'API contre un cookie HttpOnly (maintenanceProbe.tryBypass), puis la page se recharge sur le site. Le site ne garde
  // jamais le secret (06/12/2026) : il est vidé du champ dès la réponse, bonne ou mauvaise.
  const adminOpen = ref(false)
  const secret = ref('')
  const busy = ref(false)
  const error = ref('')
  const secretInput = ref(null)

  const openAdmin = async () => {
    adminOpen.value = true
    await nextTick()
    secretInput.value?.focus()
  }

  const submitAdmin = async () => {
    if (busy.value || !secret.value) return
    busy.value = true
    error.value = ''
    const result = await tryBypass(secret.value)
    busy.value = false
    if (result === 'ok') {
      window.location.reload()
      return
    }
    error.value = result === 'error' ? 'NetworkError' : 'Refused'
    secret.value = ''
    secretInput.value?.focus()
  }
</script>

<template>
  <div
    v-if="isMaintenance"
    class="fixed inset-0 z-[10000] overflow-y-auto bg-slate-200 dark:bg-slate-800"
    role="status"
    data-testid="maintenance-page"
  >
    <!-- Défilement possible (petit écran, texte long) : le centrage est porté par ce conteneur, qui prend au moins la hauteur de l'écran. -->
    <div class="min-h-full flex flex-col items-center justify-center gap-6 px-4 py-8 text-center">
      <img :src="logoVertical" :alt="t('Common.SiteName')" class="h-32 tablet:h-40 w-auto" data-testid="maintenance-logo">
      <GateIllustration accent="violet" />
      <h1 class="text-3xl font-bold text-slate-900 dark:text-slate-50">{{ t('Maintenance.Title') }}</h1>
      <!-- dark: répété sur chaque <p>, la règle globale `.dark p` écraserait la couleur. -->
      <p class="max-w-md text-lg text-slate-700 dark:text-slate-200">{{ t('Maintenance.Message') }}</p>
      <!-- Le descriptif de l'accueil (Welcome.Intro / Welcome.Access), mis au futur : l'Office rouvre bientôt (Greg, 18/11/2026). -->
      <div class="max-w-xl space-y-3">
        <p class="italic text-slate-800 dark:text-slate-200" data-testid="maintenance-intro">{{ t('Maintenance.Intro') }}</p>
        <p class="text-sm text-slate-700 dark:text-slate-300" data-testid="maintenance-access">{{ t('Maintenance.Access') }}</p>
      </div>
      <!-- Le descriptif non officiel de l'accueil (Welcome.Disclaimer), nom du jeu en texte simple : la page n'a ni lien ni navigation. -->
      <i18n-t keypath="Welcome.Disclaimer" tag="p" scope="global" class="max-w-md text-xs text-slate-700 dark:text-slate-200" data-testid="maintenance-descriptor">
        <template #link>Renaissance Kingdoms</template>
      </i18n-t>

      <!-- Accès administrateur : un lien discret, puis un champ. Le secret n'est écrit nulle part dans le site (il serait lisible de tous). -->
      <div class="text-sm" data-testid="maintenance-admin">
        <button
          v-if="!adminOpen"
          type="button"
          class="underline text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-50"
          aria-controls="maintenance-admin-form"
          :aria-expanded="adminOpen"
          data-testid="maintenance-admin-toggle"
          @click="openAdmin"
        >{{ t('Maintenance.Admin.Link') }}</button>
        <form
          v-else
          id="maintenance-admin-form"
          class="flex flex-col items-center gap-2"
          data-testid="maintenance-admin-form"
          @submit.prevent="submitAdmin"
        >
          <label for="maintenance-secret" class="text-slate-800 dark:text-slate-200">{{ t('Maintenance.Admin.Label') }}</label>
          <div class="flex items-center gap-2">
            <input
              id="maintenance-secret"
              ref="secretInput"
              v-model="secret"
              type="password"
              autocomplete="off"
              spellcheck="false"
              class="w-64 rounded border border-slate-500 bg-white px-3 py-1.5 text-slate-900"
              data-testid="maintenance-admin-input"
            >
            <button
              type="submit"
              class="odc-btn odc-btn--soft odc--slate odc-btn--sm"
              :disabled="busy || !secret"
              data-testid="maintenance-admin-submit"
            >{{ t('Maintenance.Admin.Submit') }}</button>
          </div>
          <!-- dark: répété sur chaque <p>, la règle globale `.dark p` écraserait la couleur. -->
          <p class="max-w-sm text-xs text-slate-700 dark:text-slate-300" data-testid="maintenance-admin-hint">{{ t('Maintenance.Admin.Hint') }}</p>
          <p v-if="error" role="alert" class="text-red-800 dark:text-red-300" data-testid="maintenance-admin-error">{{ t('Maintenance.Admin.' + error) }}</p>
        </form>
      </div>
    </div>
  </div>

  <div
    v-if="hasBypass"
    class="fixed bottom-0 left-0 right-0 z-[10001] flex flex-wrap items-center justify-center gap-3 px-4 py-2 bg-yellow-200 text-yellow-950 border-t-2 border-yellow-600"
    data-testid="maintenance-bypass-banner"
  >
    <span class="text-sm font-semibold">{{ t('Maintenance.BypassBanner') }}</span>
    <button type="button" class="odc-btn odc-btn--soft odc--slate odc-btn--sm" data-testid="maintenance-bypass-leave" @click="leaveBypass">
      {{ t('Maintenance.BypassLeave') }}
    </button>
  </div>
</template>
