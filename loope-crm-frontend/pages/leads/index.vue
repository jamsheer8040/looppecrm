<template>
  <div class="pt-6 max-w-full">
    <!-- Header Section -->
    <div class="bg-crm-bg pb-3 space-y-4 pt-0">
      <!-- Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-lg font-bold text-crm-text">Leads & Prospects</h2>
          <p class="text-[10px] text-crm-text-secondary mt-0.5">Manage and qualify your sales pipeline</p>
        </div>
        
        <div class="flex items-center gap-3">
          <!-- View Toggle -->
          <div class="bg-white border border-crm-border rounded-xl p-1 flex items-center shadow-sm">
            <button 
              @click="view = 'list'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all',
                view === 'list' ? 'bg-indigo-50 text-crm-accent shadow-sm' : 'text-crm-muted hover:text-crm-text'
              ]"
            >
              <List class="w-3.5 h-3.5" />
              List
            </button>
            <button 
              @click="view = 'kanban'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all',
                view === 'kanban' ? 'bg-indigo-50 text-crm-accent shadow-sm' : 'text-crm-muted hover:text-crm-text'
              ]"
            >
              <Kanban class="w-3.5 h-3.5" />
              Kanban
            </button>
          </div>

          <UiButton v-if="canCreate" variant="secondary" :disabled="isAllBranchesView" data-import-leads @click="showImport = true">
            <template #leading><Upload class="w-4 h-4" /></template>
            Import
          </UiButton>
          <UiButton v-if="canCreate" @click="handleCreate" :disabled="isAllBranchesView">
            <template #leading><Plus class="w-4 h-4" /></template>
            New Lead
          </UiButton>
          <p v-if="canCreate && isAllBranchesView" class="text-[10px] text-amber-600 font-semibold mt-1">Switch to a specific branch to add leads</p>
        </div>
      </div>



      <!-- Filters Bar -->
      <div class="bg-white border border-crm-border rounded-xl p-3 shadow-sm flex flex-col md:flex-row gap-4 items-center">
        <div class="w-full md:w-72">
          <UiInput
            v-model="search"
            placeholder="Search leads..."
            no-margin
          >
            <template #leading><Search class="w-4 h-4" /></template>
          </UiInput>
        </div>
        
        <div class="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <UiSelect
            v-if="view === 'list'"
            v-model="convertedFilter"
            :options="convertedOptions"
            class="w-full md:w-40"
            data-lead-converted-filter
          />
          <UiSelect
            v-model="statusFilter"
            placeholder="All Statuses"
            :options="statusOptions"
            class="w-full md:w-36"
          />
          <UiSelect
            v-model="dueFilter"
            :options="dueOptions"
            class="w-full md:w-40"
            data-lead-due-filter
          />
          <UiBrandMultiSelect
            v-model="brandFilter"
            class="w-full md:w-52"
          />
          <UiSelect
            v-if="isAdminOrManager"
            v-model="assignedFilter"
            placeholder="All Owners"
            :options="userOptions"
            class="w-full md:w-44"
          />
        </div>

        <UiButton variant="secondary" size="sm" class="md:ml-auto" @click="resetFilters">
          Reset
        </UiButton>
      </div>
    </div>


    <!-- List View -->
    <div v-if="view === 'list'" class="space-y-4 pt-4">
      <p v-if="leadsStore.error" role="alert" class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-crm-danger" data-leads-error>
        {{ leadsStore.error }} <button type="button" class="underline font-semibold" @click="refreshResults">Retry</button>
      </p>
      <UiTable
        class="lead-list-table"
        :columns="columns"
        :items="leadsStore.leads"
        :loading="leadsStore.loading"
        clickable
        sticky-headers
        :sort="sort"
        @sort="toggleSort"
        @row-click="goToLead"
      >
        <template #row="{ item }">
          <tr 
            @click="goToLead(item)"
            class="cursor-pointer hover:bg-crm-raised/30 transition-colors border-b border-crm-border last:border-0 group"
          >
            <td class="py-4 px-5 text-xs text-crm-muted">{{ formatDate(item.createdAt) }}</td>
            <td class="py-4 px-5 font-semibold">
              <div class="flex items-center gap-2">
                <div class="flex flex-col min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span>{{ item.company || contactName(item) }}</span>
                    <span
                      v-if="item.urgency === 'URGENT'"
                      class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-rose-50 text-rose-700 border border-rose-200"
                    >
                      Urgent
                    </span>
                    <span
                      v-else-if="item.urgency === 'HIGH'"
                      class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200"
                    >
                      High
                    </span>
                    <span
                      v-if="item.linkedCustomer"
                      class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                      :title="`Linked Customer: ${item.linkedCustomer.name}`"
                    >
                      Customer
                    </span>
                    <span
                      v-else-if="item.parentLead"
                      class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                      title="Repeat inquiry for existing company lead"
                    >
                      Repeat Inquiry
                    </span>
                  </div>
                  <span v-if="item.subject" class="text-xs font-medium text-crm-accent truncate">{{ item.subject }}</span>
                  <span v-if="item.company && contactName(item) && contactName(item).toLowerCase() !== item.company.trim().toLowerCase()" class="text-xs text-crm-text-secondary font-normal">{{ contactName(item) }}</span>
                </div>
              </div>

            </td>
            <td class="py-4 px-5 text-xs font-medium">
              <span v-if="item.brand?.name" class="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-100">
                🏷️ {{ item.brand.name }}
              </span>
              <span v-else class="text-crm-muted">-</span>
            </td>
            <td class="py-4 px-5 text-xs">{{ item.phone }}</td>
            <td class="py-4 px-5 text-xs whitespace-nowrap">{{ sourceLabel(item.source) }}</td>
            <td class="py-4 px-5">
              <LeadsStatusSelect :lead="item" :busy="!!statusSaving[item.id]" @change="changeStage(item, $event)" />
            </td>
            <td class="py-4 px-5 text-xs whitespace-nowrap" :class="item.nextFollowUpDate && leadDate(item.nextFollowUpDate) < dubaiToday() ? 'text-crm-danger' : 'text-crm-muted'">{{ dueLabel(item.nextFollowUpDate) }}</td>
            <td class="lead-score-column py-4 px-5">
              <div class="flex flex-col gap-1 w-[4.2rem]">
                <div class="flex justify-between text-[9px] font-bold text-crm-muted uppercase">
                  <span>Score</span>
                  <span>{{ item.score }}%</span>
                </div>
                <div class="w-full bg-crm-raised h-1.5 rounded-full overflow-hidden">
                  <div 
                    class="h-full rounded-full transition-all duration-500"
                    :class="item.score >= 71 ? 'bg-crm-success' : item.score >= 41 ? 'bg-crm-warning' : 'bg-crm-danger'"
                    :style="{ width: `${item.score}%` }"
                  ></div>
                </div>
              </div>
            </td>
            <td class="py-4 px-5">
              <div class="flex items-center gap-2">
                <UiAvatar :name="item.assignedTo?.name || 'Unassigned'" size="sm" />
                <span class="text-xs whitespace-nowrap truncate max-w-[140px]" :class="item.assignedTo ? '' : 'text-crm-muted'" :title="item.assignedTo?.name || 'Unassigned'" data-lead-assignee>{{ item.assignedTo?.name || 'Unassigned' }}</span>
                <UiTakeButton v-if="!item.assignedTo && canTake" type="lead" :id="item.id" @taken="refreshResults" />
              </div>
            </td>
            <td class="py-4 px-5">
              <div class="flex items-center gap-1" @click.stop>
                <button 
                  v-if="canConvert && (item.assignedTo || isManager) && !item.deals?.length && !isClosedLead(item)"
                  @click="convertLeadToDeal(item)"  
                  title="Convert to Deal"
                  class="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-colors"
                >
                  <CreditCard class="w-3.5 h-3.5" />
                </button>
                <div
                  v-else-if="item.deals?.length"
                  title="Converted to Deal"
                  class="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 opacity-80 cursor-default"
                >
                  <Check class="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <button v-if="canEdit && (item.assignedTo || isManager)" title="Edit lead" @click="editLead(item)" class="p-1.5 rounded-lg hover:bg-crm-raised text-crm-muted hover:text-crm-text transition-colors">
                  <Edit2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </td>
          </tr>
        </template>
      </UiTable>
      
      <!-- Bottom Spacer for consistent padding -->
      <div class="h-10"></div>

      <UiPagination
        v-model="page"
        :total="leadsStore.totalLeads"
        :limit="limit"
      />
    </div>

    <!-- Kanban View -->
    <div v-else ref="boardElement" class="flex gap-2.5 sm:gap-3 w-full overflow-x-auto items-start pt-6 border-t border-crm-border mt-4 justify-start pb-4 scrollbar-thin">




      <UiKanbanColumn
        v-for="status in visibleBoardStatuses"
        :key="status"
        :title="status.replace('_', ' ')"
        :count="board[status]?.total || 0"
        :drop-key="status"
        :drop-active="drag?.target === status && drag?.lead.status !== status"
        :suppress-empty="!!board[status]?.loading || !!board[status]?.error || (drag?.target === status && drag?.lead.status !== status)"
        @drop="onDrop($event, status)"
      >
        <TransitionGroup name="lead-board" tag="div" class="relative flex flex-col gap-3">
          <div v-if="drag?.target === status && drag?.lead.status !== status" :key="`preview-${drag.lead.id}`"
            :data-lead-drop-placeholder="status" :style="{ height: `${drag.height}px` }"
            class="lead-drop-slot pointer-events-none flex-shrink-0 rounded-xl border-2 border-dashed border-crm-accent/60 bg-indigo-50/70 flex items-center justify-center" aria-hidden="true">
            <span class="text-[11px] font-semibold text-crm-accent">{{ drag.phase === 'dragging' ? 'Drop here' : 'Moving…' }}</span>
          </div>
          <div v-for="lead in getDisplayLeadsByStatus(status)" :key="lead.id" :class="landedLead === lead.id ? 'lead-board-landed' : ''">
            <div v-if="drag?.lead.id === lead.id" :data-lead-drag-origin="lead.id" :style="{ height: `${drag.height}px` }"
              class="pointer-events-none rounded-xl border border-dashed border-crm-border bg-crm-raised/30" aria-hidden="true" />
            <LeadsLeadCard v-else :lead="lead" :class="statusSaving[lead.id] ? 'opacity-70' : ''"
              @pointerdown="startDrag($event, lead)" @move="chooseMove(lead)"
              @click="goToLead(lead)" @convert="convertLeadToDeal" />
          </div>
        </TransitionGroup>
        <p v-if="board[status]?.error" class="text-xs text-crm-danger p-2">{{ board[status].error }} <button class="underline" @click="loadColumn(status)">Retry</button></p>
        <p v-if="board[status]?.loading" class="text-xs text-crm-muted p-2">Loading…</p>
        <UiButton v-if="getLeadsByStatus(status).length < (board[status]?.total || 0)" variant="ghost" size="sm" :loading="board[status]?.loading" @click="loadColumn(status, true)">Load More</UiButton>
      </UiKanbanColumn>
    </div>

    <Teleport to="body">
      <div v-if="drag" data-lead-drag-preview aria-hidden="true" class="lead-drag-preview fixed left-0 top-0 z-[100] pointer-events-none"
        :class="drag.phase !== 'dragging' ? 'lead-drag-settling' : ''"
        :style="{ width: `${drag.width}px`, transform: `translate3d(${drag.left}px, ${drag.top}px, 0)` }">
        <LeadsLeadCard :lead="drag.lead" preview class="!shadow-2xl !border-crm-accent/70 ring-1 ring-crm-accent/10" />
      </div>
    </Teleport>

    <!-- Modals -->
    <LeadsLeadFormModal
      v-model="showCreateModal"
      :lead="selectedLead"
      :prefill-customer="prefillCustomer"
      @saved="refreshResults"
    />

    <LeadsImportModal v-model="showImport" @imported="refreshResults" />
    <LeadsStageModal v-model="showStageModal" :lead="stageLead" :initial-status="stageTarget" @saved="handleStageSaved" />
    <DealsDealFormModal
      v-model="showConvertModal"
      :lead="selectedLeadForConversion"
      @saved="refreshResults"
    />

  </div>

