<script setup lang="ts">
// Lazy: renders before the data is there, with `status` pending, and fills in after
const { data, status } = useAtelierQuery('projects', { fields: ['name'] }, { lazy: true, default: () => ({ items: [], total: 0, next: null }) })
</script>

<template>
  <main
    class="lazy-projects"
    :data-status="status"
  >
    <p
      v-for="project in data.items"
      :key="project.id"
      class="lazy-project"
    >
      {{ project.data.name }}
    </p>
  </main>
</template>
