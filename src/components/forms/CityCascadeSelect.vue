<script setup>
/*
  imports
*/
  import { ref, computed, watch, onMounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { http } from '@/api.js'
  import { push } from 'notivue'
  import ChestLoader from '@/components/loading/ChestLoader.vue'
  import { translateKingdomName } from '@/modules/kingdomTranslations'

  const { t, locale } = useI18n()

  const props = defineProps({
    // `inline` : royaume et province côte à côte sur une ligne (dès `tablet`) ; la ville reste dessous. Désactivé par défaut : le Profil,
    // l'ajout de personnage et les mandats gardent leurs listes empilées.
    inline: { type: Boolean, default: false },
    // `oneLine` (avec `inline`) : royaume, province ET ville sur la MÊME ligne (dès `tablet`) au lieu de la ville dessous — les formulaires larges.
    oneLine: { type: Boolean, default: false },
    // Couleur du module : un coffre prend la place des listes (page « Ajouter un personnage »). Vide : l'attente discrète des formulaires.
    accent: { type: String, default: '' },
    // Mode « ville » (défaut) : l'id de la ville. Mode « province » : l'id de la province.
    modelValue: {
      type: [Number, String],
      default: '',
    },
    // « province » arrête la cascade à la province (demande de siège au conseil comtal, mandats
    // lot 2) : une option plutôt qu'une copie du composant.
    stopAt: {
      type: String,
      default: 'city',
      validator: (value) => ['city', 'province', 'kingdom'].includes(value),
    },
    // Ville servant seulement à présélectionner royaume et province (la résidence), en mode province.
    initialCityId: {
      type: [Number, String],
      default: '',
    },
  })
  const stopsAtProvince = computed(() => props.stopAt === 'province')
  // Décode le code : le lieu d'une activité peut être un royaume (D1) — la cascade s'arrête au premier niveau.
  const stopsAtKingdom = computed(() => props.stopAt === 'kingdom')
  // `label` : le nom du lieu retenu au dernier niveau de la cascade (royaume traduit, province, ville), pour un récapitulatif.
  const emit = defineEmits(['update:modelValue', 'label'])

/*
  données
*/
  const kingdoms = ref([])
  const selectedKingdomId = ref('')
  const selectedProvinceId = ref('')
  const selectedCityId = ref(props.modelValue || '')
  const loadingMap = ref(true)
  const mapFailed = ref(false)

  const selectedKingdom = computed(() => kingdoms.value.find(k => k.id === Number(selectedKingdomId.value)))
  const provinces = computed(() => selectedKingdom.value?.provinces ?? [])
  const selectedProvince = computed(() => provinces.value.find(p => p.id === Number(selectedProvinceId.value)))
  const cities = computed(() => selectedProvince.value?.cities ?? [])

  const selectedLabel = computed(() => {
    if (stopsAtKingdom.value) return selectedKingdom.value ? translateKingdomName(selectedKingdom.value.kingdom_name, locale.value) : ''
    if (stopsAtProvince.value) return selectedProvince.value?.province_name ?? ''
    return cities.value.find(c => c.id === Number(selectedCityId.value))?.city_name ?? ''
  })
  watch(selectedLabel, label => emit('label', label), { immediate: true })

  const onKingdomChange = () => {
    selectedProvinceId.value = ''
    selectedCityId.value = ''
    emit('update:modelValue', stopsAtKingdom.value ? selectedKingdomId.value : '')
  }
  const onProvinceChange = () => {
    selectedCityId.value = ''
    emit('update:modelValue', stopsAtProvince.value ? selectedProvinceId.value : '')
  }
  const onCityChange = () => {
    emit('update:modelValue', selectedCityId.value)
  }

/*
  pré-sélectionner royaume/province à partir d'une ville déjà connue (mode édition)
*/
  function preselectFromCityId(cityId) {
    for (const kingdom of kingdoms.value) {
      for (const province of kingdom.provinces) {
        if (province.cities.some(city => city.id === Number(cityId))) {
          selectedKingdomId.value = kingdom.id
          selectedProvinceId.value = province.id
          selectedCityId.value = Number(cityId)
          return
        }
      }
    }
  }

  function preselectFromProvinceId(provinceId) {
    for (const kingdom of kingdoms.value) {
      if (kingdom.provinces.some(province => province.id === Number(provinceId))) {
        selectedKingdomId.value = kingdom.id
        selectedProvinceId.value = Number(provinceId)
        return
      }
    }
  }

/*
  charger la carte
*/
  async function loadMap() {
    loadingMap.value = true
    mapFailed.value = false
    try {
      const response = await http.get('map')
      kingdoms.value = response.data.kingdoms
      if (stopsAtKingdom.value) {
        if (props.modelValue) {
          selectedKingdomId.value = Number(props.modelValue)
        } else if (props.initialCityId) {
          preselectFromCityId(props.initialCityId)
          selectedProvinceId.value = ''
          selectedCityId.value = ''
          if (selectedKingdomId.value) emit('update:modelValue', selectedKingdomId.value)
        }
      } else if (stopsAtProvince.value) {
        if (props.modelValue) {
          preselectFromProvinceId(props.modelValue)
        } else if (props.initialCityId) {
          preselectFromCityId(props.initialCityId)
          selectedCityId.value = ''
          if (selectedProvinceId.value) emit('update:modelValue', selectedProvinceId.value)
        }
      } else if (props.modelValue) {
        preselectFromCityId(props.modelValue)
      } else if (props.initialCityId) {
        // Mode ville : royaume et province de la résidence sont proposés, la ville reste à choisir.
        preselectFromCityId(props.initialCityId)
        selectedCityId.value = ''
      }
    } catch {
      mapFailed.value = true
      if (!props.accent) push.error(t('AddCharacter.MapError')) // avec un coffre, c'est lui qui le dit
    } finally {
      loadingMap.value = false
    }
  }
  onMounted(loadMap)
</script>

<template>
  <!-- Attente de la carte : la place des listes est réservée (squelettes) et le texte est lisible sur la carte claire. -->
  <ChestLoader v-if="accent && (loadingMap || mapFailed)" :loading="loadingMap" :error="mapFailed ? t('AddCharacter.MapError') : ''" :accent="accent" block-class="!min-h-[15rem] my-3 rounded-xl bg-slate-50" @retry="loadMap" />
  <div v-else-if="loadingMap" class="my-3 space-y-2" role="status" aria-live="polite" data-testid="map-loading">
    <p class="text-sm font-semibold text-slate-700 dark:text-slate-700">{{ t('AddCharacter.LoadingMap') }}</p>
    <div class="space-y-3" aria-hidden="true">
      <span class="map-skeleton block h-10 w-full rounded-md"></span>
      <span v-if="!stopsAtKingdom" class="map-skeleton block h-10 w-full rounded-md"></span>
      <span v-if="!stopsAtKingdom && !stopsAtProvince" class="map-skeleton block h-10 w-full rounded-md"></span>
    </div>
  </div>
  <template v-else>
    <div :class="inline ? ['grid gap-x-3', oneLine && !stopsAtProvince && !stopsAtKingdom ? 'tablet:grid-cols-3' : 'tablet:grid-cols-2'] : ''" data-testid="cascade-row">
    <div class="form-group">
      <label class="form-label">{{ t('AddCharacter.KingdomLabel') }} <span class="text-red-500">*</span></label>
      <div class="relative">
        <select v-model="selectedKingdomId" @change="onKingdomChange" class="form-field appearance-none pr-10 w-full" :class="{ 'text-slate-500': !selectedKingdomId, 'border-green-500': selectedKingdomId, 'border-red-300': !selectedKingdomId }">
          <option value="" disabled>{{ t('AddCharacter.KingdomPlaceholder') }}</option>
          <option v-for="kingdom in kingdoms" :key="kingdom.id" :value="kingdom.id">
            {{ translateKingdomName(kingdom.kingdom_name, locale) }}
          </option>
        </select>
        <v-icon name="fa-chevron-down" scale="0.9" class="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500" />
      </div>
    </div>

    <div v-if="!stopsAtKingdom" class="form-group">
      <label class="form-label">{{ t('AddCharacter.ProvinceLabel') }} <span class="text-red-500">*</span></label>
      <div class="relative">
        <select v-model="selectedProvinceId" @change="onProvinceChange" :disabled="!selectedKingdomId" class="form-field appearance-none pr-10 w-full" :class="{ 'text-slate-500': !selectedProvinceId, 'border-green-500': selectedProvinceId, 'border-red-300': !selectedProvinceId }">
          <option value="" disabled>{{ t('AddCharacter.ProvincePlaceholder') }}</option>
          <option v-for="province in provinces" :key="province.id" :value="province.id">
            {{ province.province_name }}
          </option>
        </select>
        <v-icon name="fa-chevron-down" scale="0.9" class="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500" />
      </div>
    </div>

    <div v-if="!stopsAtProvince && !stopsAtKingdom" class="form-group" :class="inline && !oneLine ? 'tablet:col-span-2' : ''">
      <label class="form-label">{{ t('AddCharacter.CityLabel') }} <span class="text-red-500">*</span></label>
      <div class="relative">
        <select v-model="selectedCityId" @change="onCityChange" :disabled="!selectedProvinceId" class="form-field appearance-none pr-10 w-full" :class="{ 'text-slate-500': !selectedCityId, 'border-green-500': selectedCityId, 'border-red-300': !selectedCityId }">
          <option value="" disabled>{{ t('AddCharacter.CityPlaceholder') }}</option>
          <option v-for="city in cities" :key="city.id" :value="city.id">
            {{ city.city_name }}
          </option>
        </select>
        <v-icon name="fa-chevron-down" scale="0.9" class="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-gray-500" />
      </div>
    </div>
    </div>
  </template>
</template>

<style scoped>
  /* Brillance qui passe deux fois puis s'arrête : jamais en boucle (charte §8) ; fixe en mouvement réduit (règle globale de base.css). */
  .map-skeleton { background: linear-gradient(90deg, #e2e8f0 0%, #f1f5f9 40%, #e2e8f0 80%) 0 0 / 220% 100%; animation: map-sheen 1s linear 2; }
  @keyframes map-sheen { from { background-position: 100% 0; } to { background-position: -100% 0; } }
</style>
