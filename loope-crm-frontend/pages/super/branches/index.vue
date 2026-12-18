<template>
  <div class="px-6 py-6 md:px-10 lg:px-16 min-h-screen pb-20">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
      <div>
        <h1 class="text-3xl font-black text-crm-text tracking-tight">Branch Management</h1>
        <p class="text-crm-text-secondary mt-1">Manage global CRM branches, regions, and identity configurations.</p>
      </div>

      <UiButton class="bg-crm-accent text-white" @click="openCreateModal">
        <template #leading><Plus class="w-4 h-4" /></template>
        Add Branch
      </UiButton>
    </div>

    <!-- Stats Dashboard -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
      <UiStatCard 
        label="Total Branches" 
        :value="branchesStore.branches.length" 
        :icon="Building2" 
        color="indigo" 
      />
      <UiStatCard 
        label="Active Branches" 
        :value="branchesStore.activeBranches.length" 
        :icon="CheckCircle" 
        color="emerald" 
      />
      <UiStatCard 
        label="Total Global Users" 
        :value="totalGlobalUsers" 
        :icon="Users" 
        color="amber" 
      />
    </div>

    <!-- Branches Grid -->
    <div v-if="branchesStore.loading && !branchesStore.branches.length" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <UiSkeleton v-for="i in 4" :key="i" width="100%" height="220px" class="rounded-2xl" />
    </div>
    
    <div v-else-if="!branchesStore.branches.length" class="bg-white border border-crm-border border-dashed rounded-3xl py-24 flex flex-col items-center justify-center text-center">
       <div class="p-8 bg-slate-50 rounded-full text-slate-300 mb-6">
         <Building2 class="w-16 h-16" />
       </div>
       <h3 class="text-xl font-bold text-crm-text">No branches configured</h3>
       <p class="text-crm-text-secondary mt-2 max-w-sm mx-auto">Start by adding your first branch to enable multi-tenant data isolation and team management.</p>
       <UiButton variant="ghost" class="mt-6" @click="openCreateModal">Create Your First Branch</UiButton>
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <SettingsBranchCard 
        v-for="branch in branchesStore.enrichedBranches" 
        :key="branch.id" 
        :branch="branch"
        @view="navigateToBranch"
        @edit="openEditModal"
        @delete="confirmDelete"
      />
    </div>

    <!-- Modals -->
    <SettingsBranchFormModal 
      v-model="showFormModal" 
      :branch="selectedBranch" 
      @saved="refreshData"
    />

    <SettingsDeleteBranchModal 
      v-model="showDeleteModal" 
      :branch-id="branchToDelete" 
      @deleted="refreshData"
    />
  </div>
</template>

<script setup>
import { Plus, Building2, CheckCircle, Users } from 'lucide-vue-next';

definePageMeta({
  middleware: ['auth', 'super']
});

const branchesStore = useBranchesStore();
const router = useRouter();

const showFormModal = ref(false);
const showDeleteModal = ref(false);
const selectedBranch = ref(null);
const branchToDelete = ref(null);

const totalGlobalUsers = computed(() => {
  return branchesStore.allBranchesStats.reduce((acc, s) => acc + (s.users?.total || 0), 0);
});

onMounted(async () => {
  await refreshData();
});

const refreshData = async () => {
  await branchesStore.fetchBranches();
  await branchesStore.fetchAllBranchesStats();
};

const openCreateModal = () => {
  selectedBranch.value = null;
  showFormModal.value = true;
};

const openEditModal = (branch) => {
  selectedBranch.value = branch;
  showFormModal.value = true;
};

const confirmDelete = (id) => {
  branchToDelete.value = id;
  showDeleteModal.value = true;
};

const navigateToBranch = (id) => {
  router.push(`/super/branches/${id}`);
};
</script>
