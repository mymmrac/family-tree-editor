<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{ modelValue: string[]; placeholder: string; removeLabel: (tag: string) => string }>()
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
      <button type="button" :aria-label="removeLabel(tag)" @click="removeTag(tag)">×</button>
    </span>
    <input v-model="draft" :placeholder="placeholder" @keydown="handleKeydown" @blur="addTags">
  </div>
</template>

<style scoped>
.tag-input { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; min-height: 2.5rem; padding: .3rem; border: 1px solid #444; border-radius: 4px; background: #090909; }
.tag { display: inline-flex; align-items: center; gap: .2rem; padding: .2rem .35rem; border: 1px solid #555; color: #eee; font-size: .75rem; }
.tag button { border: 0; padding: 0 .1rem; background: transparent; color: #fff; }
.tag-input input { flex: 1; min-width: 10rem; border: 0; outline: 0; padding: .3rem; }
.tag-input input:focus { outline: 0; }
</style>
