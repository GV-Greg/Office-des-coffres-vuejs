<script setup>
  import { ref, computed, watch } from 'vue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'
  import CharacterMandates from '@/components/mandates/CharacterMandates.vue'
  import CharacterCustoms from '@/components/customs/CharacterCustoms.vue'
  import customsApi from '@/use/customsApi'
  import { customsVersion } from '@/use/customsRefresh'

  /*
    Zone des postes d'une carte de personnage (Profil) : ses mandats, puis son rôle de douanier. Un coffre ardoise jusqu'à ce que LES DEUX
    soient connus. Le rôle (GET characters/{id}/customs) se lit une fois ici, pour les deux blocs : la demande (`can_request`) et la carte du
    poste. ⚠️ Aucune règle ici ; une panne laisse la demande fermée et le bloc muet, sans bloquer le Profil.
  */
  const props = defineProps({
    character: { type: Object, required: true },
    loading: { type: Boolean, default: false }, // la liste des mandats (tout le compte, lue par la page)
    error: { type: String, default: '' },
  })
  defineEmits(['retry'])
  const api = customsApi()

  const customs = ref(null)
  const customsKnown = ref(false)
  async function loadCustoms() {
    const id = props.character.id
    let state = null
    try { state = await api.officer(id) } catch { /* muet : voir plus haut */ }
    if (id !== props.character.id) return
    customs.value = state
    customsKnown.value = true
  }
  // Relu chaque fois qu'une demande part de la modale (customsVersion) ; le coffre, lui, ne revient pas.
  watch(() => props.character.id, () => { customsKnown.value = false })
  watch(() => [props.character.id, customsVersion.value], loadCustoms, { immediate: true })
  const customsOpen = computed(() => customs.value?.can_request === true && !customs.value?.officer)
</script>

<template>
  <ChestLoader :loading="loading || !customsKnown" :error="error" accent="slate" block-class="!min-h-[15rem]" error-testid="mandates-error" @retry="$emit('retry')">
    <div class="space-y-2">
      <CharacterMandates :character="character" :customs-open="customsOpen" />
      <CharacterCustoms :character="character" :state="customs" @changed="loadCustoms" />
    </div>
  </ChestLoader>
</template>