</template>

<script setup>
import { dueLabel, leadDate, dubaiToday } from '~/utils/leadDates';
import { 
  List, Kanban, Plus, Search, 
  Edit2, Phone, Mail, CreditCard, Check, Upload
} from 'lucide-vue-next';



definePageMeta({
  middleware: 'auth'
});

const route = useRoute();
const router = useRouter();
const leadsStore = useLeadsStore();
const authStore = useAuthStore();
const api = useApi();


const view = ref(route.query.view || 'list');
const search = ref('');
const searchTerm = useDebounce(search, 300); // wait for a pause in typing before asking the server
const statusFilter = ref('');
const dueFilter = ref('');
const dueOptions = [
  { label: 'Any follow-up', value: '' },
  { label: 'Overdue', value: 'overdue' },
  { label: 'Due today', value: 'today' },
  { label: 'Next 7 days', value: 'week' }
];
// null = most recently updated first. Clicking a column: first order, reversed, then back to default.
const sort = ref(null);
const FIRST_DIR = { createdAt: 'desc', score: 'desc' };
function toggleSort(key) {
  const first = FIRST_DIR[key] || 'asc';
  if (sort.value?.key !== key) sort.value = { key, dir: first };
  else sort.value = sort.value.dir === first ? { key, dir: first === 'asc' ? 'desc' : 'asc' } : null;
}
// Active hides Lost, Archived and Converted leads. Picking a status still shows that status.
const convertedFilter = ref('');
const convertedOptions = [
  { label: 'Active leads', value: '' },
  { label: 'Include lost & archived', value: 'all' },
  { label: 'Converted', value: 'true' }
];
const isClosedLead = lead => ['LOST', 'ARCHIVED'].includes(lead.status);
const brandFilter = ref([]);
const assignedFilter = ref('');
const page = ref(1);
const limit = 20;

