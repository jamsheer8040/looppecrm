<template>
  <UiCard title="AMC Contracts" class="h-full">
    <template #header-action><NuxtLink to="/contracts" class="text-xs text-crm-accent hover:underline">View all</NuxtLink></template>
    <div v-if="loading" class="space-y-3 py-2"><UiSkeleton class="h-14 w-full" /><UiSkeleton class="h-14 w-full" /></div>
    <div v-else class="grid grid-cols-2 gap-3 py-1" data-contract-summary>
      <NuxtLink v-for="t in tiles" :key="t.label" to="/contracts" class="rounded-xl border p-3 hover:border-crm-accent/50" :class="t.box">
        <span class="text-[10px] font-bold uppercase tracking-wider block" :class="t.tone">{{ t.label }}</span>
        <span class="text-2xl font-black text-crm-text">{{ t.value ?? 0 }}</span>
      </NuxtLink>
    </div>
  </UiCard>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
const api = useApi();
const stats = ref(null); const loading = ref(true);
const tiles = computed(() => [
  { label: 'Active', value: stats.value?.active, tone: 'text-emerald-600', box: 'border-emerald-100 bg-emerald-50/40' },
  { label: `Expiring ≤ ${stats.value?.expiringDays ?? 30} days`, value: stats.value?.expiring, tone: 'text-amber-600', box: 'border-amber-100 bg-amber-50/40' },
  { label: 'Overdue preventive visits', value: stats.value?.overduePpm, tone: 'text-rose-600', box: 'border-rose-100 bg-rose-50/40' },
  { label: 'Drafts', value: stats.value?.drafts, tone: 'text-slate-500', box: 'border-crm-border' }
]);
onMounted(async () => { try { stats.value = await api.get('/contracts/stats'); } catch { stats.value = null; } finally { loading.value = false; } });
</script>
