<script setup>
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import CarrouselSetting from '@/components/anim/CarrouselSetting.vue'
  import CarrouselTheme from '@/components/anim/CarrouselTheme.vue'
  import { climbedUnder, disabledReason, errorOf, isAnyModified, isModified, startValues } from '@/modules/carrouselOptions'

  /*
    L'étape « Options » : la carte « L'essentiel », les thèmes repliés et le retour aux valeurs de départ. Le composant ne connaît aucun
    réglage par son nom : tout vient de la description du type.
  */
  const props = defineProps({
    description: { type: Object, required: true },
    values: { type: Object, required: true },
    openTheme: { type: String, default: null },
    eventName: { type: String, default: '' }, // le nom de l'épreuve, facultatif, commun à tous les types
  })
  const emit = defineEmits(['update:values', 'update:openTheme', 'update:eventName'])
  const { t } = useI18n()

  const set = (key, value) => emit('update:values', { ...props.values, [key]: value })
  // « L'essentiel » : les nombres, courts, partagent la première ligne ; les autres réglages ont chacun la leur.
  const isNumber = key => props.description.settings[key].kind === 'number'
  const numbers = computed(() => props.description.essential.filter(isNumber))
  const others = computed(() => props.description.essential.filter(key => !isNumber(key)))
  const bind = key => ({
    type: props.description.type,
    name: key,
    setting: props.description.settings[key],
    modelValue: props.values[key],
    required: (props.description.requiredAtLaunch.includes(key) || props.description.settings[key].kind === 'number') && !disabledReason(props.description, key, props.values),
    reason:disabledReason(props.description, key, props.values),
    error: disabledReason(props.description, key, props.values) ? null : errorOf(props.description.settings[key], props.values[key]),
  })
</script>

<template>
  <div class="space-y-2">
    <section class="rounded-xl border border-slate-300 bg-white px-4 py-2" data-testid="carrousel-essential">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 data-focus tabindex="-1" class="!m-0 text-left text-xl font-extrabold text-teal-800 dark:text-teal-800">{{ t('Carrousel.Options.Essential') }}</h2>
        <span class="text-xs text-slate-700 dark:text-slate-700"><span class="font-bold text-red-700 dark:text-red-700" aria-hidden="true">* </span>{{ t('Carrousel.Options.Required') }}</span>
      </div>
      <div class="divide-y divide-teal-200/30">
        <div class="grid items-center gap-x-3 gap-y-1 py-1.5 tablet:grid-cols-[11rem_1fr]">
          <label for="carrousel-event-name" class="block text-sm font-bold leading-tight text-slate-700 dark:text-slate-700">{{ t('Carrousel.Options.Name.Label') }}</label>
          <input id="carrousel-event-name" type="text" maxlength="80" class="form-field !py-1 min-w-0 text-sm min-h-[44px] laptop:min-h-0" :value="eventName" data-testid="carrousel-event-name" @input="$emit('update:eventName', $event.target.value)">
        </div>
        <div class="grid items-start gap-x-6 desktop:grid-cols-2">
          <div v-for="key in numbers" :key="key">
            <CarrouselSetting v-bind="bind(key)" @update:model-value="set(key, $event)" />
            <CarrouselSetting v-for="child in climbedUnder(description, values, key)" :key="child" v-bind="bind(child)" @update:model-value="set(child, $event)" />
          </div>
        </div>
        <!-- Le réglage monté se place à droite de celui qui l'appelle ; sous 1600 px, en dessous. -->
        <div v-for="key in others" :key="key" class="grid items-start gap-x-6 min-[1600px]:grid-cols-2">
          <CarrouselSetting v-bind="bind(key)" @update:model-value="set(key, $event)" />
          <div v-if="climbedUnder(description, values, key).length">
            <CarrouselSetting v-for="child in climbedUnder(description, values, key)" :key="child" v-bind="bind(child)" @update:model-value="set(child, $event)" />
          </div>
        </div>
      </div>
    </section>

    <CarrouselTheme v-for="theme in description.themes" :key="theme.key" :name="theme.key" :title="t(`Carrousel.Options.${description.type}.Themes.${theme.key}`)" :count="theme.settings.length" :modified="theme.settings.some(key => isModified(description, key, values))" :open="openTheme === theme.key" @toggle="$emit('update:openTheme', openTheme === theme.key ? null : theme.key)">
      <CarrouselSetting v-for="key in theme.settings" :key="key" v-bind="bind(key)" @update:model-value="set(key, $event)" />
    </CarrouselTheme>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <button type="button" class="odc-btn odc-btn--soft odc-btn--sm odc--slate disabled:cursor-not-allowed disabled:opacity-50" :disabled="!isAnyModified(description, values)" data-testid="carrousel-reset" @click="$emit('update:values', startValues(description))">
        <v-icon name="fa-undo" aria-hidden="true" />{{ t('Carrousel.Options.Reset') }}
      </button>
      <slot name="actions" />
    </div>
  </div>
</template>
