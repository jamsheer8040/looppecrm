<template>
  <DashboardChartViewCard title="Support & Field Tickets" storage-key="loope_dashboard_ticket_view" unit="tickets" empty-text="No open tickets" :segments="segments" :loading="loading">
    <template #summary>
      <div class="grid grid-cols-4 gap-2 pb-3 border-b border-crm-border/50 mb-4" data-ticket-summary>
        <NuxtLink v-for="c in chips" :key="c.label" :to="c.to" class="rounded-lg p-2 text-center hover:bg-crm-raised/60">
          <span class="block text-[10px] font-bold uppercase tracking-wider" :class="c.tone">{{ c.label }}</span>
          <span class="block text-lg font-black text-crm-text">{{ c.value ?? 0 }}</span>
        </NuxtLink>
      </div>
    </template>
    <template #list="{ segments: rows }">
      <div class="space-y-4 py-1">
        <div v-for="seg in rows" :key="seg.key">
          <div class="flex items-center justify-between mb-1.5 px-1">
            <span class="text-xs font-bold text-crm-text uppercase tracking-wider">{{ seg.label }}</span>
            <span class="text-xs font-bold text-crm-text">{{ seg.value }}</span>
          </div>
          <div class="h-2.5 bg-crm-bg rounded-full overflow-hidden border border-crm-border/50">
            <div class="h-full rounded-full" :style="{ width: `${Math.max(seg.percent, 2)}%`, background: seg.color }"></div>
          </div>
        </div>
        <p v-if="!rows.length" class="text-sm text-crm-muted text-center py-6">No open tickets</p>
      </div>
    </template>
  </DashboardChartViewCard>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { TICKET_STATUSES, OPEN_STATUSES } from '~/utils/tickets';

const api = useApi();
const stats = ref(null); const loading = ref(true);
const segments = computed(() => (stats.value?.byStatus || [])
  .filter(r => OPEN_STATUSES.includes(r.status) && r.count)
  .sort((a, b) => OPEN_STATUSES.indexOf(a.status) - OPEN_STATUSES.indexOf(b.status))
  .map(r => { const m = TICKET_STATUSES.find(s => s.value === r.status); return { key: r.status, label: m.label, value: r.count, color: m.color }; }));
const chips = computed(() => [
  { label: 'Open', value: stats.value?.open, tone: 'text-indigo-500', to: '/tickets' },
  { label: 'Due today', value: stats.value?.dueToday, tone: 'text-amber-600', to: '/tickets' },
  { label: 'Breached', value: stats.value?.breached, tone: 'text-rose-500', to: '/tickets' },
  { label: 'Unassigned', value: stats.value?.unassigned, tone: 'text-slate-500', to: '/tickets' }
]);
onMounted(async () => {
  try { stats.value = await api.get('/tickets/stats'); } catch { stats.value = null; }
  finally { loading.value = false; }
});
</script>
