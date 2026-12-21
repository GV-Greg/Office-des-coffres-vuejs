<script setup>
  import { ref, computed, onMounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { http } from '@/api.js'
  import { translateKingdomName } from '@/modules/kingdomTranslations'

  /*
    Le lieu d'une compétition : trois listes, royaume, province, ville. Le royaume est demandé ; la province et la ville sont au choix
    (« Tout le royaume », « Toute la province »). À la création, les trois sont proposées d'après la ville du personnage ; le Tenant
    remonte s'il veut un lieu plus large. La valeur est l'objet { kingdom_id, province_id, city_id } (nul = niveau non retenu).
    ⚠️ Aucune règle ici : le serveur complète les niveaux du dessus et refuse un lieu qui ne se tient pas.
  */
  const props = defineProps({
    modelValue: { type: Object, required: true },
    // La ville du personnage : proposée quand la valeur est vide (création).
    initialCityId: { type: [Number, String], default: '' },
    idPrefix: { type: String, default: 'carrousel-place' },
  })
  const emit = defineEmits(['update:modelValue'])
  const { t, locale } = useI18n()

  const kingdoms = ref([])
  const loading = ref(true)
  const failed = ref(false)

  const kingdom = computed(() => kingdoms.value.find(k => k.id === Number(props.modelValue.kingdom_id)))
  const provinces = computed(() => kingdom.value?.provinces ?? [])
  const province = computed(() => provinces.value.find(p => p.id === Number(props.modelValue.province_id)))
  const cities = computed(() => province.value?.cities ?? [])

  const id = value => (value === '' || value === null || value === undefined ? null : Number(value))
  const set = (kingdomId, provinceId, cityId) => emit('update:modelValue', { kingdom_id: id(kingdomId), province_id: id(provinceId), city_id: id(cityId) })

  const onKingdom = event => set(event.target.value, null, null)
  const onProvince = event => set(props.modelValue.kingdom_id, event.target.value, null)
  const onCity = event => set(props.modelValue.kingdom_id, props.modelValue.province_id, event.target.value)

  function proposeFromCity(cityId) {
    for (const k of kingdoms.value) {
      for (const p of k.provinces) {
        if (p.cities.some(c => c.id === Number(cityId))) return set(k.id, p.id, cityId)
      }
    }
  }

  async function load() {
    loading.value = true
    failed.value = false
    try {
      const { data } = await http.get('map')
      kingdoms.value = data.kingdoms
      if (!props.modelValue.kingdom_id && props.initialCityId) proposeFromCity(props.initialCityId)
    } catch {
      failed.value = true
    } finally {
      loading.value = false
    }
  }
  onMounted(load)
</script>

<template>
  <p v-if="loading" role="status" class="!my-0 text-sm font-semibold text-slate-700 dark:text-slate-700" :data-testid="`${idPrefix}-loading`">{{ t('Carrousel.Form.MapLoading') }}</p>
  <div v-else-if="failed" role="alert" class="flex flex-wrap items-center gap-3" :data-testid="`${idPrefix}-error`">
    <span class="text-sm font-semibold text-red-700 dark:text-red-700">{{ t('Carrousel.Form.MapError') }}</span>
    <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--slate" :data-testid="`${idPrefix}-retry`" @click="load">{{ t('Carrousel.Form.MapRetry') }}</button>
  </div>
  <div v-else class="grid gap-3 tablet:grid-cols-3" :data-testid="`${idPrefix}-row`">
    <div>
      <label :for="`${idPrefix}-kingdom`" class="block text-sm font-bold">{{ t('Carrousel.Form.Kingdom') }}<span class="text-red-700 dark:text-red-700" aria-hidden="true"> *</span></label>
      <select :id="`${idPrefix}-kingdom`" :value="modelValue.kingdom_id ?? ''" required class="form-field w-full" :data-testid="`${idPrefix}-kingdom`" @change="onKingdom">
        <option value="" disabled>{{ t('Carrousel.Form.KingdomPlaceholder') }}</option>
        <option v-for="k in kingdoms" :key="k.id" :value="k.id">{{ translateKingdomName(k.kingdom_name, locale) }}</option>
      </select>
    </div>
    <div>
      <label :for="`${idPrefix}-province`" class="block text-sm font-bold">{{ t('Carrousel.Form.Province') }}</label>
      <select :id="`${idPrefix}-province`" :value="modelValue.province_id ?? ''" :disabled="!kingdom" class="form-field w-full" :data-testid="`${idPrefix}-province`" @change="onProvince">
        <option value="">{{ t('Carrousel.Form.WholeKingdom') }}</option>
        <option v-for="p in provinces" :key="p.id" :value="p.id">{{ p.province_name }}</option>
      </select>
    </div>
    <div>
      <label :for="`${idPrefix}-city`" class="block text-sm font-bold">{{ t('Carrousel.Form.City') }}</label>
      <select :id="`${idPrefix}-city`" :value="modelValue.city_id ?? ''" :disabled="!province" class="form-field w-full" :data-testid="`${idPrefix}-city`" @change="onCity">
        <option value="">{{ t('Carrousel.Form.WholeProvince') }}</option>
        <option v-for="c in cities" :key="c.id" :value="c.id">{{ c.city_name }}</option>
      </select>
    </div>
  </div>
</template>
