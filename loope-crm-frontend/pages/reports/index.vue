<template>
  <div class="space-y-8 pt-4 pb-20">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-crm-text tracking-tight">Reports & Analytics</h2>
        <p class="text-sm text-crm-text-secondary mt-1">Deep dive into sales, leads, and team performance metrics.</p>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-crm-border shadow-sm">
          <CalendarIcon class="w-3.5 h-3.5 text-crm-muted" />
          <input type="date" v-model="filters.startDate" class="text-xs font-bold bg-transparent border-0 focus:ring-0 p-0" />
          <span class="text-crm-muted text-xs mx-1">to</span>
          <input type="date" v-model="filters.endDate" class="text-xs font-bold bg-transparent border-0 focus:ring-0 p-0" />
        </div>
        <UiButton variant="secondary" size="sm" @click="fetchAll" :loading="reportsStore.loading">
          <template #leading><RefreshCw class="w-4 h-4" /></template>
          Apply Filters
        </UiButton>
        <UiButton size="sm" @click="handleExport">
          <template #leading><Download class="w-4 h-4" /></template>
          Export CSV
        </UiButton>
      </div>
    </div>

    <!-- Tab Navigation -->
    <div class="flex items-center gap-1 bg-white p-1 rounded-xl border border-crm-border w-fit">
      <button 
        v-for="tab in tabs" 
        :key="tab.id"
        @click="activeTab = tab.id"
        :class="[
          'px-6 py-2 text-xs font-bold uppercase tracking-widest rounded-lg transition-all',
          activeTab === tab.id ? 'bg-crm-accent text-white shadow-lg' : 'text-crm-muted hover:bg-crm-raised'
        ]"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- SALES REPORT TAB -->
    <div v-if="activeTab === 'sales'" class="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <!-- KPI Row -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <UiCard class="border-l-4 border-l-emerald-500">
          <div class="flex items-center justify-between">
            <div class="space-y-1">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Total Revenue</p>
              <h4 class="text-2xl font-black text-crm-text">{{ formatCurrency(reportsStore.salesData?.totalRevenue) }}</h4>
            </div>
            <div class="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
              <Banknote class="w-6 h-6" />
            </div>
          </div>
        </UiCard>
        <UiCard class="border-l-4 border-l-indigo-500">
          <div class="flex items-center justify-between">
            <div class="space-y-1">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Completed Orders</p>
              <h4 class="text-2xl font-black text-crm-text">{{ reportsStore.salesData?.orderCount }}</h4>
            </div>
            <div class="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
              <Package class="w-6 h-6" />
            </div>
          </div>
        </UiCard>
        <UiCard class="border-l-4 border-l-amber-500">
          <div class="flex items-center justify-between">
            <div class="space-y-1">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Avg. Order Value</p>
              <h4 class="text-2xl font-black text-crm-text">{{ formatCurrency(reportsStore.salesData?.totalRevenue / (reportsStore.salesData?.orderCount || 1)) }}</h4>
            </div>
            <div class="p-3 bg-amber-50 text-amber-600 rounded-2xl">
              <TrendingUp class="w-6 h-6" />
            </div>
          </div>
        </UiCard>
      </div>

      <!-- Chart & Details -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div class="lg:col-span-2">
          <UiCard title="Revenue Trend (Last 6 Months)">
            <div class="h-64 flex justify-between gap-4 pt-10">
              <div v-for="month in reportsStore.salesData?.monthlyRevenue" :key="month.month" class="flex-1 flex flex-col items-center group">
                <div class="w-full bg-slate-50 rounded-t-lg relative flex flex-col justify-end flex-1 overflow-hidden">
                  <div 
                    class="w-full bg-indigo-600 rounded-t-lg transition-all duration-1000 ease-out group-hover:bg-indigo-400 relative"
                    :style="{ height: `${(Number(month.amount) / Number(maxMonthlyRevenue)) * 100}%`, minHeight: Number(month.amount) > 0 ? '4px' : '0' }"
                  >
                    <div class="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-crm-text text-white text-[10px] py-1 px-2 rounded font-bold whitespace-nowrap shadow-xl">
                      {{ formatCurrency(month.amount) }}
                    </div>
                  </div>
                </div>
                <span class="mt-4 text-[10px] font-bold text-crm-muted uppercase tracking-widest">{{ month.month }}</span>
              </div>
            </div>
          </UiCard>
        </div>
        <div class="lg:col-span-1">
           <UiCard title="Sales by Channel" class="h-full">
             <div class="space-y-6 pt-4">
                <div v-for="channel in reportsStore.salesData?.salesByChannel || []" :key="channel.channel" class="space-y-2">
                   <div class="flex items-center justify-between">
                      <span class="text-xs font-bold text-crm-text">{{ channel.channel }}</span>
                      <span class="text-[10px] font-bold text-crm-muted">{{ channel.percentage.toFixed(0) }}%</span>
                   </div>
                   <div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div class="h-full bg-crm-accent rounded-full transition-all duration-1000" :style="{ width: `${channel.percentage}%` }"></div>
                   </div>
                </div>
                <div v-if="!reportsStore.salesData?.salesByChannel?.length" class="text-xs text-crm-muted italic text-center py-4">
                  No sales data available.
                </div>
             </div>
           </UiCard>
        </div>
      </div>

      <!-- Detailed Sales Table -->
      <UiCard title="Detailed Sales Log" no-padding>
        <UiTable 
          :columns="[
            { label: 'Date', key: 'createdAt' },
            { label: 'Order #', key: 'orderNumber' },
            { label: 'Customer', key: 'customer' },
            { label: 'Revenue', key: 'totalAmount' }
          ]"
          :items="reportsStore.salesData?.recentSales || []"
        >
          <template #row="{ item }">
            <tr class="border-b border-crm-border last:border-0 hover:bg-crm-raised/30 transition-colors">
               <td class="py-4 px-6 text-xs text-crm-muted">{{ formatDate(item.createdAt) }}</td>
               <td class="py-4 px-6 font-bold text-sm text-crm-text">#{{ item.orderNumber }}</td>
               <td class="py-4 px-6 text-sm font-medium">{{ item.customer?.name }}</td>
               <td class="py-4 px-6 font-black text-crm-accent">{{ formatCurrency(item.totalAmount, currencyStore.codeFor(item.branchId)) }}</td>
            </tr>
          </template>
        </UiTable>
      </UiCard>
    </div>

    <!-- LEADS REPORT TAB -->
    <div v-if="activeTab === 'leads'" class="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
       <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
          <UiStatCard label="Total Leads" :value="reportsStore.leadData?.totalLeads" :icon="Users" color="blue" />
          <UiStatCard label="Qualified" :value="reportsStore.leadData?.qualifiedLeads" :icon="CheckCircle2" color="emerald" />
          <UiStatCard label="Converted" :value="reportsStore.leadData?.convertedToDeals" :icon="Zap" color="indigo" />
          <UiStatCard label="Conv. Rate" :value="reportsStore.leadData?.conversionRate.toFixed(1) + '%'" :icon="TrendingUp" color="amber" />
       </div>

       <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <UiCard title="Leads by Source">
             <div class="space-y-6 py-4">
                <div v-for="source in reportsStore.leadData?.sourceBreakdown" :key="source.source" class="flex items-center gap-6">
                   <div class="w-24 text-xs font-bold text-crm-muted uppercase tracking-widest">{{ source.source }}</div>
                   <div class="flex-1 h-3 bg-slate-50 rounded-full overflow-hidden border border-crm-border/30">
                      <div 
                        class="h-full bg-indigo-500 rounded-full transition-all duration-1000"
                        :style="{ width: `${(source.count / reportsStore.leadData.totalLeads) * 100}%` }"
                      ></div>
                   </div>
                   <div class="w-12 text-right text-sm font-bold text-crm-text">{{ source.count }}</div>
                </div>
             </div>
          </UiCard>

          <UiCard title="Conversion Funnel">
             <div class="flex flex-col gap-2 pt-4">
                <div class="bg-indigo-600 text-white p-4 rounded-xl text-center shadow-lg relative overflow-hidden">
                   <p class="text-[10px] font-bold uppercase tracking-widest opacity-80">Total Leads</p>
                   <h5 class="text-xl font-black">{{ reportsStore.leadData?.totalLeads }}</h5>
                   <div class="absolute inset-0 bg-white/5 pointer-events-none"></div>
                </div>
                <div class="flex justify-center">
                   <ChevronDown class="text-crm-muted w-6 h-6 opacity-30" />
                </div>
                <div class="bg-indigo-500 text-white p-4 rounded-xl text-center shadow-lg mx-8 relative overflow-hidden">
                   <p class="text-[10px] font-bold uppercase tracking-widest opacity-80">Qualified</p>
                   <h5 class="text-xl font-black">{{ reportsStore.leadData?.qualifiedLeads }}</h5>
                   <div class="absolute inset-0 bg-white/5 pointer-events-none"></div>
                </div>
                <div class="flex justify-center">
                   <ChevronDown class="text-crm-muted w-6 h-6 opacity-30" />
                </div>
                <div class="bg-indigo-400 text-white p-4 rounded-xl text-center shadow-lg mx-16 relative overflow-hidden">
                   <p class="text-[10px] font-bold uppercase tracking-widest opacity-80">Converted to Deal</p>
                   <h5 class="text-xl font-black">{{ reportsStore.leadData?.convertedToDeals }}</h5>
                   <div class="absolute inset-0 bg-white/5 pointer-events-none"></div>
                </div>
             </div>
          </UiCard>
       </div>
    </div>

    <!-- TASKS REPORT TAB -->
    <div v-if="activeTab === 'tasks'" class="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
       <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <UiCard class="bg-indigo-900 text-white border-0 shadow-indigo-200">
             <p class="text-[10px] font-bold uppercase tracking-widest opacity-70">Total Tasks Created</p>
             <h4 class="text-3xl font-black mt-1">{{ reportsStore.taskData?.totalTasks }}</h4>
          </UiCard>
          <UiCard class="bg-emerald-600 text-white border-0 shadow-emerald-200">
             <p class="text-[10px] font-bold uppercase tracking-widest opacity-70">Tasks Completed</p>
             <h4 class="text-3xl font-black mt-1">{{ reportsStore.taskData?.completedTasks }}</h4>
          </UiCard>
          <UiCard class="bg-white border-crm-border">
             <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Efficiency Rate</p>
             <h4 class="text-3xl font-black text-crm-text mt-1">{{ reportsStore.taskData?.completionRate.toFixed(1) }}%</h4>
          </UiCard>
       </div>

       <UiCard title="Agent Productivity Ranking">
          <div class="space-y-1">
             <div 
              v-for="(agent, i) in reportsStore.taskData?.agentPerformance" 
              :key="agent.name"
              class="flex items-center gap-4 p-4 rounded-xl hover:bg-crm-raised/30 transition-all border border-transparent hover:border-crm-border"
            >
                <div class="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center font-bold text-slate-500 text-xs">#{{ i + 1 }}</div>
                <UiAvatar :name="agent.name" size="sm" />
                <div class="flex-1">
                   <h5 class="text-sm font-bold text-crm-text">{{ agent.name }}</h5>
                   <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Sales Executive</p>
                </div>
                <div class="text-right">
                   <p class="text-lg font-black text-crm-text">{{ agent.completed }}</p>
                   <p class="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Tasks Done</p>
                </div>
             </div>
          </div>
       </UiCard>
    </div>
  </div>
