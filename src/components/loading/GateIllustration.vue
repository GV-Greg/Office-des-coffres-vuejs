<script setup>
  import { computed } from 'vue'
  import { accentOf } from '@/modules/moduleAccents'

  /*
    Le portique de la salle (overlay global : on ENTRE dans la pièce ; le coffre est réservé à l'intérieur de la page).
    Même langage que l'ancien overlay : une silhouette game-icons d'une seule couleur (`gi-dungeon-gate`, l'arche aux deux
    torches), sa lueur et son ombre chaude. Il est visible DÈS la première image et finit de surgir en 150 ms : c'est la durée minimale
    du portique (Greg, 15/12/2026), une page prête ne coupe donc pas son apparition. La lueur ne pulse (2 fois, puis fixe) que si la
    page tarde : rien en boucle (charte §8). Couleur de l'entrée du menu (foncée en clair, claire en sombre).
    Maquette : proposition « Le portique aux torches ».
  */
  const props = defineProps({ accent: { type: String, default: 'orange' } })
  const vars = computed(() => {
    const { tint, rgb, face } = accentOf(props.accent)
    return { '--gate-ink': face, '--gate-ink-dark': tint, '--gate-rgb': rgb }
  })
</script>

<template>
  <div class="gate" :style="vars" aria-hidden="true">
    <span class="glow"><i /></span>
    <v-icon name="gi-dungeon-gate" scale="6" class="icon" />
  </div>
</template>

<style scoped>
  .gate { position: relative; display: grid; place-items: center; width: 160px; height: 160px; }
  .icon { position: relative; color: var(--gate-ink); filter: drop-shadow(0 0 12px rgba(var(--gate-rgb), 0.5)); animation: gate-in 0.15s ease-out 1 both; }
  .glow { position: absolute; width: 128px; height: 128px; border-radius: 50%; filter: blur(24px); pointer-events: none;
    background: radial-gradient(circle, rgba(var(--gate-rgb), 0.55) 0%, rgba(var(--gate-rgb), 0.3) 45%, transparent 70%); }
  /* Deux pulsations puis la lueur reste fixe. */
  .glow i { position: absolute; inset: 0; border-radius: 50%; background: inherit; animation: gate-pulse 0.8s ease-in-out 0.3s 2 alternate both; }
  @keyframes gate-in { from { transform: scale(0.9); opacity: 0.6; } to { transform: none; opacity: 1; } }
  @keyframes gate-pulse { from { transform: scale(0.9); opacity: 0.6; } to { transform: scale(1.15); opacity: 1; } }
</style>

<!-- Hors `scoped` : `:global(.dark) .icon` est compilé en `.dark { … }` seul (la teinte claire ne s'appliquait jamais en sombre,
     l'icône restait brun foncé sur le fond sombre). -->
<style>
  .dark .gate .icon { color: var(--gate-ink-dark); }
</style>
