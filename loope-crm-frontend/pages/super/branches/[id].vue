<template>
  <div class="px-6 py-6 md:px-10 lg:px-16 min-h-screen pb-20">
    <div v-if="loading && !branch" class="space-y-6">
      <UiSkeleton width="300px" height="40px" />
      <div class="grid grid-cols-4 gap-6">
        <UiSkeleton v-for="i in 4" :key="i" width="100%" height="100px" />
      </div>
    </div>

    <template v-else-if="branch">
      <!-- Header -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div class="flex items-center gap-4">
          <UiBranchBadge :code="branch.code" :color="branch.color" :name="branch.name" size="md" />
          <div>
            <h1 class="text-3xl font-black text-crm-text tracking-tight">{{ branch.name }}</h1>
            <div class="flex items-center gap-2 mt-1">
               <UiBadge :status="branch.isActive ? 'success' : 'neutral'" size="sm">
                 {{ branch.isActive ? 'Active' : 'Inactive' }}
               </UiBadge>
               <span class="text-[10px] text-crm-muted font-bold uppercase tracking-widest pl-2 border-l border-crm-border">
                 Region: Global
               </span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <UiButton variant="secondary" size="sm" @click="showEditModal = true">
            <template #leading><Edit2 class="w-4 h-4" /></template>
            Edit Settings
          </UiButton>
        </div>
      </div>

      <!-- Stats -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        <UiStatCard label="Total Leads" :value="stats?.leads?.total || 0" :icon="UsersIcon" color="blue" />
        <UiStatCard label="Open Deals" :value="stats?.deals?.open || 0" :icon="TrendingUp" color="indigo" />
        <UiStatCard label="Active Orders" :value="stats?.orders?.total || 0" :icon="Package" color="emerald" />
        <UiStatCard label="Branch Revenue" :value="formatCurrency(stats?.orders?.revenue || 0)" :icon="Banknote" color="amber" />
      </div>

      <!-- Tabs -->
      <div class="border-b border-crm-border mb-8">
        <div class="flex items-center gap-8">
          <button 
            v-for="t in tabs" 
            :key="t.id"
            @click="activeTab = t.id"
            class="pb-4 text-xs font-bold uppercase tracking-widest transition-all relative"
            :class="activeTab === t.id ? 'text-crm-accent' : 'text-crm-muted hover:text-crm-text'"
          >
            {{ t.label }}
            <div v-if="activeTab === t.id" class="absolute bottom-0 left-0 right-0 h-0.5 bg-crm-accent rounded-full" />
          </button>
        </div>
      </div>

      <!-- Tab Content -->
      <div v-if="activeTab === 'overview'" class="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <!-- Lead Funnel -->
          <UiCard title="Lead Funnel Pipeline">
            <div class="space-y-6 py-4">
              <div v-for="step in funnelSteps" :key="step.label" class="space-y-2">
                <div class="flex justify-between items-center px-1">
                   <span class="text-[10px] font-black text-crm-muted uppercase tracking-widest">{{ step.label }}</span>
                   <span class="text-xs font-bold text-crm-text">{{ step.value }} Leads</span>
                </div>
                <div class="h-8 bg-crm-bg rounded-xl overflow-hidden border border-crm-border/50 relative">
                   <div 
                    class="h-full rounded-lg transition-all duration-1000"
                    :style="{ width: `${step.percent}%`, backgroundColor: step.color }"
                   >
                     <div class="absolute inset-0 bg-gradient-to-r from-white/0 to-white/10" />
                   </div>
                </div>
              </div>
            </div>
          </UiCard>

          <!-- Deal Pipeline -->
          <UiCard title="Deals by Stage">
             <div class="space-y-4 py-2">
                <div v-for="stage in stats?.dealsByStage || []" :key="stage.name" class="flex items-center justify-between p-3 rounded-xl bg-crm-raised/30 border border-crm-border/50">
                   <div class="flex items-center gap-3">
                      <div class="w-2 h-2 rounded-full bg-crm-accent" />
                      <span class="text-xs font-bold text-crm-text uppercase tracking-tight">{{ stage.name }}</span>
                   </div>
                   <div class="flex items-center gap-6 text-right">
                      <div class="hidden sm:block">
                         <p class="text-[10px] font-bold text-crm-muted uppercase leading-none mb-1">{{ stage.count }} Deals</p>
                         <p class="text-xs font-bold text-crm-text leading-none">{{ formatCurrency(stage.value) }}</p>
                      </div>
                      <ChevronRight class="w-4 h-4 text-crm-muted" />
                   </div>
                </div>
                <div v-if="!stats?.dealsByStage?.length" class="py-12 text-center text-crm-muted italic text-sm">
                   No active deals in pipeline
                </div>
             </div>
          </UiCard>
        </div>

        <!-- Recent Orders -->
        <UiCard title="Recent Branch Activity" no-padding>
          <div class="p-6 text-center text-crm-muted flex flex-col items-center">
            <ActivityIcon class="w-10 h-10 mb-2 opacity-20" />
            <p class="text-sm">Activity tracking for this branch is coming soon.</p>
          </div>
        </UiCard>
      </div>

      <div v-if="activeTab === 'users'" class="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div class="flex items-center justify-between mb-6">
           <h3 class="text-lg font-bold text-crm-text">Team Members</h3>
           <UiButton size="sm" @click="showUserModal = true">
             <template #leading><UserPlus class="w-4 h-4" /></template>
             Add Member
           </UiButton>
        </div>
        
        <UiTable :columns="userColumns" :items="branchUsers" :loading="loadingUsers">
           <template #row="{ item }">
              <tr class="border-b border-crm-border last:border-0 hover:bg-crm-raised/20 transition-colors">
                <td class="py-4 px-5 text-xs text-crm-muted">{{ formatDate(item.createdAt) }}</td>
                <td class="py-4 px-5">
                  <div class="flex items-center gap-3">
                    <UiAvatar :name="item.name" size="sm" />
                    <div>
                      <p class="text-sm font-bold text-crm-text">{{ item.name }}</p>
                      <p class="text-[10px] text-crm-muted font-medium">{{ item.email }}</p>
                    </div>
                  </div>
                </td>
                <td class="py-4 px-5"><SettingsUserRoleBadge :role="item.role" /></td>
                <td class="py-4 px-5">
                  <UiBadge :status="item.isActive ? 'success' : 'neutral'" size="xs">
                    {{ item.isActive ? 'ACTIVE' : 'INACTIVE' }}
                  </UiBadge>
                </td>
                <td class="py-4 px-5 text-right">
                  <UiButton variant="ghost" size="xs">Edit</UiButton>
                </td>
              </tr>
           </template>
        </UiTable>

        <div class="mt-4">
          <UiPagination
            v-if="totalBranchUsers > limit"
            :current-page="page"
            :total-items="totalBranchUsers"
            :page-size="limit"
            @update:page="handlePageChange"
          />
        </div>
      </div>

      <div v-if="activeTab === 'pipeline'" class="animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div class="bg-amber-50 border border-amber-100 rounded-2xl p-6 flex gap-4 max-w-2xl">
           <Info class="w-6 h-6 text-amber-600 shrink-0" />
           <div>
              <h4 class="font-bold text-amber-900 leading-tight">Read-Only View</h4>
              <p class="text-sm text-amber-800 mt-1">
                Pipeline stages are managed by the branch Admin or Manager within their local settings. 
                Global Super Admins can monitor stage performance here but not modify the flow.
              </p>
           </div>
        </div>

        <div class="mt-8 space-y-3">
           <div v-for="stage in stats?.pipeline || []" :key="stage.id" class="p-4 bg-white border border-crm-border rounded-xl flex items-center justify-between max-w-2xl">
              <div class="flex items-center gap-4">
                 <div class="w-8 h-8 rounded-lg bg-slate-50 flex items-center justify-center text-xs font-black text-slate-400 border border-crm-border/50">
                    {{ stage.order }}
                 </div>
                 <span class="text-sm font-bold text-crm-text uppercase tracking-tight">{{ stage.name }}</span>
              </div>
              <UiBadge variant="neutral" size="xs">Standard Stage</UiBadge>
           </div>
        </div>
      </div>
    </template>

    <!-- Modals -->
    <SettingsBranchFormModal 
      v-if="branch"
      v-model="showEditModal" 
      :branch="branch" 
      @saved="loadData"
    />

    <SettingsUserFormModal 
      v-model="showUserModal"
      :branch-id="route.params.id"
      @saved="loadUsers"
    />
  </div>
