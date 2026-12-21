<script setup>
  import { reactive, ref, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import SlugField from '@/components/anim/SlugField.vue'
  import CarrouselPlaceField from '@/components/anim/CarrouselPlaceField.vue'

  /*
    Le formulaire d'une compétition : son nom, son adresse (à la création seulement : elle ne change plus ensuite), son lieu et son décor.
    Sert à ouvrir une compétition et à la modifier. ⚠️ Aucune règle ici : le bouton attend seulement que le formulaire soit rempli ;
    l'adresse, le lieu et les longueurs sont jugés par le serveur, dont les refus s'affichent sous chaque champ (`errors`).
  */
  const props = defineProps({
    // Une compétition à modifier ; absente : création.
    competition: { type: Object, default: null },
    residenceCityId: { type: [Number, String], default: '' },
    errors: { type: Object, default: () => ({}) },
    submitting: { type: Boolean, default: false },
    slugDelay: { type: Number, default: 300 },
  })
  const emit = defineEmits(['confirm', 'cancel'])
  const { t } = useI18n()

  const SETTING_MAX = 2000 // la limite du champ ; le serveur la juge de son côté
  const editing = computed(() => !!props.competition)

  const form = reactive({
    name: props.competition?.name ?? '',
    slug: '',
    place: {
      kingdom_id: props.competition?.place?.kingdom?.id ?? null,
      province_id: props.competition?.place?.province?.id ?? null,
      city_id: props.competition?.place?.city?.id ?? null,
    },
    setting: props.competition?.setting ?? '',
  })
  const slugState = ref({ valid: false, taken: false, checked: false })

  const ready = computed(() => form.name.trim().length >= 3
    && !!form.place.kingdom_id
    && (editing.value || (slugState.value.checked && slugState.value.valid && !slugState.value.taken)))

  const errorOf = field => {
    const value = props.errors[field]
    return Array.isArray(value) ? value[0] : (value ?? '')
  }
  const placeError = computed(() => errorOf('place') || errorOf('kingdom_id') || errorOf('province_id') || errorOf('city_id'))

  function submit() {
    if (!ready.value || props.submitting) return
    const payload = { name: form.name.trim(), ...form.place, setting: form.setting }
    if (!editing.value) payload.slug = form.slug
    emit('confirm', payload)
  }
</script>

<template>
  <form class="space-y-5 text-slate-800 dark:text-slate-800" novalidate data-testid="carrousel-form" @submit.prevent="submit">
    <span class="block text-sm text-slate-700 dark:text-slate-700">{{ t('Carrousel.Form.Help') }}</span>

    <div>
      <label for="carrousel-name" class="block text-sm font-bold">{{ t('Carrousel.Form.Name') }}<span class="text-red-700 dark:text-red-700" aria-hidden="true"> *</span></label>
      <input id="carrousel-name" v-model="form.name" type="text" maxlength="190" required autocomplete="off" class="form-field w-full" aria-describedby="carrousel-name-help" data-testid="carrousel-name" />
      <span id="carrousel-name-help" class="block text-xs text-slate-600 dark:text-slate-600">{{ t('Carrousel.Form.NameHelp') }}</span>
      <span v-if="errorOf('name')" role="alert" class="block text-sm font-semibold text-red-700 dark:text-red-700" data-testid="carrousel-name-error">{{ errorOf('name') }}</span>
    </div>

    <div v-if="!editing">
      <SlugField v-model="form.slug" :name="form.name" activity-type="carrousel" id-prefix="carrousel" :delay="slugDelay" @state="slugState = $event" />
      <span v-if="errorOf('slug')" role="alert" class="block text-sm font-semibold text-red-700 dark:text-red-700" data-testid="carrousel-slug-error">{{ errorOf('slug') }}</span>
    </div>

    <fieldset class="m-0 border-0 p-0">
      <legend class="mb-1 text-sm font-bold">{{ t('Carrousel.Form.Place') }}</legend>
      <CarrouselPlaceField v-model="form.place" :initial-city-id="editing ? '' : residenceCityId" />
      <span class="mt-1 block text-xs text-slate-600 dark:text-slate-600">{{ t('Carrousel.Form.PlaceHelp') }}</span>
      <span v-if="placeError" role="alert" class="block text-sm font-semibold text-red-700 dark:text-red-700" data-testid="carrousel-place-error">{{ placeError }}</span>
    </fieldset>

    <div>
      <label for="carrousel-setting" class="block text-sm font-bold">{{ t('Carrousel.Form.Setting') }}</label>
      <textarea id="carrousel-setting" v-model="form.setting" rows="6" :maxlength="SETTING_MAX" class="form-field w-full" aria-describedby="carrousel-setting-help" data-testid="carrousel-setting"></textarea>
      <span class="flex flex-wrap justify-between gap-x-4 text-xs text-slate-600 dark:text-slate-600">
        <span id="carrousel-setting-help">{{ t('Carrousel.Form.SettingHelp') }}</span>
        <span data-testid="carrousel-setting-count">{{ t('Carrousel.Form.SettingCount', { count: form.setting.length, max: SETTING_MAX }) }}</span>
      </span>
      <span v-if="errorOf('setting')" role="alert" class="block text-sm font-semibold text-red-700 dark:text-red-700" data-testid="carrousel-setting-error">{{ errorOf('setting') }}</span>
    </div>

    <div class="flex flex-wrap items-center justify-end gap-3">
      <button v-if="editing" type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--red" data-testid="carrousel-form-cancel" @click="emit('cancel')">{{ t('Carrousel.Form.Cancel') }}</button>
      <button type="submit" class="odc-btn odc-btn--soft odc-btn--sm odc--green" :disabled="!ready || submitting" data-testid="carrousel-form-submit">
        <v-icon :name="editing ? 'fa-save' : 'fa-plus'" aria-hidden="true" />{{ editing ? t('Carrousel.Form.Save') : t('Carrousel.Form.Submit') }}
      </button>
    </div>
  </form>
</template>
