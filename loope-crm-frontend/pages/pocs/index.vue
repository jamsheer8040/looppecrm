<template>
  <div class="space-y-6 pb-10">
    <div class="flex flex-wrap items-center justify-between gap-4"><div><h1 class="text-2xl font-bold text-crm-text">POC · Proof of Concept</h1><p class="text-sm text-crm-text-secondary mt-1">Plan customer trials, track time and record outcomes.</p></div><UiButton v-if="auth.hasPermission('pocs', 'create')" @click="openNew">New POC</UiButton></div>
    <div class="bg-white border border-crm-border rounded-xl p-4 flex flex-wrap gap-4">
      <UiInput v-model="search" placeholder="Search POC, customer or vendor…" class="flex-1 min-w-[200px]" @update:model-value="searchChanged" />
      <UiSelect v-model="status" :options="statuses" class="sm:w-48" @update:model-value="page = 1; load()" />
    </div>
    <p v-if="error" role="alert" class="text-crm-danger text-sm">{{ error }} <button type="button" class="underline" @click="load">Retry</button></p>
    <p v-if="loading" role="status" class="text-crm-muted text-sm">Loading POCs…</p>
    <UiCard v-else-if="!items.length && !error"><p class="py-8 text-sm text-crm-muted text-center">No POCs found. Create a POC or start one from a lead, deal, quotation or sales order.</p></UiCard>
    <div v-else class="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <NuxtLink v-for="item in items" :key="item.id" :to="`/pocs/${item.id}`" class="block bg-white border border-crm-border rounded-xl p-5 hover:border-crm-accent/50 transition-colors" data-poc-card>
        <div class="flex flex-wrap justify-between gap-2"><h2 class="font-semibold text-crm-text break-words">{{ item.title }}</h2><span class="text-xs font-semibold px-2 py-1 rounded-full" :class="item.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700' : 'bg-crm-accent/10 text-crm-accent'">{{ label(item.status) }}</span></div>
        <p class="text-sm text-crm-text-secondary mt-3">{{ item.customer?.name || item.lead?.company }} · {{ item.vendor?.name }}</p>
        <p class="text-xs text-crm-muted mt-2">Expected start {{ item.plannedStartDate.slice(0, 10) }} · End {{ item.plannedEndDate.slice(0, 10) }}</p>
        <div class="h-2 bg-crm-raised rounded-full mt-4 overflow-hidden"><div class="h-full bg-crm-accent rounded-full" :style="{ width: `${item.progress.percent}%` }" /></div>
        <div class="flex justify-between text-xs mt-2"><span class="text-crm-muted">{{ item.startedAt ? item.progress.percent + '% time elapsed' : 'Not started' }} · {{ item.assignedTo?.name || 'Unassigned' }}</span><span v-if="item.progress.overdue" class="text-crm-danger">Overdue</span></div>
      </NuxtLink>
    </div>
    <div v-if="total > 20" class="flex items-center justify-end gap-4 text-sm"><UiButton variant="secondary" size="sm" :disabled="page === 1 || loading" @click="page--; load()">Previous</UiButton><span>{{ page }} / {{ Math.ceil(total / 20) }}</span><UiButton variant="secondary" size="sm" :disabled="page * 20 >= total || loading" @click="page++; load()">Next</UiButton></div>
    <PocsFormModal v-model="showForm" :source-type="sourceType" :source-id="sourceId" @saved="created" />
  </div>
</template>
<script setup>
definePageMeta({ middleware: 'auth' });
const api = useApi(); const auth = useAuthStore(); const route = useRoute(); const router = useRouter();
const items = ref([]); const total = ref(0); const page = ref(1); const search = ref(''); const status = ref(''); const loading = ref(false); const error = ref('');
const showForm = ref(false); const sourceType = ref(''); const sourceId = ref(''); let timeout; let request = 0;
const statuses = [{ label: 'All POCs', value: '' }, { label: 'Planned', value: 'PLANNED' }, { label: 'In Progress', value: 'IN_PROGRESS' }, { label: 'Completed', value: 'COMPLETED' }];
const label = value => statuses.find(item => item.value === value)?.label || value;
const searchChanged = () => { clearTimeout(timeout); timeout = setTimeout(() => { page.value = 1; load(); }, 250); };
onBeforeUnmount(() => { clearTimeout(timeout); request++; });
async function load() { const current = ++request; loading.value = true; error.value = ''; try { const result = await api.get('/pocs', { page: page.value, limit: 20, search: search.value, status: status.value || undefined }); if (current === request) { items.value = result.items; total.value = result.pagination.total; } } catch (err) { if (current === request) error.value = err.data?.message || 'Could not load POCs'; } finally { if (current === request) loading.value = false; } }
function openNew() { sourceType.value = ''; sourceId.value = ''; showForm.value = true; }
const created = result => navigateTo(`/pocs/${result.id}`);
onMounted(() => { load(); if (route.query.sourceType && route.query.sourceId && auth.hasPermission('pocs', 'create')) { sourceType.value = String(route.query.sourceType); sourceId.value = String(route.query.sourceId); showForm.value = true; router.replace('/pocs'); } });
</script>