const showCreateModal = ref(false);
const showImport = ref(false);
const selectedLead = ref(null);
const prefillCustomer = ref(null);
const showStageModal = ref(false); const stageLead = ref(null); const stageTarget = ref('');
const statusSaving = reactive({});
const landedLead = ref(null);
const boardElement = ref(null);
const { drag, start: beginDrag, suppressClick } = useKanbanPointerDrag(boardElement, (lead, status) => changeStage(lead, status));
function startDrag(event, lead) {
  if (authStore.hasPermission('leads', 'edit') && !statusSaving[lead.id]) beginDrag(event, lead);
}
function chooseMove(lead) {
  if (suppressClick() || statusSaving[lead.id]) return;
  stageLead.value = lead; stageTarget.value = lead.status; showStageModal.value = true;
}
const toast = useToast();
async function changeStage(lead, status) {
  if (!authStore.hasPermission('leads', 'edit') || statusSaving[lead.id] || lead.status === status) return false;
  if (['FOLLOW_UP', 'LOST', 'ARCHIVED'].includes(status)) {
    stageLead.value = lead; stageTarget.value = status; showStageModal.value = true;
    return false;
  }
  statusSaving[lead.id] = true;
  const generation = boardGeneration;
  try {
    const saved = await leadsStore.changeStatus(lead.id, status, { expectedRevision: lead.revision });
    if (view.value === 'kanban' && generation === boardGeneration) commitBoardMove(lead, saved);
    else await refreshResults();
    return true;
  } catch (err) { toast.showError(err.data?.message || 'Could not change the lead status. Refresh and try again.'); return false; }
  finally { statusSaving[lead.id] = false; }
}
function commitBoardMove(previous, saved) {
  landedLead.value = saved.id;
  if (previous.status === saved.status) {
    const column = board[saved.status];
    if (column) column.items = column.items.map(item => item.id === saved.id ? { ...item, ...saved } : item);
    return;
  }
  const source = board[previous.status];
  const destination = board[saved.status];
  if (source) { source.items = source.items.filter(item => item.id !== saved.id); source.total = Math.max(0, source.total - 1); source.needsRefresh = true; }
  if (destination) {
    const alreadyPresent = destination.items.some(item => item.id === saved.id);
    destination.items = [{ ...previous, ...saved }, ...destination.items.filter(item => item.id !== saved.id)];
    if (!alreadyPresent) destination.total++;
    destination.needsRefresh = true;
  }
}
async function handleStageSaved(saved) {
  if (view.value === 'kanban' && stageLead.value && saved) commitBoardMove(stageLead.value, saved);
  else await refreshResults();
}
const { isAllBranchesView, guardCreate } = useBranchGuard();

