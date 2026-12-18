<template>
  <UiButton v-if="auth.hasPermission('pocs', 'create')" variant="secondary" size="sm" @click="navigateTo({ path: '/pocs', query: { sourceType, sourceId } })">Create POC</UiButton>
</template>
<script setup>
defineProps({ sourceType: String, sourceId: String });
const auth = useAuthStore();
</script>
