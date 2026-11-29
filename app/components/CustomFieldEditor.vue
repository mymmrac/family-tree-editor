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
      <span>{{ field.name }}<span v-if="field.required" class="required-marker" aria-hidden="true"> *</span></span>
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
.custom-fields { display: flex; flex-direction: column; gap: .75rem; border: 1px solid #333; padding: .75rem; }
.custom-fields legend { color: #bbb; font-size: .76rem; }
.custom-fields label { display: flex; flex-direction: column; gap: .35rem; font-size: .78rem; color: #ddd; }
.required-marker { color: #ff6666; font-weight: 700; }
.custom-fields input:not([type=checkbox]), .custom-fields select, .custom-fields textarea { width: 100%; }
</style>