const showConvertModal = ref(false);
const selectedLeadForConversion = ref(null);

const convertLeadToDeal = (lead) => {
  selectedLeadForConversion.value = lead;
  showConvertModal.value = true;
};


const users = ref([]);
const isAdminOrManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role));
// Same rules the server applies, so nobody sees a button that would be refused.
const canCreate = computed(() => authStore.hasPermission('leads', 'create'));
const { isManager, canTake } = useAssignees();
const canEdit = computed(() => authStore.hasPermission('leads', 'edit'));
const canConvert = computed(() => authStore.hasPermission('leads', 'convert_deal') && authStore.hasPermission('deals', 'create'));

const columns = [
  { label: 'Created', key: 'createdAt', sortable: true },
  { label: 'Name', key: 'company', sortable: true },
  { label: 'Brand', key: 'brand', sortable: true },
  { label: 'Phone', key: 'phone' },
  { label: 'Source', key: 'source' },
  { label: 'Status', key: 'status', sortable: true },
  { label: 'Next Follow-up', key: 'nextFollowUpDate', sortable: true },
  { label: 'Score', key: 'score', class: 'lead-score-column', sortable: true },
  { label: 'Owner', key: 'assignedTo', sortable: true },
  { label: '', key: 'actions' }
];

const sourceLabelMap = ref({ MANUAL: 'Manual Entry', WHATSAPP: 'WhatsApp', IMPORT: 'External Import', WEB: 'Web Form' });
const sourceLabel = (source) => sourceLabelMap.value[source] || source || '-';
const contactName = lead => [lead.firstName, lead.lastName].filter(Boolean).join(' ').trim();

