<script setup>
  import { useI18n } from 'vue-i18n'
  import CustomsPseudo from '@/components/customs/CustomsPseudo.vue'

  /*
    Liste de groupes d'un bilan (Registre de douane). Aucun groupe n'est signalé (Greg, 16/12/2026) : seuls les pseudos des listes sont marqués. Le DÉTAIL d'un groupe
    (« Fermé », « Admission libre »…) n'est ni gardé ni montré (Greg, 23/11/2026).
  */
  defineProps({ groups: { type: Array, required: true } })
  const { t } = useI18n()
</script>

<template>
  <ul class="space-y-2">
    <li v-for="(group, index) in groups" :key="index" class="text-sm text-slate-800 dark:text-slate-800" data-testid="report-group">
      <span class="font-bold">{{ t(`SecurityCustoms.Report.GroupTypes.${group.type}`) }}</span>
      <span class="ml-1 inline-flex flex-wrap gap-1">
        <CustomsPseudo v-for="p in group.members" :key="p.pseudo" :pseudo="p.pseudo" :colour="p.colour" />
      </span>
    </li>
  </ul>
</template>
