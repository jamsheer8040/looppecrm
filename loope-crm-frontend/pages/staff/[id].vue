<template>
  <div class="h-full flex flex-col space-y-6">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex items-center gap-4">
        <NuxtLink to="/people" class="text-crm-muted hover:text-crm-text transition-colors">
          <ArrowLeft class="w-5 h-5" />
        </NuxtLink>
        
        <div class="relative group cursor-pointer" @click="changeAvatar">
          <UiAvatar :name="user?.name" :src="user?.avatar" size="lg" class="w-16 h-16 text-xl" />
          <div class="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera class="w-5 h-5 text-white" />
          </div>
        </div>

        <div>
          <h1 class="text-2xl sm:text-3xl font-black text-crm-text tracking-tight flex items-center gap-3">
            {{ user?.name || 'Loading...' }}
            <UiBadge v-if="user" :variant="user.isActive ? 'success' : 'danger'" class="text-xs uppercase">
              {{ user.isActive ? 'Active' : 'Inactive' }}
            </UiBadge>
          </h1>
          <p class="text-sm text-crm-muted mt-1 font-medium">{{ user?.role }} • {{ user?.branch?.name }}</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UiButton variant="outline" @click="editProfile">
          <template #leading><Edit class="w-4 h-4" /></template>
          Edit Profile
        </UiButton>
      </div>
    </div>

    <div v-if="loading" class="flex items-center justify-center h-64">
      <UiSpinner class="w-8 h-8 text-crm-accent" />
    </div>

    <template v-else-if="user">
      <!-- Top Row: Profile & KPIs -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Basic Info -->
        <div class="lg:col-span-4">
          <UiCard title="Basic Details" class="h-full">
            <div class="space-y-4 py-2">
              <div class="flex items-start gap-3">
                <Mail class="w-4 h-4 text-crm-muted mt-1" />
                <div>
                  <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Email</p>
                  <p class="text-sm font-medium text-crm-text">{{ user.email }}</p>
                </div>
              </div>
              <div class="flex items-start gap-3">
                <Phone class="w-4 h-4 text-crm-muted mt-1" />
                <div>
                  <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Mobile</p>
                  <p class="text-sm font-medium text-crm-text">{{ user.phone || 'Not Set' }}</p>
                </div>
              </div>
              <div class="flex items-start gap-3">
                <Target class="w-4 h-4 text-crm-muted mt-1" />
                <div>
                  <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Target</p>
                  <p class="text-sm font-medium text-crm-text">{{ formatCurrency(user.target || 0) }}</p>
                </div>
              </div>
              <hr class="border-crm-border/30 my-2" />
              <div class="flex items-start gap-3">
                <MapPin class="w-4 h-4 text-crm-muted mt-1" />
                <div>
                  <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Home Country Address</p>
                  <p class="text-sm font-medium text-crm-text whitespace-pre-line">{{ user.homeAddress || 'Not Set' }}</p>
                </div>
              </div>
              <div class="flex items-start gap-3">
                <Mail class="w-4 h-4 text-crm-muted mt-1" />
                <div>
                  <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Home Country Email</p>
                  <p class="text-sm font-medium text-crm-text">{{ user.homeEmail || 'Not Set' }}</p>
                </div>
              </div>
            </div>
          </UiCard>
        </div>

        <!-- KPI Grid -->
        <div class="lg:col-span-8">
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-4 h-full">
            <UiStatCard label="Total Sales Value" :value="formatCurrency(user.kpis?.totalSalesValue || 0)" :icon="Banknote" color="emerald" class="h-full" />
            <UiStatCard label="Sales Orders (Won)" :value="user.kpis?.salesOrders || 0" :icon="ShoppingBag" color="indigo" class="h-full" />
            <UiStatCard label="Quotes Sent" :value="user.kpis?.quotes || 0" :icon="FileText" color="blue" class="h-full" />
            <UiStatCard label="Total Deals" :value="user.kpis?.deals || 0" :icon="Briefcase" color="purple" class="h-full" />
            <UiStatCard label="Total Leads" :value="user.kpis?.leads || 0" :icon="Users" color="amber" class="h-full" />
            <UiStatCard label="POCs / Invoices" :value="(user.kpis?.pocs || 0) + (user.kpis?.invoices || 0)" :icon="FileCheck" color="rose" class="h-full" />
          </div>
        </div>
      </div>

      <!-- Tabs Section for detailed management -->
      <UiCard class="flex-1 min-h-[500px]">
        <div class="border-b border-crm-border px-6 pt-4">
          <nav class="flex space-x-6">
            <button 
              v-for="tab in tabs" 
              :key="tab.id"
              @click="activeTab = tab.id"
              class="pb-3 text-sm font-bold uppercase tracking-wider transition-colors relative"
              :class="activeTab === tab.id ? 'text-crm-accent' : 'text-crm-muted hover:text-crm-text'"
            >
              <div class="flex items-center gap-2">
                <component :is="tab.icon" class="w-4 h-4" />
                {{ tab.label }}
              </div>
              <div v-if="activeTab === tab.id" class="absolute bottom-0 left-0 right-0 h-0.5 bg-crm-accent rounded-t-full"></div>
            </button>
          </nav>
        </div>

        <div class="p-6">
          <div v-if="activeTab === 'documents'">
            <div class="flex justify-between items-center mb-4">
              <h3 class="text-lg font-bold text-crm-text">Staff Documents</h3>
              <UiButton size="sm">
                <template #leading><Plus class="w-4 h-4" /></template>
                Add Document
              </UiButton>
            </div>
            <!-- Documents Table Placeholder -->
            <div class="text-center py-12 border-2 border-dashed border-crm-border rounded-xl">
              <FileIcon class="w-12 h-12 text-crm-muted mx-auto mb-3" />
              <p class="text-crm-muted font-medium">No documents uploaded yet.</p>
            </div>
          </div>
          
          <div v-else class="text-center py-12">
            <h3 class="text-xl font-bold text-crm-text mb-2">Detailed view coming soon</h3>
            <p class="text-crm-muted">This space is reserved to list and manage {{ activeTab }} for this staff member.</p>
          </div>
        </div>
      </UiCard>
    </template>

    <template v-else>
      <div class="flex flex-col items-center justify-center h-64">
        <p class="text-lg font-bold text-crm-muted">User not found</p>
        <NuxtLink to="/settings">
          <UiButton class="mt-4" variant="outline">Go Back</UiButton>
        </NuxtLink>
      </div>
    </template>

    <SettingsUserFormModal 
      v-model="userFormOpen" 
      :user="usersStore.currentUser" 
      @success="handleUserUpdated" 
    />
  </div>