const statusOptions = [
  { label: 'All Statuses', value: '' },
  { label: 'New', value: 'NEW' },
  { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' },
  { label: 'Follow Up', value: 'FOLLOW_UP' },
  { label: 'Lost', value: 'LOST' },
  { label: 'Archived', value: 'ARCHIVED' }
];

const kanbanStatuses = ['NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED'];
const visibleBoardStatuses = computed(() => statusFilter.value ? kanbanStatuses.filter(status => status === statusFilter.value) : kanbanStatuses);
const board = reactive({});
let boardGeneration = 0;
async function loadColumn(status, more = false, generation = boardGeneration) {
  if (more && board[status]?.loading) return;
  const previous = more ? board[status]?.items || [] : [];
  const nextPage = more ? (board[status]?.page || 0) + 1 : 1;
  const rebase = more && board[status]?.needsRefresh;
  board[status] = { items: previous, total: board[status]?.total || 0, page: nextPage - 1, loading: true, error: '' };
  try {
    // Local moves shift server page boundaries. Re-read the loaded prefix on
    // the next Load More so no record is skipped, while keeping cards visible.
    const pages = rebase ? Array.from({ length: nextPage }, (_, index) => index + 1) : [nextPage];
    const responses = await Promise.all(pages.map(page => api.get('/leads', { ...currentParams.value, status, page, limit: 20 })));
    const response = responses[responses.length - 1];
    if (generation !== boardGeneration) return;
    const items = new Map([...(rebase ? [] : previous), ...responses.flatMap(result => result.data || [])].map(item => [item.id, item]));
    board[status] = { items: [...items.values()], total: response.pagination?.total || 0, page: nextPage, loading: false, error: '', needsRefresh: false };
  } catch (err) {
    if (generation !== boardGeneration) return;
    board[status] = { ...board[status], loading: false, error: err.data?.message || 'Could not load this stage.' };
  }
}
async function refreshBoard() {
  const generation = ++boardGeneration;
  await Promise.all(visibleBoardStatuses.value.map(status => loadColumn(status, false, generation)));
}
async function refreshResults() {
  if (view.value === 'kanban') await refreshBoard();
  else await leadsStore.fetchLeads(currentParams.value);
}

const currentParams = computed(() => ({
  page: page.value,
  limit: limit,
  search: searchTerm.value.trim(),
  status: statusFilter.value,
  ...(dueFilter.value ? { due: dueFilter.value } : {}),
  ...(view.value === 'list' && sort.value ? { sort: sort.value.key, dir: sort.value.dir } : {}),
  brandId: Array.isArray(brandFilter.value) ? brandFilter.value.join(',') : brandFilter.value,
  assignedToId: assignedFilter.value,
  ...(view.value === 'list' && convertedFilter.value === 'true' ? { converted: 'true' } : {}),
  ...(view.value === 'list' && !convertedFilter.value ? { active: 'true' } : {})
}));

// A changed filter starts again from page 1. Runs immediately, so only one request is sent.
watch([searchTerm, statusFilter, dueFilter, convertedFilter, brandFilter, assignedFilter, sort], () => { page.value = 1; }, { flush: 'sync', deep: true });


// Sync view with URL
watch(view, (v) => {
  router.push({ query: { ...route.query, view: v } });
});

// Fetch Leads
watch([currentParams, view], () => {
  refreshResults();
}, { immediate: true, deep: true });

// Fetch Users and Lead Sources for filter/display
onMounted(async () => {
  if (route.query.create && route.query.customerId) {
    prefillCustomer.value = { id: String(route.query.customerId), label: String(route.query.label || '') };
    selectedLead.value = null;
    showCreateModal.value = true;
    router.replace('/leads');
  }
  api.get('/lead-sources').then(list => {
    if (Array.isArray(list)) {
      const next = { ...sourceLabelMap.value };
      list.forEach(s => { if (s?.value && s?.label) next[s.value] = s.label; });
      sourceLabelMap.value = next;
    }
  }).catch(() => {});
  if (isAdminOrManager.value) {
    try {
      const response = await api.get('/users', { limit: 200 });
      users.value = response.data || response;
    } catch (err) {
      console.error('Failed to fetch users:', err);
    }
  }
});

const userOptions = computed(() => {
  // Former employees stay listed (marked), because they may still hold leads that need reassigning.
  const people = users.value.filter(u => u.role !== 'EXTERNAL_ENGINEER')
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name));
  return [
    { label: 'All Owners', value: '' },
    { label: 'Unassigned', value: 'unassigned' },
    ...people.map(u => ({ label: u.isActive ? u.name : `${u.name} (inactive)`, value: u.id }))
  ];
});

