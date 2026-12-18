<template>
  <div class="space-y-6" data-portal-home>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Hello{{ me ? `, ${me.name.split(' ')[0]}` : '' }}</h1>
        <p class="text-sm text-crm-muted mt-1">{{ me?.customer?.name }}</p>
      </div>
      <UiButton data-portal-new @click="navigateTo('/portal/tickets/new')">Raise a request</UiButton>
    </div>

    <section class="space-y-3">
      <h2 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Maintenance contracts</h2>
      <p v-if="!contracts.length" class="text-sm text-crm-muted bg-white border border-crm-border rounded-xl p-4">You have no maintenance contracts with us.</p>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <NuxtLink v-for="c in contracts" :key="c.id" :to="`/portal/contracts/${c.id}`" class="block bg-white border border-crm-border rounded-xl p-4 hover:border-crm-accent/50">
          <div class="flex justify-between gap-2"><span class="text-xs font-semibold text-crm-muted">{{ c.contractNumber }}</span><span class="text-xs font-semibold" :class="statusTone(c.status)">{{ statusText(c.status) }}</span></div>
          <p class="font-semibold mt-1">{{ c.title }}</p>
          <p class="text-xs text-crm-muted">{{ day(c.startDate) }} – {{ day(c.endDate) }}</p>
          <PortalUsage :usage="c.usage" class="mt-3" />
        </NuxtLink>
      </div>
    </section>

    <section class="space-y-3">
      <div class="flex items-center justify-between"><h2 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Open requests</h2><NuxtLink to="/portal/tickets" class="text-xs text-crm-accent hover:underline">All requests</NuxtLink></div>
      <p v-if="!open.length" class="text-sm text-crm-muted bg-white border border-crm-border rounded-xl p-4">No open requests.</p>
      <PortalTicketRow v-for="t in open" :key="t.id" :ticket="t" />
    </section>
  </div>
</template>

<script setup>
import { ref, inject, onMounted } from 'vue';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi(); const me = inject('portalMe');
const contracts = ref([]); const open = ref([]);
const day = v => new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
const statusText = s => ({ ACTIVE: 'Active', EXPIRING: 'Ending soon', EXPIRED: 'Expired', RENEWED: 'Renewed' }[s] || s);
const statusTone = s => ({ ACTIVE: 'text-emerald-700', EXPIRING: 'text-amber-700', EXPIRED: 'text-rose-700' }[s] || 'text-crm-muted');
onMounted(async () => {
  try { [contracts.value, open.value] = await Promise.all([api.get('/contracts'), api.get('/tickets', { state: 'open' })]); } catch { /* handled */ }
});
</script>
