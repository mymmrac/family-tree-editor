<script setup lang="ts">
import { defineAsyncComponent } from 'vue'

const FamilyWorkspace = defineAsyncComponent(() => import('./components/FamilyWorkspace.vue'))
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <FamilyWorkspace />
  </div>
</template>
