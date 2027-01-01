<template>
  <div class="pt-6 max-w-full">
    <!-- Header Section -->
    <div class="bg-crm-bg pb-3 space-y-4 pt-0">
      <!-- Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-lg font-bold text-crm-text">Deals</h2>
          <p class="text-[10px] text-crm-text-secondary mt-0.5">Track and manage your revenue opportunities</p>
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

          <UiButton @click="handleCreate" :disabled="isAllBranchesView">
            <template #leading><Plus class="w-4 h-4" /></template>
            New Deal
          </UiButton>
          <p v-if="isAllBranchesView" class="text-[10px] text-amber-600 font-semibold mt-1">Switch to a specific branch to add deals</p>
        </div>
      </div>



      <!-- Filters Bar -->
      <div class="bg-white border border-crm-border rounded-xl p-3 shadow-sm flex flex-col md:flex-row gap-4 items-center">
        <div class="w-full md:w-80">
          <UiInput
            v-model="search"
            placeholder="Search deals..."
            no-margin
          >
            <template #leading><Search class="w-4 h-4" /></template>
          </UiInput>
        </div>
        
        <div class="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
          <button 
            v-for="opt in statusOptions"
            :key="opt.value"
            @click="statusFilter = opt.value"
            :class="[
              'px-3 py-1.5 text-xs font-bold rounded-lg border transition-all whitespace-nowrap',
              statusFilter === opt.value
                ? 'bg-crm-accent text-white border-crm-accent shadow-sm'
                : 'bg-crm-raised/50 text-crm-text-secondary border-crm-border hover:bg-crm-raised'
            ]"
          >
            {{ opt.label }}
          </button>
        </div>

        <div v-if="isAdminOrManager" class="w-full md:w-48">
          <UiSelect
            v-model="ownerFilter"
            placeholder="All Owners"
            :options="userOptions"
            no-margin
          />
        </div>


        <div class="md:ml-auto flex items-center gap-4">
          <div class="flex flex-col items-end">
            <p class="text-[10px] uppercase font-bold text-crm-muted tracking-widest">Total Pipeline</p>
            <p class="text-sm font-bold text-crm-text">{{ formatCurrency(totalValue) }}</p>
          </div>
          <div class="w-px h-8 bg-crm-border" />
          <UiButton variant="ghost" size="sm" @click="resetFilters">
            Reset
          </UiButton>
        </div>
      </div>
    </div>


    <!-- Kanban View -->
    <div v-if="view === 'kanban'" class="flex gap-2.5 sm:gap-3 w-full overflow-x-auto items-start pt-6 border-t border-crm-border mt-4 justify-start pb-4 scrollbar-thin">




      <UiKanbanColumn
        v-for="stage in dealsStore.stages"
        :key="stage.id"
        :title="stage.name"
        :count="getDealsByStage(stage.id).length"
        :value="getStageTotal(stage.id)"
        @drop="onDrop($event, stage.id)"
      >
        <DealsDealCard
          v-for="deal in getDealsByStage(stage.id)"
          :key="deal.id"
          :deal="deal"
          @dragstart="onDragStart($event, deal)"
          @click="goToDeal(deal)"
          @create-quote="openQuoteModalForDeal"
          @mark-lost="handleMarkLost"
          @view-deal="goToDeal"
          @edit-deal="openEditModal"
        />
      </UiKanbanColumn>
    </div>

    <!-- List View -->
    <div v-else class="space-y-4 pt-4">
      <UiTable
        :columns="columns"
        :items="dealsStore.deals"
        :loading="dealsStore.loading"
        clickable
        sticky-headers
        @row-click="goToDeal"
      >
        <template #row="{ item, index }">
          <tr 
            @click="goToDeal(item)"
            class="cursor-pointer hover:bg-crm-raised/30 transition-colors border-b border-crm-border last:border-0"
            :class="{ 'relative z-30': activeMenuId === item.id }"
          >
            <td class="py-4 px-5 font-semibold text-sm">
              {{ item.title }}
            </td>

            <td class="py-4 px-5 text-xs">{{ item.lead?.firstName }} {{ item.lead?.lastName }}</td>
            <td class="py-4 px-5">
              <UiBadge :status="item.stage?.name">{{ item.stage?.name }}</UiBadge>
            </td>
            <td class="py-4 px-5 font-bold text-sm">{{ formatCurrency(item.value, currencyStore.codeFor(item.branchId)) }}</td>
            <td class="py-4 px-5 text-xs">
              <div class="flex items-center gap-2">
                <span class="w-3 h-3 rounded-full" :class="getProbColor(item.probability)" />
                {{ item.probability }}%
              </div>
            </td>

            <td class="py-4 px-5">
              <div class="flex items-center gap-2">
                <UiAvatar :name="item.owner?.name || 'Unassigned'" size="sm" />
                <span class="text-xs" :class="item.owner ? '' : 'text-crm-muted'">{{ item.owner?.name || 'Unassigned' }}</span>
              </div>
            </td>
            <td class="py-4 px-5 text-xs text-crm-muted">{{ formatDate(item.expectedCloseDate) }}</td>
            <td class="py-4 px-5">
              <UiBadge :status="item.status">{{ item.status }}</UiBadge>
            </td>
            <!-- 3-Dot Action Menu Column -->
            <td class="py-4 px-5 text-right relative" @click.stop>
              <div class="inline-block text-left relative" @click.stop>
                <button
                  type="button"
                  @click.stop="activeMenuId = activeMenuId === item.id ? null : item.id"
                  class="p-1.5 rounded-lg hover:bg-crm-raised text-crm-muted hover:text-crm-text transition-colors cursor-pointer"
                >
                  <MoreVertical class="w-4 h-4" />
                </button>

                <!-- Dropdown Popover -->
                <div 
                  v-if="activeMenuId === item.id"
                  @click.stop
                  :class="[
                    'absolute right-0 w-48 bg-white border border-crm-border rounded-xl shadow-2xl z-50 py-1.5 text-left animate-in fade-in zoom-in-95 duration-100',
                    index >= (dealsStore.deals.length - 2) && dealsStore.deals.length > 2 ? 'bottom-full mb-1' : 'top-full mt-1'
                  ]"
                >
                  <!-- 1. Create Quote -->
                  <button
                    type="button"
                    @click.stop="openQuoteModalForDeal(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-semibold text-crm-accent hover:bg-indigo-50 flex items-center gap-2.5 transition-colors"
                  >
                    <FileText class="w-3.5 h-3.5 text-crm-accent" />
                    <span>+ Create Quote</span>
                  </button>

                  <!-- 2. Mark Lost -->
                  <button
                    v-if="item.status === 'OPEN'"
                    type="button"
                    @click.stop="handleMarkLost(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                  >
                    <Frown class="w-3.5 h-3.5 text-rose-500" />
                    <span>Mark Lost</span>
                  </button>

                  <div class="my-1 border-t border-crm-border/60"></div>

                  <!-- 3. View Details -->
                  <button
                    type="button"
                    @click.stop="goToDeal(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-medium text-crm-text hover:bg-crm-raised flex items-center gap-2.5 transition-colors"
                  >
                    <Eye class="w-3.5 h-3.5 text-crm-muted" />
                    <span>View Details</span>
                  </button>

                  <!-- 4. Edit Deal -->
                  <button
                    type="button"
                    @click.stop="openEditModal(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-medium text-crm-text hover:bg-crm-raised flex items-center gap-2.5 transition-colors"
                  >
                    <Edit3 class="w-3.5 h-3.5 text-crm-muted" />
                    <span>Edit Deal</span>
                  </button>
                </div>
              </div>
            </td>
          </tr>
        </template>
      </UiTable>

      <UiPagination
        v-model="page"
        :total="dealsStore.totalDeals"
        :limit="limit"
      />
      <!-- Bottom Spacer -->
      <div class="h-10"></div>
    </div>

    <!-- Modals -->
    <DealsDealFormModal
      v-model="showCreateModal"
      :deal="selectedDeal"
      @saved="fetchData"
    />

    <QuotesQuoteBuilderModal
      v-model="showQuoteModal"
      :deal="selectedDealForQuote"
      @saved="fetchData"
    />
  </div>
