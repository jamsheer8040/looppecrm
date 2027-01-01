<template>
  <div class="space-y-6 pt-4">
    <!-- ENGINEER STRATEGIC DASHBOARD -->
    <template v-if="auth.isEngineer">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 class="text-xl font-bold text-crm-text flex items-center gap-2">
            <Wrench class="w-5 h-5 text-crm-accent" />
            Engineering & Operations Hub
          </h2>
          <p class="text-xs text-crm-text-secondary mt-1">Field execution, tasks checklist, and technical support overview</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <DashboardPeriodSwitcher
            v-model:period="period"
            v-model:offset="periodOffset"
            :label="stats?.period?.label"
            @change="onPeriodChange"
          />
          <UiButton variant="secondary" size="sm" @click="fetchData" :loading="loading">
            <template #leading><RefreshCw class="w-3.5 h-3.5" /></template>
            Refresh Hub
          </UiButton>
        </div>
      </div>

      <DashboardFlagCenter @changed="fetchData" />

      <!-- Engineer Summary Stats -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <UiStatCard 
          label="Total Tasks" 
          :value="stats?.tasks?.total || 0" 
          :icon="CheckSquare" 
          color="indigo"
        />
        <UiStatCard 
          label="Overdue Tasks" 
          :value="stats?.tasks?.overdue || 0" 
          :icon="AlertCircle" 
          color="rose"
        />
        <UiStatCard 
          label="Tasks Due Today" 
          :value="stats?.tasks?.dueToday || 0" 
          :icon="Clock" 
          color="amber"
        />
        <UiStatCard 
          label="Active Executions" 
          :value="stats?.orders?.active || 0" 
          :icon="Activity" 
          color="emerald"
        />
      </div>

      <!-- Engineer Star Performance Signal -->
      <DashboardStarTrackPanel v-if="incentivesStore.mySummary" :summary="incentivesStore.mySummary" />

      <!-- Operations Grid: Tasks & Tickets -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Pending Tasks Checklist Card -->
        <div class="lg:col-span-7">
          <UiCard title="My Operational Tasks" no-padding class="h-full">
            <template #header-action>
              <NuxtLink to="/tasks">
                <UiButton variant="ghost" size="xs">View All Tasks</UiButton>
              </NuxtLink>
            </template>
            <div v-if="loading" class="p-6 space-y-4">
              <div v-for="i in 5" :key="i" class="flex gap-3 animate-pulse">
                <div class="w-5 h-5 rounded bg-crm-border"></div>
                <div class="flex-1 h-4 bg-crm-border rounded"></div>
              </div>
            </div>
            <div v-else class="flex flex-col h-full">
              <div class="flex-1 divide-y divide-crm-border/50 max-h-[380px] overflow-y-auto scrollbar-thin">
                <div v-for="task in stats?.pendingTasks" :key="task.id" class="p-4 flex items-start gap-3 group hover:bg-crm-raised/30 transition-colors">
                  <div class="pt-0.5">
                    <input 
                      type="checkbox" 
                      class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent cursor-pointer"
                      @change="handleTaskComplete(task)"
                    />
                  </div>
                  <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold text-crm-text group-hover:text-crm-accent transition-colors truncate">
                      {{ task.title }}
                    </p>
                    <div class="flex items-center gap-3 mt-1.5">
                      <span 
                        :class="[
                          'text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider',
                          isOverdue(task.dueDate) ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-amber-50 text-amber-600 border border-amber-200'
                        ]"
                      >
                        {{ isOverdue(task.dueDate) ? 'Overdue' : 'Due Today' }}
                      </span>
                      <span class="text-[10px] text-crm-muted flex items-center gap-1 font-medium">
                        <Clock class="w-3 h-3 text-crm-muted" />
                        {{ formatTaskDate(task.dueDate) }}
                      </span>
                    </div>
                  </div>
                </div>
                <div v-if="!stats?.pendingTasks || stats?.pendingTasks?.length === 0" class="p-12 text-center text-crm-muted">
                  <CheckCircle2 class="w-10 h-10 mx-auto mb-3 text-emerald-500/40" />
                  <p class="text-sm font-bold text-crm-text">All tasks completed!</p>
                  <p class="text-xs text-crm-muted mt-1">No urgent or overdue tasks assigned for today.</p>
                </div>
              </div>
            </div>
          </UiCard>
        </div>

        <!-- Field Tickets & Service Requests (Ticket Module Prepared) -->
        <div class="lg:col-span-5">
          <DashboardTicketStatusChart v-if="auth.hasPermission('tickets', 'view')" />
        </div>
      </div>

      <!-- Active Orders Execution Board -->
      <UiCard title="Active Order Fulfillment & Stages" no-padding>
        <template #header-action>
          <NuxtLink to="/orders">
            <UiButton variant="ghost" size="sm">View Execution List</UiButton>
          </NuxtLink>
        </template>
        <UiTable 
          :columns="engineerOrderColumns" 
          :items="stats?.recentOrders" 
          :loading="loading"
          hoverable
        >
          <template #row="{ item }">
            <tr class="border-b border-crm-border last:border-0 hover:bg-crm-raised/20 transition-colors">
              <td class="py-4 px-5 text-crm-muted text-xs">{{ formatDate(item.createdAt) }}</td>
              <td class="py-4 px-5 font-bold text-crm-text">#{{ item.orderNumber }}</td>
              <td class="py-4 px-5">
                <div class="flex items-center gap-2">
                  <UiAvatar :name="item.customer?.name" size="xs" />
                  <span class="font-medium truncate max-w-[150px]">{{ item.customer?.name }}</span>
                </div>
              </td>
              <td class="py-4 px-5">
                <UiBadge :status="getOrderStatusVariant(item.status)">{{ item.status }}</UiBadge>
              </td>
              <td class="py-4 px-5 text-right">
                <NuxtLink :to="`/orders/${item.id}`">
                  <UiButton variant="ghost" size="xs">
                    View Execution
                    <template #trailing><ArrowRight class="w-4 h-4 ml-1" /></template>
                  </UiButton>
                </NuxtLink>
              </td>
            </tr>
          </template>
        </UiTable>
      </UiCard>
    </template>

    <!-- STANDARD SALES OVERVIEW DASHBOARD -->
    <template v-else>
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2.5 flex-wrap">
            <h2 class="text-xl font-bold text-crm-text">Sales Overview</h2>
            <span v-if="stats?.period?.label" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-crm-accent border border-indigo-200/70">
              {{ stats.period.label }}
            </span>
          </div>
          <p class="text-xs text-crm-text-secondary mt-1">Real-time performance metrics and pipeline status</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <DashboardPeriodSwitcher
            v-model:period="period"
            v-model:offset="periodOffset"
            :label="stats?.period?.label"
            @change="onPeriodChange"
          />
          <UiButton variant="secondary" size="sm" @click="fetchData(); flagCenter?.load()" :loading="loading">
            <template #leading><RefreshCw class="w-3.5 h-3.5" /></template>
            Refresh
          </UiButton>
        </div>
      </div>

      <!-- What needs this person, most important first -->
      <DashboardFlagCenter ref="flagCenter" @changed="fetchData" />

      <!-- Stats Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <UiStatCard 
          label="Total Leads" 
          :value="stats?.leads?.total || 0" 
          :icon="Users" 
          color="blue"
        />
        <UiStatCard 
          label="Total Deals" 
          :value="stats?.deals?.total || 0" 
          :icon="TrendingUp" 
          color="indigo"
        />
        <UiStatCard 
          label="Active Orders" 
          :value="stats?.orders?.active || 0" 
          :icon="Package" 
          color="emerald"
        />
        <UiStatCard 
          label="Total Revenue" 
          :value="formatCurrency(stats?.orders?.totalRevenue || 0)" 
          :icon="Banknote" 
          color="amber"
        />
      </div>

      <!-- Second Row: Charts (3 Diagram Cards) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Pipeline by Stage: list, pie or bar view (choice saved per device) -->
        <div class="lg:col-span-4">
          <DashboardPipelineStageChart :pipeline="stats?.pipeline" :format-currency="formatCurrency" :loading="loading" />
        </div>

        <!-- Lead Status Breakdown: list, pie or bar view (choice saved per device) -->
        <div class="lg:col-span-4">
          <DashboardLeadStatusChart :leads="stats?.leads" :loading="loading" />
        </div>

        <!-- Sales Performance (3rd Diagram Card) -->
        <div class="lg:col-span-4">
          <UiCard title="Sales Performance" class="h-full">
            <div v-if="loading" class="space-y-6 py-4">
              <UiSkeleton class="h-16 w-full rounded-xl" />
              <UiSkeleton class="h-16 w-full rounded-xl" />
              <UiSkeleton class="h-12 w-full rounded-xl" />
            </div>
            <div v-else class="space-y-5 p-1 flex flex-col justify-between h-full">
              <!-- Total Sales & Margin Summary Grid -->
              <div :class="['grid gap-3', salesPerf.marginVisible ? 'grid-cols-2' : 'grid-cols-1']">
                <!-- Total Sales Revenue -->
                <div class="p-3.5 rounded-xl bg-crm-bg border border-crm-border/60 hover:border-emerald-500/30 transition-all">
                  <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider mb-1">Total Sales Revenue</p>
                  <p class="text-base sm:text-lg font-black text-emerald-500 tracking-tight truncate">
                    {{ formatCurrency(salesPerf.totalRevenue) }}
                  </p>
                </div>

                <!-- Margin Earned & % -->
                <div v-if="salesPerf.marginVisible" class="p-3.5 rounded-xl bg-crm-bg border border-crm-border/60 hover:border-indigo-500/30 transition-all" data-margin>
                  <div class="flex items-center justify-between mb-1">
                    <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Margin Earned</p>
                    <span v-if="salesPerf.marginPercent !== null" class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                      {{ salesPerf.marginPercent }}%
                    </span>
                  </div>
                  <p class="text-base sm:text-lg font-black text-crm-text tracking-tight truncate">
                    {{ salesPerf.marginEarned === null ? (salesPerf.marginOrders ? 'Not known' : '—') : formatCurrency(salesPerf.marginEarned) }}
                  </p>
                  <p v-if="salesPerf.costedOrders < salesPerf.marginOrders" class="mt-1 text-[10px] text-crm-muted">
                    {{ salesPerf.costedOrders ? `From ${salesPerf.costedOrders} of ${salesPerf.marginOrders} orders; the rest have costs missing` : 'Costs are missing on the quotes' }}
                  </p>
                </div>
              </div>

              <!-- Target vs Achieved Progress Box -->
              <div class="p-4 rounded-xl bg-crm-bg/80 border border-crm-border/60 space-y-3">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-2">
                    <div class="w-2 h-2 rounded-full bg-amber-500"></div>
                    <span class="text-xs font-bold text-crm-text uppercase tracking-wider">Target vs. Achieved</span>
                  </div>
                  <span class="text-xs font-black text-amber-500">
                    {{ salesPerf.targetAchievedPercent }}% Achieved
                  </span>
                </div>

                <!-- Dual Progress Gauge Bar -->
                <div class="relative h-3 bg-crm-raised rounded-full overflow-hidden border border-crm-border/40">
                  <div 
                    class="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-500 via-emerald-500 to-indigo-500 rounded-full transition-all duration-1000 ease-out"
                    :style="{ width: `${Math.min(salesPerf.targetAchievedPercent, 100)}%` }"
                  >
                    <div class="absolute inset-0 bg-white/20 animate-pulse"></div>
                  </div>
                </div>

                <!-- Target / Achieved Detailed Breakdown -->
                <div class="flex items-center justify-between text-xs pt-1 border-t border-crm-border/40">
                  <div>
                    <span class="text-[10px] text-crm-muted uppercase font-semibold">Achieved: </span>
                    <span class="font-bold text-crm-text">{{ formatCurrency(salesPerf.achieved) }}</span>
                  </div>
                  <div class="text-right">
                    <span class="text-[10px] text-crm-muted uppercase font-semibold">{{ targetGoalLabel }}: </span>
                    <span class="font-bold text-crm-text-secondary">{{ formatCurrency(salesPerf.target) }}</span>
                  </div>
                </div>
              </div>

              <!-- Star Earning Signal & Hint -->
              <DashboardStarTrackPanel v-if="incentivesStore.mySummary" :summary="incentivesStore.mySummary" />

              <!-- Performance Indicator Footnote -->
              <div class="flex items-center justify-between px-2 pt-1 text-[11px] text-crm-muted">
                <span class="flex items-center gap-1.5 font-medium">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block animate-ping"></span>
                  Live Financial Performance
                </span>
                <span v-if="salesPerf.marginVisible && salesPerf.marginPercent !== null" class="font-semibold text-crm-text">Overall Margin: {{ salesPerf.marginPercent }}%</span>
              </div>
            </div>
          </UiCard>
        </div>
      </div>

      <!-- Service tickets -->
      <div v-if="auth.hasPermission('tickets', 'view')" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-4"><DashboardTicketStatusChart /></div>
        <div v-if="auth.hasPermission('contracts', 'view')" class="lg:col-span-4"><DashboardContractCard /></div>
      </div>

      <!-- Third Row: Activity & Tasks -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Activity Feed -->
        <UiCard title="Recent Activity" no-padding>
          <template #header-action>
            <UiButton variant="ghost" size="sm">View All</UiButton>
          </template>
          <div v-if="loading" class="p-6 space-y-4">
            <div v-for="i in 6" :key="i" class="flex gap-4 animate-pulse">
              <div class="w-8 h-8 rounded-lg bg-crm-border"></div>
              <div class="flex-1 space-y-2">
                <div class="h-2 bg-crm-border rounded w-1/2"></div>
                <div class="h-2 bg-crm-border rounded w-full"></div>
              </div>
            </div>
          </div>
          <div v-else class="divide-y divide-crm-border/50">
            <div v-for="act in stats?.recentActivity" :key="act.id" class="p-4 flex gap-4 hover:bg-crm-raised/30 transition-colors">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-slate-50 text-slate-500">
                <component :is="getActivityIcon(act.type)" class="w-5 h-5" />
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between mb-1">
                  <p class="text-xs font-bold text-crm-text truncate">{{ act.title }}</p>
                  <span class="text-[10px] text-crm-muted shrink-0">{{ formatTime(act.createdAt) }}</span>
                </div>
                <p class="text-xs text-crm-text-secondary leading-relaxed">
                  <span class="font-semibold text-crm-accent" v-if="act.lead">
                    {{ act.lead.firstName }} {{ act.lead.lastName }}:
                  </span>
                  {{ act.description || 'No description provided' }}
                </p>
              </div>
            </div>
            <div v-if="stats?.recentActivity?.length === 0" class="p-12 text-center">
              <p class="text-sm text-crm-muted">No recent activity</p>
            </div>
          </div>
        </UiCard>

        <!-- Tasks Checklist -->
        <UiCard title="Tasks Due Today / Overdue" no-padding>
          <div v-if="loading" class="p-6 space-y-4">
            <div v-for="i in 5" :key="i" class="flex gap-3 animate-pulse">
              <div class="w-5 h-5 rounded bg-crm-border"></div>
              <div class="flex-1 h-4 bg-crm-border rounded"></div>
            </div>
          </div>
          <div v-else class="flex flex-col h-full">
            <div class="flex-1 divide-y divide-crm-border/50 max-h-[400px] overflow-y-auto scrollbar-thin">
              <div v-for="task in stats?.pendingTasks" :key="task.id" class="p-4 flex items-start gap-3 group hover:bg-crm-raised/30 transition-colors">
                <div class="pt-0.5">
                  <input 
                    type="checkbox" 
                    class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent cursor-pointer"
                    @change="handleTaskComplete(task)"
                  />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-sm font-medium text-crm-text group-hover:text-crm-accent transition-colors truncate">
                    {{ task.title }}
                  </p>
                  <div class="flex items-center gap-3 mt-1">
                    <span 
                      :class="[
                        'text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider',
                        isOverdue(task.dueDate) ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
                      ]"
                    >
                      {{ isOverdue(task.dueDate) ? 'Overdue' : 'Due Today' }}
                    </span>
                    <span class="text-[10px] text-crm-muted flex items-center gap-1">
                      <Clock class="w-3 h-3" />
                      {{ formatTaskDate(task.dueDate) }}
                    </span>
                  </div>
                </div>
              </div>
              <div v-if="stats?.pendingTasks?.length === 0" class="p-12 text-center text-crm-muted">
                <CheckCircle2 class="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p class="text-sm">No pending tasks for today!</p>
              </div>
            </div>
          </div>
        </UiCard>
      </div>

      <!-- Bottom Row: Recent Orders -->
      <UiCard title="Recent Orders" no-padding>
        <template #header-action>
          <NuxtLink to="/orders">
            <UiButton variant="ghost" size="sm">View All Orders</UiButton>
          </NuxtLink>
        </template>
        <UiTable 
          :columns="orderColumns" 
          :items="stats?.recentOrders" 
          :loading="loading"
          hoverable
        >
          <template #row="{ item }">
            <tr class="border-b border-crm-border last:border-0 hover:bg-crm-raised/20 transition-colors">
              <td class="py-4 px-5 text-crm-muted text-xs">{{ formatDate(item.createdAt) }}</td>
              <td class="py-4 px-5 font-bold text-crm-text">#{{ item.orderNumber }}</td>
              <td class="py-4 px-5">
                <div class="flex items-center gap-2">
                  <UiAvatar :name="item.customer?.name" size="xs" />
                  <span class="font-medium truncate max-w-[150px]">{{ item.customer?.name }}</span>
                </div>
              </td>
              <td class="py-4 px-5">
                <UiBadge :status="getOrderStatusVariant(item.status)">{{ item.status }}</UiBadge>
              </td>
              <td class="py-4 px-5 font-bold text-crm-text"><UiVatAmount :amount="item.totalAmount" :branch-id="item.branchId" /></td>
              <td class="py-4 px-5 text-right">
                <NuxtLink :to="`/orders/${item.id}`">
                  <UiButton variant="ghost" size="xs">
                    <ArrowRight class="w-4 h-4" />
                  </UiButton>
                </NuxtLink>
              </td>
            </tr>
          </template>
        </UiTable>
      </UiCard>
    </template>
  </div>
