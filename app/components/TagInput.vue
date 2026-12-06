<script setup lang="ts">
import { computed, ref } from 'vue'
import { X } from '@lucide/vue'

const props = defineProps<{
  modelValue: string[]
  placeholder: string
  removeLabel: (tag: string) => string
  suggestions: string[]
}>()
const emit = defineEmits<{ (event: 'update:modelValue', tags: string[]): void }>()
const tags = computed(() => props.modelValue)
const draft = ref('')

function addTags(): void {
  const newTags: string[] = draft.value.split(',').map((tag: string) => tag.trim()).filter((tag: string) => Boolean(tag))
  const seen = new Set<string>(tags.value.map((tag: string) => tag.toLocaleLowerCase()))
  const uniqueTags: string[] = newTags.filter((tag: string) => {
    const key = tag.toLocaleLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  if (uniqueTags.length) emit('update:modelValue', [...tags.value, ...uniqueTags])
  draft.value = ''
}

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault()
    addTags()
  }
}

function removeTag(tagToRemove: string): void {
  emit('update:modelValue', tags.value.filter(tag => tag !== tagToRemove))
}
</script>

<template>
  <div class="tag-input">
    <span v-for="tag in tags" :key="tag" class="tag">
      {{ tag }}
      <button type="button" :aria-label="removeLabel(tag)" @click="removeTag(tag)"><AppIcon :icon="X" :size="12" /></button>
    </span>
    <input v-model="draft" list="person-tag-autocomplete" data-bwignore="true" data-lpignore="true" :placeholder="placeholder" @keydown="handleKeydown" @blur="addTags">
    <datalist id="person-tag-autocomplete">
      <option v-for="suggestion in suggestions" :key="suggestion" :value="suggestion" />
    </datalist>
  </div>
</template>

<style scoped>
.tag-input { display: flex; min-height: 42px; flex-wrap: wrap; align-items: center; gap: .35rem; padding: .35rem; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); }
.tag { display: inline-flex; min-height: 28px; align-items: center; gap: .3rem; padding: .15rem .5rem; border: 1px solid var(--color-border-glass); border-radius: var(--radius-pill); background: var(--color-glass-fill); color: var(--color-text); font-size: var(--font-size-caption); }
.tag button { display: grid; width: 20px; min-width: 20px; height: 20px; min-height: 20px; place-items: center; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--color-text-muted); line-height: 1; }
.tag button:hover { background: transparent; color: var(--color-text-bright); }
.tag-input input { min-width: 10rem; min-height: 30px; flex: 1; padding: .25rem .4rem; border: 0; border-radius: var(--radius-sm); background: transparent; }
.tag-input input:focus { outline: 0; }
</style>
