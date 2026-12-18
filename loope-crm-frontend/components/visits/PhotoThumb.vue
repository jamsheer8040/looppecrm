<template>
  <!-- Photos are private: fetched with the user's session, then shown from memory. -->
  <a v-if="url" :href="url" target="_blank" rel="noopener" class="block relative group" :title="photo.fileName">
    <img :src="url" :alt="photo.fileName" class="w-full h-24 object-cover rounded-lg border border-crm-border" />
    <span class="absolute left-1 top-1 text-[10px] font-bold uppercase bg-black/60 text-white rounded px-1.5 py-0.5">{{ label }}</span>
  </a>
  <div v-else class="w-full h-24 rounded-lg bg-crm-raised animate-pulse" />
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
const props = defineProps({ photo: { type: Object, required: true } });
const api = useApi();
const url = ref('');
const label = computed(() => ({ BEFORE: 'Before', AFTER: 'After' }[props.photo.kind] || 'Photo'));
onMounted(async () => { try { url.value = URL.createObjectURL(await api.getBlob(`/visit-photos/${props.photo.id}`)); } catch { url.value = ''; } });
onBeforeUnmount(() => { if (url.value) URL.revokeObjectURL(url.value); });
</script>
