<script setup>
  /*
    Accès refusé EN LIGNE : un cadenas fermé et le message du serveur à la place de la zone, pour un refus (pas une panne :
    aucun « Réessayer »). Même langage que AccessLoader, qui dit l'attente de ce même droit.
  */
  defineProps({ message: { type: String, required: true }, testid: { type: String, default: 'access-denied' } })
</script>

<template>
  <!-- Centré, comme les pages « introuvable » : sous un titre centré, un message à gauche paraissait décroché (Greg, 13/12/2026). -->
  <div class="text-center py-10" role="alert" :data-testid="testid">
    <v-icon name="gi-padlock" scale="2" class="text-yellow-700 dark:text-yellow-700" aria-hidden="true" />
    <p class="mt-2 font-bold text-slate-800 dark:text-slate-800">{{ message }}</p>
  </div>
</template>