const getLeadsByStatus = (status) => {
  return board[status]?.items || [];
};
const getDisplayLeadsByStatus = status => getLeadsByStatus(status).filter(lead => !drag.value || lead.id !== drag.value.lead.id || status === drag.value.lead.status);


const resetFilters = () => {
  search.value = '';
  statusFilter.value = '';
  dueFilter.value = '';
  sort.value = null;
  convertedFilter.value = '';
  brandFilter.value = [];
  assignedFilter.value = '';
  page.value = 1;
};

const goToLead = (lead) => {
  if (suppressClick()) return;
  navigateTo(`/leads/${lead.id}`);
};

const handleCreate = () => {
  if (!guardCreate()) return;
  selectedLead.value = null;
  prefillCustomer.value = null;
  showCreateModal.value = true;
};

const editLead = (lead) => {
  if (!guardCreate()) return;
  selectedLead.value = lead;
  prefillCustomer.value = null;
  showCreateModal.value = true;
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

// Drag & Drop
const onDrop = async (event, newStatus) => {
  event.preventDefault();
  if (!authStore.hasPermission('leads', 'edit')) return;
  const leadId = event.dataTransfer.getData('leadId');
  if (!leadId) return;

  const lead = Object.values(board).flatMap(column => column.items).find(item => item.id === leadId);
  if (!lead || lead.status === newStatus) return;
  await changeStage(lead, newStatus);
};
</script>

<style scoped>
.lead-list-table :deep(.lead-score-column) {
  width: 5.95rem;
  min-width: 5.95rem;
  max-width: 5.95rem;
  padding-inline: .875rem;
}
.scrollbar-thin::-webkit-scrollbar { height: 6px; }
.scrollbar-thin::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 10px; }
</style>

<style>
html.lead-pointer-dragging, html.lead-pointer-dragging * { cursor: grabbing !important; user-select: none !important; }
.lead-drag-preview { will-change: transform; }
.lead-drag-settling { transition: transform 180ms cubic-bezier(.2,.8,.2,1), width 180ms ease; }
.lead-board-move { transition: transform 200ms cubic-bezier(.2,.8,.2,1); }
.lead-board-enter-active, .lead-board-leave-active { transition: opacity 160ms ease, transform 180ms ease; }
.lead-board-enter-from:not(.lead-board-landed), .lead-board-leave-to { opacity: 0; transform: translateY(6px) scale(.98); }
.lead-board-leave-active { position: absolute; width: 100%; pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .lead-drag-settling, .lead-board-move, .lead-board-enter-active, .lead-board-leave-active { transition: none; }
}
</style>
