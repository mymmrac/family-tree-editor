<script setup lang="ts">
import type { CustomFieldDefinition } from '../domain/family'

defineProps<{ fields: CustomFieldDefinition[]; title: string }>()
const values = defineModel<Record<string, unknown>>('values', { required: true })

function setBoolean(key: string, event: Event): void {
  values.value = { ...values.value, [key]: (event.target as HTMLInputElement).checked }
}
</script>

<template>
  <fieldset v-if="fields.length" class="custom-fields">
    <legend>{{ title }}</legend>
    <label v-for="field in fields" :key="field.id">
      <span class="custom-field-label"><span>{{ field.name }}</span><span v-if="field.required" class="required-marker" aria-hidden="true">*</span></span>
      <textarea v-if="field.type === 'long_text'" v-model="values[field.key]" rows="3" :required="field.required" />
      <input v-else-if="field.type === 'number'" v-model.number="values[field.key]" type="number" :required="field.required">
      <input v-else-if="field.type === 'date'" v-model="values[field.key]" type="date" :required="field.required">
      <input v-else-if="field.type === 'url'" v-model="values[field.key]" type="url" :required="field.required">
      <input v-else-if="field.type === 'boolean'" type="checkbox" :checked="Boolean(values[field.key])" :required="field.required" @change="setBoolean(field.key, $event)">
      <select v-else-if="field.type === 'choice' || field.type === 'multi_choice'" v-model="values[field.key]" :multiple="field.type === 'multi_choice'" :required="field.required">
        <option v-for="option in field.options" :key="option" :value="option">{{ option }}</option>
      </select>
      <input v-else v-model="values[field.key]" :required="field.required">
    </label>
  </fieldset>
</template>

<style scoped>
.custom-fields { display: flex; flex-direction: column; gap: .75rem; padding: .85rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); }
.custom-fields legend { padding-inline: .35rem; color: var(--color-text-muted); font-size: var(--font-size-ui); }
.custom-fields label { display: flex; flex-direction: column; gap: .35rem; color: var(--color-text); font-size: var(--font-size-ui); }
.custom-field-label { display: flex; width: 100%; align-items: center; justify-content: space-between; }
.required-marker { color: var(--color-accent); font-weight: var(--font-weight-semibold); }
.custom-fields input:not([type="checkbox"]), .custom-fields select, .custom-fields textarea { width: 100%; }
.custom-fields input[type="checkbox"] { width: 16px; min-width: 16px; height: 16px; min-height: 16px; accent-color: var(--color-accent); }
</style>