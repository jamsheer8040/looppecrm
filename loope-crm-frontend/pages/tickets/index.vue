<template>
  <div class="space-y-5 pb-10" data-tickets-page>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-crm-text">Service Tickets</h1>
        <p class="text-sm text-crm-text-secondary mt-1">Installations, support, site visits and POC work, with SLA tracking.</p>
      </div>
      <div class="flex items-center gap-2">
        <div class="flex items-center gap-1 rounded-lg bg-crm-raised/60 p-0.5" role="group" aria-label="Layout">
          <button v-for="opt in layouts" :key="opt.value" type="button" :title="opt.label" :aria-pressed="layout === opt.value"
            class="p-1.5 rounded-md" :class="layout === opt.value ? 'bg-white text-crm-accent shadow-sm' : 'text-crm-muted hover:text-crm-text'" @click="setLayout(opt.value)">
            <component :is="opt.icon" class="w-4 h-4" />
          </button>
        </div>
        <UiButton v-if="auth.hasPermission('tickets', 'create')" data-new-ticket @click="openNew()">
          <template #leading><Plus class="w-4 h-4" /></template>New Ticket
        </UiButton>
      </div>
    </div>

    <!-- Summary chips double as views -->
    <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
      <button v-for="v in views" :key="v.value" type="button" class="text-left rounded-xl border p-3 transition-colors"
        :class="view === v.value ? 'border-crm-accent bg-indigo-50/60' : 'border-crm-border bg-white hover:border-crm-accent/50'" :data-view="v.value" @click="setView(v.value)">
        <span class="text-[10px] font-bold uppercase tracking-wider" :class="v.tone">{{ v.label }}</span>
        <span class="block text-xl font-black text-crm-text">{{ v.count ?? '–' }}</span>
      </button>
    </div>

    <div class="bg-white border border-crm-border rounded-xl p-3 flex flex-wrap gap-3">
      <UiInput v-model="search" placeholder="Search number, title, customer, serial…" class="flex-1 min-w-[220px]" @update:model-value="searchChanged" />
      <UiSelect v-model="type" :options="[{ label: 'All types', value: '' }, ...TICKET_TYPES.map(t => ({ label: t.label, value: t.value }))]" class="sm:w-52" @update:model-value="reload" />
      <UiSelect v-model="priority" :options="[{ label: 'All priorities', value: '' }, ...PRIORITIES]" class="sm:w-40" @update:model-value="reload" />
      <UiSelect v-if="layout === 'list'" v-model="status" :options="[{ label: 'Any status', value: '' }, ...TICKET_STATUSES.map(s => ({ label: s.label, value: s.value }))]" class="sm:w-40" @update:model-value="reload" />
    </div>

    <p v-if="error" role="alert" class="text-crm-danger text-sm">{{ error }} <button type="button" class="underline" @click="load">Retry</button></p>
    <div v-if="loading && !items.length" class="space-y-2"><UiSkeleton v-for="i in 5" :key="i" class="h-14 w-full" /></div>
    <UiCard v-else-if="!items.length && !error"><p class="py-10 text-sm text-crm-muted text-center">No tickets here.</p></UiCard>

    <!-- List -->
    <div v-else-if="layout === 'list'" class="bg-white border border-crm-border rounded-xl overflow-x-auto">
      <table class="w-full text-sm min-w-[860px]">
        <thead>
          <tr class="text-left text-[11px] uppercase tracking-wider text-crm-muted border-b border-crm-border">
            <th class="p-3">Ticket</th><th class="p-3">Customer</th><th class="p-3">Type</th><th class="p-3">Priority</th><th class="p-3">Status</th><th class="p-3">SLA</th><th class="p-3">Assigned</th><th class="p-3">Updated</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in items" :key="t.id" class="border-b border-crm-border/60 hover:bg-crm-raised/40 cursor-pointer" :data-ticket-row="t.ticketNumber" @click="navigateTo(`/tickets/${t.id}`)">
            <td class="p-3"><p class="font-semibold text-crm-text">{{ t.ticketNumber }}</p><p class="text-xs text-crm-muted truncate max-w-[260px]">{{ t.title }}</p></td>
            <td class="p-3 text-crm-text-secondary">{{ who(t) }}</td>
            <td class="p-3 text-crm-text-secondary">{{ typeLabel(t.type) }}</td>
            <td class="p-3 font-semibold" :class="priorityMeta(t.priority).cls">{{ priorityMeta(t.priority).label }}</td>
            <td class="p-3"><span class="text-xs font-semibold px-2 py-1 rounded-full" :class="statusMeta(t.status).cls">{{ statusMeta(t.status).label }}</span></td>
            <td class="p-3"><TicketsSlaBadge :ticket="t" /></td>
            <td class="p-3 text-crm-text-secondary">{{ t.assignedTo?.name || 'Unassigned' }}</td>
            <td class="p-3 text-xs text-crm-muted">{{ dateTime(t.updatedAt) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Board -->
    <div v-else class="flex gap-4 overflow-x-auto pb-2" data-ticket-board>
      <div v-for="col in boardColumns" :key="col.value" class="w-72 shrink-0 bg-crm-raised/40 rounded-xl p-3">
        <div class="flex items-center justify-between mb-3 px-1">
          <span class="text-xs font-bold uppercase tracking-wider text-crm-text">{{ col.label }}</span>
          <span class="text-xs text-crm-muted">{{ byStatus(col.value).length }}</span>
        </div>
        <div class="space-y-2">
          <NuxtLink v-for="t in byStatus(col.value)" :key="t.id" :to="`/tickets/${t.id}`" class="block bg-white border border-crm-border rounded-lg p-3 hover:border-crm-accent/50">
            <div class="flex justify-between gap-2"><span class="text-xs font-semibold text-crm-muted">{{ t.ticketNumber }}</span><span class="text-xs font-semibold" :class="priorityMeta(t.priority).cls">{{ priorityMeta(t.priority).label }}</span></div>
            <p class="text-sm font-semibold text-crm-text mt-1 line-clamp-2">{{ t.title }}</p>
            <p class="text-xs text-crm-muted mt-1">{{ who(t) }} · {{ typeLabel(t.type) }}</p>
            <div class="flex items-center justify-between mt-2"><span class="text-xs text-crm-text-secondary">{{ t.assignedTo?.name || 'Unassigned' }}</span><TicketsSlaBadge :ticket="t" /></div>
          </NuxtLink>
          <p v-if="!byStatus(col.value).length" class="text-xs text-crm-muted text-center py-4">Empty</p>
        </div>
      </div>
    </div>

    <div v-if="layout === 'list' && total > limit" class="flex items-center justify-end gap-4 text-sm">
      <UiButton variant="secondary" size="sm" :disabled="page === 1 || loading" @click="page--; load()">Previous</UiButton>
      <span>{{ page }} / {{ Math.ceil(total / limit) }}</span>
      <UiButton variant="secondary" size="sm" :disabled="page * limit >= total || loading" @click="page++; load()">Next</UiButton>
    </div>

    <TicketsFormModal v-model="showForm" :prefill="prefill" @saved="t => navigateTo(`/tickets/${t.id}`)" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { Plus, List, Columns3 } from 'lucide-vue-next';
import { TICKET_TYPES, TICKET_STATUSES, PRIORITIES, typeLabel, statusMeta, priorityMeta, dateTime } from '~/utils/tickets';

definePageMeta({ middleware: 'auth' });
const api = useApi(); const auth = useAuthStore(); const route = useRoute(); const router = useRouter();

const LAYOUT_KEY = 'loope_tickets_layout', VIEW_KEY = 'loope_tickets_view';
const layouts = [{ value: 'list', label: 'List', icon: List }, { value: 'board', label: 'Board', icon: Columns3 }];
const layout = ref('list'); const view = ref('open');
const items = ref([]); const total = ref(0); const page = ref(1); const limit = 25;
const search = ref(''); const type = ref(''); const priority = ref(''); const status = ref('');
const loading = ref(false); const error = ref(''); const stats = ref(null);
const showForm = ref(false); const prefill = ref(null);

const views = computed(() => [
  { value: 'open', label: 'Open', tone: 'text-indigo-500', count: stats.value?.open },
  { value: 'mine', label: 'My tickets', tone: 'text-sky-600', count: stats.value?.mine },
  { value: 'unassigned', label: 'Unassigned', tone: 'text-slate-500', count: stats.value?.unassigned },
  { value: 'breached', label: 'SLA breached', tone: 'text-rose-500', count: stats.value?.breached },
  { value: 'all', label: 'All tickets', tone: 'text-crm-muted', count: stats.value?.all }
]);
const boardColumns = TICKET_STATUSES.filter(s => !['CLOSED', 'CANCELLED'].includes(s.value));
const byStatus = s => items.value.filter(t => t.status === s);
const who = t => t.customer?.name || t.customer?.company || t.lead?.company || [t.lead?.firstName, t.lead?.lastName].filter(Boolean).join(' ') || t.contactName || '—';

let timer; let seq = 0;
const searchChanged = () => { clearTimeout(timer); timer = setTimeout(reload, 250); };
function reload() { page.value = 1; load(); }
function setLayout(v) { layout.value = v; localStorage.setItem(LAYOUT_KEY, v); reload(); }
function setView(v) { view.value = v; localStorage.setItem(VIEW_KEY, v); reload(); }

async function load() {
  const mine = ++seq; loading.value = true; error.value = '';
  try {
    const board = layout.value === 'board';
    const q = { page: board ? 1 : page.value, limit: board ? 200 : limit, search: search.value || undefined, type: type.value || undefined,
      priority: priority.value || undefined, view: view.value === 'all' ? undefined : view.value, status: !board && status.value ? status.value : undefined };
    const r = await api.get('/tickets', q);
    if (mine === seq) { items.value = r.items; total.value = r.pagination.total; }
  } catch (err) { if (mine === seq) error.value = err.data?.message || 'Could not load tickets'; }
  finally { if (mine === seq) loading.value = false; }
  loadStats();
}
async function loadStats() {
  try {
    const [s, mineCount, all] = await Promise.all([api.get('/tickets/stats'), api.get('/tickets', { view: 'mine', limit: 1 }), api.get('/tickets', { limit: 1 })]);
    stats.value = { ...s, mine: mineCount.pagination.total, all: all.pagination.total };
  } catch { /* chips stay blank */ }
}

function openNew(p = null) { prefill.value = p; showForm.value = true; }

onMounted(() => {
  layout.value = localStorage.getItem(LAYOUT_KEY) === 'board' ? 'board' : 'list';
  const savedView = localStorage.getItem(VIEW_KEY); if (['open', 'mine', 'unassigned', 'breached', 'all'].includes(savedView)) view.value = savedView;
  load();
  // Opened from a customer, order, lead, deal or POC page: ?create=TYPE&customerId=…&label=…
  const q = route.query;
  if (q.create && auth.hasPermission('tickets', 'create')) {
    const p = { type: String(q.create), label: q.label ? String(q.label) : '' };
    for (const k of ['customerId', 'salesOrderId', 'leadId', 'dealId', 'pocId', 'contractId', 'chatThreadId']) if (q[k]) p[k] = String(q[k]);
    openNew(p);
    router.replace('/tickets');
  }
});
onBeforeUnmount(() => { clearTimeout(timer); seq++; });
</script>
