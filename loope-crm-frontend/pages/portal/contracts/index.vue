<template>
  <div class="space-y-4">
    <h1 class="text-2xl font-bold">Maintenance contracts</h1>
    <p v-if="!loading && !items.length" class="text-sm text-crm-muted bg-white border border-crm-border rounded-xl p-4">You have no maintenance contracts with us.</p>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <NuxtLink v-for="c in items" :key="c.id" :to="`/portal/contracts/${c.id}`" class="block bg-white border border-crm-border rounded-xl p-4 hover:border-crm-accent/50" data-portal-contract>
        <div class="flex justify-between gap-2"><span class="text-xs font-semibold text-crm-muted">{{ c.contractNumber }}</span><span class="text-xs font-semibold">{{ STATUS[c.status] || c.status }}</span></div>
        <p class="font-semibold mt-1">{{ c.title }}</p>
        <p class="text-xs text-crm-muted">{{ day(c.startDate) }} – {{ day(c.endDate) }}</p>
        <PortalUsage :usage="c.usage" class="mt-3" />
      </NuxtLink>
    </div>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi(); const items = ref([]); const loading = ref(true);
const STATUS = { ACTIVE: 'Active', EXPIRING: 'Ending soon', EXPIRED: 'Expired', RENEWED: 'Renewed' };
const day = v => new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
onMounted(async () => { try { items.value = await api.get('/contracts'); } catch { items.value = []; } finally { loading.value = false; } });
</script>
