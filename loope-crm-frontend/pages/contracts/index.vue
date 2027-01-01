<template>
  <div class="space-y-5 pb-10" data-contracts-page>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-crm-text">AMC Contracts</h1>
        <p class="text-sm text-crm-text-secondary mt-1">Maintenance contracts, call allowance, preventive visits and renewals.</p>
      </div>
      <UiButton v-if="auth.hasPermission('contracts', 'create')" data-new-contract @click="openNew()"><template #leading><Plus class="w-4 h-4" /></template>New Contract</UiButton>
    </div>

    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      <button v-for="v in views" :key="v.value" type="button" class="text-left rounded-xl border p-3 transition-colors"
        :class="status === v.value ? 'border-crm-accent bg-indigo-50/60' : 'border-crm-border bg-white hover:border-crm-accent/50'" @click="status = v.value; reload()">
        <span class="text-[10px] font-bold uppercase tracking-wider" :class="v.tone">{{ v.label }}</span>
        <span class="block text-xl font-black text-crm-text">{{ v.count ?? '–' }}</span>
      </button>
    </div>

    <div class="bg-white border border-crm-border rounded-xl p-3 flex flex-wrap gap-3">
      <UiInput v-model="search" placeholder="Search contract number, title or customer…" class="flex-1 min-w-[220px]" @update:model-value="searchChanged" />
      <UiSelect v-model="status" :options="statusOptions" class="sm:w-44" @update:model-value="reload" />
    </div>

    <p v-if="error" role="alert" class="text-crm-danger text-sm">{{ error }} <button type="button" class="underline" @click="load">Retry</button></p>
    <div v-if="loading && !items.length" class="space-y-2"><UiSkeleton v-for="i in 4" :key="i" class="h-16 w-full" /></div>
    <UiCard v-else-if="!items.length && !error"><p class="py-10 text-sm text-crm-muted text-center">No contracts here.</p></UiCard>
    <div v-else class="bg-white border border-crm-border rounded-xl overflow-x-auto">
      <table class="w-full text-sm min-w-[860px]">
        <thead><tr class="text-left text-[11px] uppercase tracking-wider text-crm-muted border-b border-crm-border">
          <th class="p-3">Contract</th><th class="p-3">Customer</th><th class="p-3">Period</th><th class="p-3">Status</th><th class="p-3 w-56">Calls</th><th class="p-3">Preventive visits</th><th class="p-3">Owner</th>
        </tr></thead>
        <tbody>
          <tr v-for="c in items" :key="c.id" class="border-b border-crm-border/60 hover:bg-crm-raised/40 cursor-pointer" :data-contract-row="c.contractNumber" @click="navigateTo(`/contracts/${c.id}`)">
            <td class="p-3"><p class="font-semibold text-crm-text">{{ c.contractNumber }}</p><p class="text-xs text-crm-muted truncate max-w-[240px]">{{ c.title }}</p></td>
            <td class="p-3 text-crm-text-secondary">{{ c.customer?.name }}</td>
            <td class="p-3 text-xs text-crm-text-secondary">{{ day(c.startDate) }} – {{ day(c.endDate) }}<span v-if="['ACTIVE', 'EXPIRING'].includes(c.displayStatus)" class="block text-crm-muted">{{ c.daysLeft }} days left</span></td>
            <td class="p-3"><span class="text-xs font-semibold px-2 py-1 rounded-full" :class="contractStatus(c.displayStatus).cls">{{ contractStatus(c.displayStatus).label }}</span></td>
            <td class="p-3">
              <p class="text-xs text-crm-text-secondary">{{ callsText(c.usage) }}</p>
              <div v-if="c.usage.limitPercent != null" class="h-1.5 bg-crm-raised rounded-full mt-1 overflow-hidden"><div class="h-full rounded-full" :class="c.usage.limitPercent >= 80 ? 'bg-rose-500' : 'bg-crm-accent'" :style="{ width: `${Math.max(c.usage.limitPercent, 2)}%` }" /></div>
            </td>
            <td class="p-3 text-xs text-crm-text-secondary">{{ c.usage.ppmDone }} / {{ c.usage.ppmPlanned }} done<span v-if="c.usage.ppmOverdue" class="block text-rose-600">{{ c.usage.ppmOverdue }} overdue</span></td>
            <td class="p-3 text-crm-text-secondary">{{ c.owner?.name || 'Unassigned' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="total > limit" class="flex items-center justify-end gap-4 text-sm">
      <UiButton variant="secondary" size="sm" :disabled="page === 1 || loading" @click="page--; load()">Previous</UiButton>
      <span>{{ page }} / {{ Math.ceil(total / limit) }}</span>
      <UiButton variant="secondary" size="sm" :disabled="page * limit >= total || loading" @click="page++; load()">Next</UiButton>
    </div>

    <ContractsFormModal v-model="showForm" :locked-customer="lockedCustomer" @saved="c => navigateTo(`/contracts/${c.id}`)" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { Plus } from 'lucide-vue-next';
import { contractStatus, day, callsText } from '~/utils/contracts';

definePageMeta({ middleware: 'auth' });
const api = useApi(); const auth = useAuthStore(); const route = useRoute(); const router = useRouter();
const items = ref([]); const total = ref(0); const page = ref(1); const limit = 25;
const search = ref(''); const status = ref(''); const loading = ref(false); const error = ref(''); const stats = ref(null);
const showForm = ref(false); const lockedCustomer = ref(null);
const statusOptions = [{ label: 'All statuses', value: '' }, { label: 'Active', value: 'ACTIVE' }, { label: 'Expiring soon', value: 'EXPIRING' }, { label: 'Draft', value: 'DRAFT' },
  { label: 'Expired', value: 'EXPIRED' }, { label: 'Renewed', value: 'RENEWED' }, { label: 'Cancelled', value: 'CANCELLED' }];
const views = computed(() => [
  { value: 'ACTIVE', label: 'Active', tone: 'text-emerald-600', count: stats.value?.active },
  { value: 'EXPIRING', label: `Expiring in ${stats.value?.expiringDays ?? 30} days`, tone: 'text-amber-600', count: stats.value?.expiring },
  { value: 'DRAFT', label: 'Drafts', tone: 'text-slate-500', count: stats.value?.drafts },
  { value: '', label: 'All contracts', tone: 'text-crm-muted', count: stats.value?.all }
]);

let timer; let seq = 0;
const searchChanged = () => { clearTimeout(timer); timer = setTimeout(reload, 250); };
function reload() { page.value = 1; load(); }
async function load() {
  const mine = ++seq; loading.value = true; error.value = '';
  try {
    const r = await api.get('/contracts', { page: page.value, limit, search: search.value || undefined, status: status.value || undefined });
    if (mine === seq) { items.value = r.items; total.value = r.pagination.total; }
  } catch (err) { if (mine === seq) error.value = err.data?.message || 'Could not load contracts'; }
  finally { if (mine === seq) loading.value = false; }
  try { const [s, all] = await Promise.all([api.get('/contracts/stats'), api.get('/contracts', { limit: 1 })]); stats.value = { ...s, all: all.pagination.total }; } catch { /* chips stay blank */ }
}
function openNew(customer = null) { lockedCustomer.value = customer; showForm.value = true; }
onMounted(() => {
  load();
  // Opened from a customer page: ?create=1&customerId=…&label=…
  if (route.query.create && route.query.customerId && auth.hasPermission('contracts', 'create')) {
    openNew({ id: String(route.query.customerId), label: String(route.query.label || '') });
    router.replace('/contracts');
  }
});
onBeforeUnmount(() => { clearTimeout(timer); seq++; });
</script>
