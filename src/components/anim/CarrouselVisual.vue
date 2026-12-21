<script setup>
  /*
    Visuel décoratif du Carrousel : le trophée dans une case, comme les cases de Décode le code et de la Grille des lots (case sombre à
    bord sarcelle, icône sarcelle clair). La même sur la carte claire de l'accueil du module (`small`) et dans l'encadré sombre (`title`).
    Purement décoratif (aria-hidden). Aucun texte ici : il est monté aussi par l'accueil d'Animation.
  */
  defineProps({
    size: { type: String, default: 'small', validator: v => ['small', 'title'].includes(v) },
  })
  // Classes littérales (jamais construites).
  const SIZES = {
    small: { scale: 1.9, box: 'w-11 h-11 rounded' },
    title: { scale: 3, box: 'w-16 h-16 rounded-lg' },
  }
</script>

<template>
  <span class="inline-grid place-items-center border border-teal-600 bg-slate-800 text-teal-300 dark:text-teal-300 shadow-inner" :class="SIZES[size].box" aria-hidden="true">
    <v-icon name="gi-trophy" :scale="SIZES[size].scale" />
  </span>
</template>