</template>

<script setup>
import { computeDashboardPeriod } from '~/utils/dashboardPeriod';
import { 
  Plus, RefreshCw, Users, TrendingUp, Package, 
  Banknote, Clock, CheckCircle2, Phone, Mail, 
  MessageSquare, Calendar, ChevronRight, ArrowRight,
  Wrench, CheckSquare, AlertCircle, Ticket, Activity,
  TrendingUp as PipelineIcon
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const auth = useAuthStore();
const dashboardStore = useDashboardStore();
const incentivesStore = useIncentivesStore();
const tasksStore = useTasksStore();
const ui = useUiStore();
const currencyStore = useCurrencyStore();

const loading = computed(() => dashboardStore.loading);
const stats = computed(() => dashboardStore.summary);

const PERIOD_STORAGE_KEY = 'loope_dashboard_period';
const VALID_PERIODS = ['MONTHLY', 'QUARTERLY', 'YEARLY', 'ALL'];
const period = ref('MONTHLY');
const periodOffset = ref(0);

const targetGoalLabel = computed(() => (
  period.value === 'YEARLY' ? 'Yearly Goal'
    : period.value === 'QUARTERLY' ? 'Quarterly Goal'
      : period.value === 'MONTHLY' ? 'Monthly Goal'
        : 'Target Goal'
));

const orderColumns = [
  { label: 'Date', key: 'createdAt' },
  { label: 'Order #', key: 'orderNumber' },
  { label: 'Customer', key: 'customer' },
  { label: 'Status', key: 'status' },
  { label: 'Amount', key: 'totalAmount' },
  { label: '', key: 'actions', align: 'right' }
];

const engineerOrderColumns = [
  { label: 'Date', key: 'createdAt' },
  { label: 'Order #', key: 'orderNumber' },
  { label: 'Customer', key: 'customer' },
  { label: 'Status', key: 'status' },
  { label: '', key: 'actions', align: 'right' }
];

const handleCreateTicketNotice = () => {
  ui.addToast({ type: 'info', message: 'Field Support & Ticketing Module is prepared for full service dispatch integration.' });
};

const fetchData = async () => {
  const { anchor, quarter } = computeDashboardPeriod(period.value, periodOffset.value);
  await Promise.all([
    dashboardStore.fetchSummary({ period: period.value, ...(anchor ? { anchor } : {}) }),
    incentivesStore.fetchMySummary(quarter)
  ]);
  if (dashboardStore.error) {
    ui.addToast({ type: 'danger', message: 'Failed to load dashboard data' });
  }
};

const onPeriodChange = ({ period: nextPeriod, offset: nextOffset }) => {
  period.value = nextPeriod;
  periodOffset.value = nextOffset;
  if (import.meta.client) localStorage.setItem(PERIOD_STORAGE_KEY, nextPeriod);
  fetchData();
};

onMounted(() => {
  // External engineers have no dashboard; their home is My Jobs.
  if (auth.user?.role === 'EXTERNAL_ENGINEER') return navigateTo('/engineer');
  const saved = import.meta.client ? localStorage.getItem(PERIOD_STORAGE_KEY) : null;
  if (saved && VALID_PERIODS.includes(saved)) period.value = saved;
  fetchData();
});

const flagCenter = ref(null);
const salesPerf = computed(() => {
  if (stats.value?.salesPerformance) {
    return stats.value.salesPerformance;
  }
  const revenue = stats.value?.orders?.totalRevenue || 0;
  const target = 100000;
  const targetAchievedPercent = target > 0 ? Math.min(Math.round((revenue / target) * 100), 100) : 0;
  return {
    totalRevenue: revenue,
    marginVisible: false,
    target,
    achieved: revenue,
    targetAchievedPercent
  };
});

const orderDonutSegments = computed(() => {
  if (!stats.value?.orders) return [];
  const orders = stats.value.orders;
  const segments = [
    { label: 'Active Execution', value: orders.active || 0, color: '#3b82f6' },
    { label: 'Completed', value: orders.completed || 0, color: '#10b981' }
  ];
  
  let totalOffset = 0;
  return segments.map(s => {
    const percent = orders.total > 0 ? (s.value / orders.total) * 100 : 0;
    const segment = { ...s, percent, offset: totalOffset };
    totalOffset += percent;
    return segment;
  });
});

const handleTaskComplete = async (task) => {
  try {
    await tasksStore.completeTask(task.id);
    data.value.pendingTasks = data.value.pendingTasks.filter(t => t.id !== task.id);
  } catch (err) {
    console.error('Task error:', err);
  }
};

const getActivityIcon = (type) => {
  switch (type?.toUpperCase()) {
    case 'CALL': return Phone;
    case 'EMAIL': return Mail;
    case 'MEETING': return Calendar;
    default: return MessageSquare;
  }
};

const getOrderStatusVariant = (status) => {
  switch (status?.toUpperCase()) {
    case 'COMPLETED': return 'success';
    case 'CANCELLED': return 'danger';
    case 'PROCESSING':
    case 'QUALITY_CHECK': return 'info';
    case 'NEW': return 'warning';
    default: return 'neutral';
  }
};

const isOverdue = (date) => new Date(date) < new Date();

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value);
};

const formatTime = (date) => {
  const diff = new Date() - new Date(date);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 3600000);
  if (hours < 24) return `${hours}h ago`;
  return formatDate(date);
};

const formatDate = (date) => {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric'
  }).format(new Date(date));
};

const formatTaskDate = (date) => {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: 'numeric'
  }).format(new Date(date));
};
</script>

<style scoped>
.scrollbar-thin::-webkit-scrollbar { width: 4px; }
.scrollbar-thin::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.05); border-radius: 10px; }
</style>