</template>

<script setup>
import { 
  ArrowLeft, Edit, Mail, Phone, Target, MapPin, 
  Banknote, ShoppingBag, FileText, Briefcase, Users, FileCheck, File as FileIcon, Plus, Camera
} from 'lucide-vue-next';

definePageMeta({ middleware: ['auth'] });

const route = useRoute();
const usersStore = useUsersStore();
const ui = useUiStore();

const loading = ref(true);
const user = computed(() => usersStore.currentUser);
const userFormOpen = ref(false);

const activeTab = ref('overview');
const tabs = [
  { id: 'overview', label: 'Overview', icon: Users },
  { id: 'documents', label: 'Documents', icon: FileIcon },
  { id: 'leads', label: 'Assigned Leads', icon: Target },
  { id: 'deals', label: 'Deals & Pipeline', icon: Briefcase },
  { id: 'quotes', label: 'Quotes', icon: FileText }
];

const formatCurrency = (val) => {
  return new Intl.NumberFormat('en-AE', { style: 'currency', currency: 'AED' }).format(val);
};

onMounted(async () => {
  const id = route.params.id;
  if (id) {
    await usersStore.fetchComprehensiveUser(id);
  }
  loading.value = false;
});

const changeAvatar = async () => {
  const newUrl = prompt('Enter the URL of the new avatar image:');
  if (newUrl !== null && newUrl.trim() !== '') {
    try {
      await usersStore.updateUser(user.value.id, { avatar: newUrl.trim() });
      ui.addToast({ title: 'Avatar Updated', type: 'success' });
    } catch (err) {
      ui.addToast({ title: 'Error', text: 'Failed to update avatar', type: 'error' });
    }
  }
};

const editProfile = () => {
  userFormOpen.value = true;
};

const handleUserUpdated = async () => {
  if (user.value?.id) {
    await usersStore.fetchComprehensiveUser(user.value.id);
  }
};
</script>
