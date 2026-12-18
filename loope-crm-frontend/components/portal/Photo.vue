<template>
  <a v-if="url" :href="url" target="_blank" rel="noopener" class="block"><img :src="url" :alt="photo.fileName" class="w-full h-24 object-cover rounded-lg border border-crm-border" /></a>
  <div v-else class="w-full h-24 rounded-lg bg-crm-raised animate-pulse" />
</template>
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
const props = defineProps({ photo: { type: Object, required: true } });
const url = ref('');
onMounted(async () => { try { url.value = URL.createObjectURL(await usePortalApi().getBlob(`/photos/${props.photo.id}`)); } catch { url.value = ''; } });
onBeforeUnmount(() => { if (url.value) URL.revokeObjectURL(url.value); });
</script>
