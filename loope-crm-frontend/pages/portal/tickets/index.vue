<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-bold">My requests</h1>
      <UiButton @click="navigateTo('/portal/tickets/new')">Raise a request</UiButton>
    </div>
    <div class="flex gap-1 text-sm">
      <button v-for="s in states" :key="s.value" type="button" class="px-3 py-1.5 rounded-lg" :class="state === s.value ? 'bg-white border border-crm-border font-semibold' : 'text-crm-muted'" @click="state = s.value; load()">{{ s.label }}</button>
    </div>
    <p v-if="!loading && !items.length" class="text-sm text-crm-muted bg-white border border-crm-border rounded-xl p-4">Nothing here.</p>
    <PortalTicketRow v-for="t in items" :key="t.id" :ticket="t" />
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi();
const states = [{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }, { value: '', label: 'All' }];
const state = ref('open'); const items = ref([]); const loading = ref(true);
async function load() { loading.value = true; try { items.value = await api.get('/tickets', { state: state.value || undefined }); } catch { items.value = []; } finally { loading.value = false; } }
onMounted(load);
</script>
