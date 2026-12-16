<script setup>
  import { useI18n } from 'vue-i18n'
  import OfficerStatusPanel from '@/components/customs/OfficerStatusPanel.vue'

  /*
    Bloc « Douanier » d'une carte de personnage (Profil), sous les postes : il n'apparaît qu'une fois la demande faite (en attente) ou l'accès accordé.
    La demande se fait dans la modale « Demander un poste » (Greg, 22/11/2026). Le douanier n'existe pas en jeu : c'est un rôle de l'Office, validé par le
    trio de sécurité de la province (page « Douaniers » de la Salle des gardes, pour qui valide). ⚠️ Aucune règle ici : `state` vient de
    GET characters/{id}/customs, lu par CharacterPosts (null : bloc muet). Fond toujours clair : textes répétés en `dark:` (`.dark p`).
  */
  defineProps({
    character: { type: Object, required: true },
    state: { type: Object, default: null },
  })
  defineEmits(['changed'])
  const { t } = useI18n()
</script>

<template>
  <!-- Une carte de poste, comme celles des mandats : pas de titre de rubrique séparé. -->
  <section v-if="state?.officer" :aria-label="t('SecurityOfficers.Profile.Title')" data-testid="customs-block">
    <OfficerStatusPanel :character="character" :state="state" @changed="$emit('changed')" />
  </section>
</template>