</template>

<script setup>
import { 
  Kanban, List, Plus, Search, MoreVertical, FileText, Frown, Eye, Edit3
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const route = useRoute();
const currencyStore = useCurrencyStore();
const router = useRouter();
const dealsStore = useDealsStore();
const authStore = useAuthStore();
const api = useApi();

const view = ref(route.query.view || 'list');
const search = ref('');
const statusFilter = ref('OPEN');
const ownerFilter = ref('');
const page = ref(1);
const limit = 50; // Higher limit for Kanban

const toast = useToast();
const activeMenuId = ref(null);
const showCreateModal = ref(false);
const selectedDeal = ref(null);
const { isAllBranchesView, guardCreate } = useBranchGuard();

const showQuoteModal = ref(false);
const selectedDealForQuote = ref(null);

const openQuoteModalForDeal = (deal) => {
  selectedDealForQuote.value = deal;
  showQuoteModal.value = true;
};

const handleCreate = () => {
  if (!guardCreate()) return;
  selectedDeal.value = null;
  showCreateModal.value = true;
};

const openEditModal = (deal) => {
  if (!guardCreate()) return;
  selectedDeal.value = deal;
  showCreateModal.value = true;
};

const handleMarkLost = async (deal) => {
  if (confirm(`Are you sure you want to mark deal "${deal.title}" as LOST?`)) {
    try {
      await api.patch(`/deals/${deal.id}/close`, { status: 'LOST' });
      toast.showSuccess(`Deal "${deal.title}" marked as LOST`);
      await fetchData();
    } catch (err) {
      toast.showError('Failed to mark deal as lost');
    }
  }
};

const users = ref([]);
const isAdminOrManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role));

