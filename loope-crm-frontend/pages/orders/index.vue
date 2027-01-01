<template>
  <div class="py-6 min-h-screen pb-20 max-w-full">
    <!-- Header Area -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
      <div>
        <h1 class="text-3xl font-bold text-crm-text tracking-tight">Order Execution</h1>
        <p class="text-crm-text-secondary mt-1">Track fulfillment status and stage-by-stage progress.</p>
      </div>

      <div class="flex items-center gap-3">
        <div class="relative">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted" />
          <input 
            v-model="search"
            type="text" 
            placeholder="Search Order # or Customer..." 
            class="w-full bg-white border border-crm-border rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all min-w-[280px]"
            @input="handleSearch"
          />
        </div>
      </div>
    </div>



    <!-- Summary Stats -->
    <div :class="['grid grid-cols-1 md:grid-cols-2 gap-6 mb-8', authStore.canViewFinancials ? 'lg:grid-cols-4' : 'lg:grid-cols-3']">
      <UiStatCard 
        label="Total Orders" 
        :value="ordersStore.summary?.totalOrders || 0" 
        :icon="Package" 
        color="indigo"
      />
      <UiStatCard 
        label="Active Execution" 
        :value="ordersStore.summary?.activeOrders || 0" 
        :icon="Activity" 
        color="blue"
      />
      <UiStatCard 
        label="Completed" 
        :value="ordersStore.summary?.completedOrders || 0" 
        :icon="CheckCircle" 
        color="green"
      />
      <UiStatCard 
        v-if="authStore.canViewFinancials"
        label="Revenue (before VAT)" 
        :value="formatCurrency(ordersStore.summary?.totalRevenue || 0)" 
        :icon="Banknote" 
        color="amber"
      />
    </div>

    <!-- Status Tabs -->
    <div class="flex items-center gap-1 mb-6 p-1 bg-crm-raised inline-flex rounded-xl border border-crm-border">
      <button 
        v-for="tab in tabs" 
        :key="tab.value"
        @click="activeTab = tab.value"
        class="px-4 py-2 text-xs font-bold rounded-lg transition-all"
        :class="activeTab === tab.value ? 'bg-white text-crm-accent shadow-sm border border-crm-border' : 'text-crm-muted hover:text-crm-text'"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- Orders Table -->
    <UiTable
      :columns="columns"
      :items="ordersStore.orders"
      :loading="ordersStore.loading"
      :total="ordersStore.totalOrders"
      :page="page"
      :limit="limit"
      @update:page="handlePageChange"
      clickable
    >
      <template #row="{ item }">
        <!-- Main Data Row -->
        <tr 
          @click="navigateToOrder(item)" 
          class="cursor-pointer hover:bg-crm-raised/30 transition-all border-b border-crm-border/30 group/row"
        >
          <td class="py-4 px-5 text-xs text-crm-muted">
            {{ formatDate(item.createdAt) }}
          </td>
          <td class="py-4 px-5">
            <span class="font-bold text-crm-text">{{ item.orderNumber }}</span>
          </td>

          <td class="py-4 px-5">
            <div class="flex items-center gap-3">
              <UiAvatar :name="item.customer?.name" size="xs" />
              <span class="text-sm font-medium">{{ item.customer?.name }}</span>
            </div>
          </td>
          <td class="py-4 px-5">
            <span class="text-xs text-crm-muted font-medium truncate max-w-[220px] block" :title="item.deal?.title || ''">{{ item.deal?.title || '-' }}</span>
          </td>
          <td class="py-4 px-5">
            <span class="text-xs whitespace-nowrap" :class="item.assignedTo ? '' : 'text-crm-muted'">{{ item.assignedTo?.name || 'Unassigned' }}</span>
          </td>
          <td class="py-4 px-5">
            <OrdersOrderStatusBadge :status="item.status" />
          </td>
          <td v-if="authStore.canViewFinancials" class="py-4 px-5 text-right font-bold text-sm">
            <UiVatAmount :amount="item.totalAmount" :branch-id="item.branchId" align="right" />
          </td>
        </tr>

        <!-- Execution Board Row (Minimal) -->
        <tr 
          @click="navigateToOrder(item)"
          class="cursor-pointer hover:bg-crm-raised/30 transition-all border-b border-crm-border last:border-0"
        >
          <td :colspan="columns.length" class="py-2.5 px-5 bg-slate-50/40">
            <div class="flex items-center gap-6">
              <div class="flex items-center gap-2 min-w-[140px]">
                <Activity class="w-3 h-3 text-crm-muted" />
                <div class="flex flex-col">
                  <span class="text-[9px] font-black uppercase tracking-widest text-crm-muted">Execution Flow</span>
                  <span class="text-[10px] font-bold text-crm-text truncate max-w-[120px]">{{ getCurrentStageName(item.executionStages) }}</span>
                </div>
              </div>
              
              <div class="flex items-center gap-1 flex-1">
                <div 
                  v-for="stage in item.executionStages" 
                  :key="stage.id"
                  class="flex-1 h-1.5 rounded-full relative group/stage"
                  :class="[
                    stage.status === 'COMPLETED' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.2)]' : 
                    stage.status === 'IN_PROGRESS' ? 'bg-red-500 animate-pulse' : 
                    stage.status === 'SKIPPED' ? 'bg-slate-300' : 'bg-slate-200'
                  ]"
                >
                  <!-- Tiny Tooltip -->
                  <div class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-[#111827] text-white text-[9px] font-bold rounded opacity-0 group-hover/stage:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-30 shadow-xl">
                    {{ stage.name }}: {{ stage.status }}
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2 min-w-[60px] justify-end">
                <span class="text-[10px] font-black text-indigo-600 tabular-nums">
                  {{ getCompletionPercentage(item.executionStages) }}%
                </span>
              </div>
            </div>
          </td>
        </tr>
      </template>
    </UiTable>
  </div>
</template>

<script setup>
import { 
  Package, Activity, CheckCircle, Banknote, 
  Search, ChevronRight 
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const ordersStore = useOrdersStore();
const executionStore = useExecutionTemplateStore();
const authStore = useAuthStore();
const currencyStore = useCurrencyStore();
const router = useRouter();

const page = ref(1);
const limit = ref(20);
const search = ref('');
const activeTab = ref('ALL');
const searchTimeout = ref(null);

const tabs = computed(() => {
  const dynamicTabs = [
    { label: 'All Orders', value: 'ALL' }
  ];

  if (executionStore.sortedTemplates && executionStore.sortedTemplates.length > 0) {
    executionStore.sortedTemplates.forEach(t => {
      dynamicTabs.push({ label: t.name, value: t.name });
    });
  }

  return dynamicTabs;
});

const columns = computed(() => {
  const cols = [
    { key: 'createdAt', label: 'Created' },
    { key: 'orderNumber', label: 'Order #' },
    { key: 'customer', label: 'Customer' },
    { key: 'deal', label: 'Deal' },
    { key: 'assignedTo', label: 'Assigned To' },
    { key: 'status', label: 'Status' }
  ];
  if (authStore.canViewFinancials) {
    cols.push({ key: 'totalAmount', label: 'Amount', align: 'right' });
  }
  return cols;
});

onMounted(() => {
  executionStore.fetchTemplates();
  loadOrders();
  ordersStore.fetchSummary();
});

watch(activeTab, () => {
  page.value = 1;
  loadOrders();
});

const loadOrders = async () => {
  await ordersStore.fetchOrders({
    page: page.value,
    limit: limit.value,
    search: search.value,
    status: activeTab.value === 'ALL' ? undefined : activeTab.value
  });
};


const handleSearch = () => {
  if (searchTimeout.value) clearTimeout(searchTimeout.value);
  searchTimeout.value = setTimeout(() => {
    page.value = 1;
    loadOrders();
  }, 300);
};

const handlePageChange = (newPage) => {
  page.value = newPage;
  loadOrders();
};

const navigateToOrder = (order) => {
  router.push(`/orders/${order.id}`);
};

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value);
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
};

const getCompletionPercentage = (stages) => {
  if (!stages || !stages.length) return 0;
  const completed = stages.filter(s => ['COMPLETED', 'SKIPPED'].includes(s.status)).length;
  return Math.round((completed / stages.length) * 100);
};

const getCurrentStageName = (stages) => {
  if (!stages || !stages.length) return 'Not Started';
  // 1. Find the one in progress
  const inProgress = stages.find(s => s.status === 'IN_PROGRESS');
  if (inProgress) return inProgress.name;
  
  // 2. Or the first pending one (next up)
  const pending = stages.find(s => s.status === 'PENDING');
  if (pending) return pending.name;

  // 3. Or all completed
  if (stages.every(s => ['COMPLETED', 'SKIPPED'].includes(s.status))) return 'Delivered';

  return 'Pending';
};
</script>
