<script setup lang="ts">
import type { LucideIcon } from '@lucide/vue'

// Renders a lucide icon with the app's standard size and stroke. Icons are
// decorative: interactive elements carry their own accessible labels.
defineProps<{ icon: LucideIcon; size?: number }>()
</script>

<template>
  <component :is="icon" :size="size ?? 16" :stroke-width="1.5" aria-hidden="true" />
</template>