</template>

<script setup>
const currencyStore = useCurrencyStore();
import { 
  RefreshCw, Download, Banknote, Package, 
  TrendingUp, Users, CheckCircle2, Zap, 
  ChevronDown, ClipboardList, Calendar as CalendarIcon
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const reportsStore = useReportsStore();
const toast = useToast();

const tabs = [
  { id: 'sales', label: 'Sales Performance' },
  { id: 'leads', label: 'Lead Generation' },
  { id: 'tasks', label: 'Team Activity' }
];

const activeTab = ref('sales');
const filters = ref({
  startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
  endDate: new Date().toISOString().split('T')[0]
});

const fetchAll = async () => {
  await Promise.all([
    reportsStore.fetchSalesReport(filters.value),
    reportsStore.fetchLeadReport(),
    reportsStore.fetchTaskReport()
  ]);
};

onMounted(() => {
  fetchAll();
});

const maxMonthlyRevenue = computed(() => {
  if (!reportsStore.salesData?.monthlyRevenue?.length) return 1;
  return Math.max(...reportsStore.salesData.monthlyRevenue.map(m => m.amount)) || 1;
});

const formatCurrency = (value, code) => {
  return currencyStore.formatCurrency(value, code);
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

const handleExport = () => {
  toast.showInfo('Report generation started. You will be notified when ready.');
};
</script>

<style scoped>
.animate-in {
  animation: slideIn 0.5s ease-out forwards;
}

@keyframes slideIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