</template>

<script setup>
import { 
  Users as UsersIcon, TrendingUp, Package, Banknote, 
  ChevronRight, Edit2, UserPlus, Info, Activity as ActivityIcon
} from 'lucide-vue-next';

definePageMeta({
  middleware: ['auth', 'super']
});

const route = useRoute();
const currencyStore = useCurrencyStore();
const api = useApi();
const branchesStore = useBranchesStore();

const branch = ref(null);
const stats = ref(null);
const branchUsers = ref([]);
const loading = ref(true);
const loadingUsers = ref(false);
const activeTab = ref('overview');
const showEditModal = ref(false);
const showUserModal = ref(false);

const page = ref(1);
const limit = ref(20);
const totalBranchUsers = ref(0);

const tabs = [
  { id: 'overview', label: 'Overview' },
  { id: 'users', label: 'Members' },
  { id: 'pipeline', label: 'Pipeline Flow' }
];

const userColumns = [
  { key: 'joined', label: 'Joined' },
  { key: 'name', label: 'Member' },
  { key: 'role', label: 'Role' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: '', align: 'right' }
];

const funnelSteps = computed(() => {
  if (!stats.value?.leads) return [];
  const leads = stats.value.leads;
  return [
    { label: 'New', value: leads.new || 0, percent: 100, color: '#6366f1' },
    { label: 'Contacted', value: leads.contacted || 0, percent: ((leads.contacted || 0) / (leads.new || 1)) * 100, color: '#818cf8' },
    { label: 'Qualified', value: leads.qualified || 0, percent: ((leads.qualified || 0) / (leads.new || 1)) * 100, color: '#f59e0b' }
  ];
});

const loadData = async () => {
  loading.value = true;
  try {
    const [branchRes, statsRes] = await Promise.all([
      api.get(`/branches/${route.params.id}`),
      api.get(`/branches/${route.params.id}/stats`)
    ]);
    branch.value = branchRes;
    stats.value = statsRes;
  } finally {
    loading.value = false;
  }
};

const loadUsers = async () => {
  loadingUsers.value = true;
  try {
    const res = await api.get(`/users`, { branchId: route.params.id, page: page.value, limit: limit.value });
    if (res.pagination) {
      branchUsers.value = res.data || [];
      totalBranchUsers.value = res.pagination.total;
    } else {
      branchUsers.value = res.data || res || [];
      totalBranchUsers.value = branchUsers.value.length;
    }
  } finally {
    loadingUsers.value = false;
  }
};

const handlePageChange = (newPage) => {
  page.value = newPage;
  loadUsers();
};

onMounted(() => {
  loadData();
  loadUsers();
});

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value, currencyStore.codeFor(route.params.id));
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};
</script>