const columns = [
  { label: 'Title', key: 'title' },
  { label: 'Lead', key: 'lead' },
  { label: 'Stage', key: 'stage' },
  { label: 'Value', key: 'value' },
  { label: 'Probability', key: 'probability' },
  { label: 'Owner', key: 'owner' },
  { label: 'Expected Close', key: 'closeDate' },
  { label: 'Status', key: 'status' },
  { label: '', key: 'actions' }
];

const statusOptions = [
  { label: 'Active (Open)', value: 'OPEN' },
  { label: 'Closed Won', value: 'WON' },
  { label: 'Closed Lost', value: 'LOST' },
  { label: 'All Statuses', value: '' }
];

const currentParams = computed(() => ({
  page: page.value,
  limit: limit,
  search: search.value,
  status: statusFilter.value,
  ownerId: ownerFilter.value
}));


// Sync view with URL
watch(view, (v) => {
  router.push({ query: { ...route.query, view: v } });
});

// Fetch Data
const fetchData = async () => {
  await Promise.all([
    dealsStore.fetchStages(),
    dealsStore.fetchDeals(currentParams.value),
    dealsStore.fetchDealSummary()
  ]);
};

watch(currentParams, () => {
  dealsStore.fetchDeals(currentParams.value);
  dealsStore.fetchDealSummary();
}, { deep: true });

onMounted(async () => {
  await fetchData();
  dealsStore.setupSocket();

  if (isAdminOrManager.value) {
    try {
      const response = await api.get('/users');
      users.value = response.data || response;
    } catch (err) {
      console.error('Failed to fetch users:', err);
    }
  }
});

const userOptions = computed(() => {
  const options = [{ label: 'All Owners', value: '' }, { label: 'Unassigned', value: UNASSIGNED }];
  users.value.forEach(u => {
    options.push({ label: u.name, value: u.id });
  });
  return options;
});

const getDealsByStage = (stageId) => {
  return dealsStore.deals.filter(d => d.stageId === stageId);
};

const getStageTotal = (stageId) => {
  return dealsStore.summary[stageId]?.totalValue || 0;
};

const totalValue = computed(() => {
  return Object.values(dealsStore.summary).reduce((acc, curr) => acc + Number(curr.totalValue), 0);
});

const resetFilters = () => {
  search.value = '';
  statusFilter.value = 'OPEN';
  ownerFilter.value = '';
  page.value = 1;
};

const goToDeal = (deal) => {
  navigateTo(`/deals/${deal.id}`);
};

const formatCurrency = (value, code) => {
  return currencyStore.formatCurrency(value, code);
};

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

const getProbColor = (p) => {
  if (p >= 75) return 'bg-green-500';
  if (p >= 50) return 'bg-blue-500';
  if (p >= 25) return 'bg-amber-500';
  return 'bg-slate-300';
};

// Drag & Drop
const onDragStart = (event, deal) => {
  event.dataTransfer.setData('dealId', deal.id);
  event.dataTransfer.effectAllowed = 'move';
};

const onDrop = async (event, newStageId) => {
  const dealId = event.dataTransfer.getData('dealId');
  if (!dealId) return;

  try {
    await dealsStore.moveDealStage(dealId, newStageId);
  } catch (err) {
    console.error('Move error:', err);
  }
};
</script>

<style scoped>
.scrollbar-thin::-webkit-scrollbar { height: 6px; }
.scrollbar-thin::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 10px; }
</style>
