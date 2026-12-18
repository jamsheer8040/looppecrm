<template>
  <div class="px-6 py-6 md:px-10 lg:px-16 min-h-screen pb-20">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
      <div>
        <h1 class="text-3xl font-black text-crm-text tracking-tight">Global Directory</h1>
        <p class="text-crm-text-secondary mt-1">Manage users and access control across all active branches.</p>
      </div>

      <UiButton class="bg-crm-accent text-white" @click="openCreateModal">
        <template #leading><UserPlus class="w-4 h-4" /></template>
        Add New User
      </UiButton>
    </div>



    <!-- Filter Bar -->
    <div class="bg-white border border-crm-border p-4 rounded-2xl shadow-sm mb-8 flex flex-wrap items-center gap-6">
      <div class="flex items-center gap-3">
        <span class="text-[10px] font-black uppercase text-crm-muted tracking-widest pl-1 border-r border-crm-border pr-3">Filter By</span>
        <UiSelect 
          v-model="filters.role"
          :options="roleOptions"
          class="w-36"
        />
        <UiSelect 
          v-model="filters.status"
          :options="statusOptions"
          class="w-32"
        />
      </div>

      <div class="relative flex-1 max-w-sm ml-auto">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted" />
        <input 
          v-model="filters.search"
          type="text" 
          placeholder="Search name or email..." 
          class="w-full bg-crm-raised/30 border border-crm-border rounded-xl pl-9 pr-4 py-2 text-sm focus:ring-2 focus:ring-crm-accent/10 focus:border-crm-accent transition-all"
        />
      </div>
    </div>

    <!-- Users Table -->
    <UiTable :columns="columns" :items="usersStore.users" :loading="usersStore.loading">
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
          <td class="py-4 px-5">
            <UiBranchBadge 
              v-if="item.branch" 
              :code="item.branch.code" 
              :color="item.branch.color" 
              :name="item.branch.name"
              size="xs" 
            />
            <span v-else-if="item.role === 'SUPER'" class="text-[10px] font-black text-crm-accent uppercase tracking-tighter bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100 flex items-center gap-1 w-fit">
              <ShieldCheck class="w-2.5 h-2.5" /> Super Admin
            </span>
            <span v-else class="text-xs text-crm-muted italic">No Branch</span>
          </td>
          <td class="py-4 px-5"><SettingsUserRoleBadge :role="item.role" /></td>
          <td class="py-4 px-5">
            <UiBadge :status="item.isActive ? 'success' : 'neutral'" size="xs">
              {{ item.isActive ? 'ACTIVE' : 'INACTIVE' }}
            </UiBadge>
          </td>
          <td class="py-4 px-5 text-right">
            <div class="flex justify-end gap-1">
              <UiButton variant="ghost" size="xs" @click="editUser(item)">
                <Edit2 class="w-3.5 h-3.5 text-crm-muted" />
              </UiButton>
            </div>
          </td>
        </tr>
      </template>
    </UiTable>

    <!-- Pagination -->
    <div class="mt-6">
      <UiPagination
        v-if="usersStore.totalUsers > limit"
        :current-page="page"
        :total-items="usersStore.totalUsers"
        :page-size="limit"
        @update:page="handlePageChange"
      />
    </div>

    <!-- Modals -->
    <SettingsUserFormModal 
      v-model="showUserModal"
      :user="selectedUser"
      @saved="usersStore.fetchUsers(filters)"
    />
  </div>
</template>

<script setup>
import { UserPlus, Search, ShieldCheck, Edit2 } from 'lucide-vue-next';

definePageMeta({
  middleware: ['auth', 'super']
});

const usersStore = useUsersStore();

const showUserModal = ref(false);
const selectedUser = ref(null);

const page = ref(1);
const limit = ref(20);

const filters = reactive({
  search: '',
  branchId: '',
  role: 'ALL',
  status: 'ALL'
});

const roleOptions = [
  { label: 'All Roles', value: 'ALL' },
  { label: 'Super Admin', value: 'SUPER' },
  { label: 'Admin', value: 'ADMIN' },
  { label: 'Manager', value: 'MANAGER' },
  { label: 'Engineer', value: 'ENGINEER' },
  { label: 'External Engineer', value: 'EXTERNAL_ENGINEER' },
  { label: 'Agent', value: 'AGENT' }
];

const statusOptions = [
  { label: 'All Status', value: 'ALL' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Inactive', value: 'INACTIVE' }
];

const columns = [
  { key: 'joined', label: 'Joined' },
  { key: 'user', label: 'User Details' },
  { key: 'branch', label: 'Branch' },
  { key: 'role', label: 'Role' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: '', align: 'right' }
];

onMounted(() => {
  usersStore.fetchUsers({ page: page.value, limit: limit.value, ...filters });
});

watch(filters, () => {
  page.value = 1; // Reset to page 1 on filter change
  usersStore.fetchUsers({ page: page.value, limit: limit.value, ...filters });
}, { deep: true });

const handlePageChange = (newPage) => {
  page.value = newPage;
  usersStore.fetchUsers({ page: page.value, limit: limit.value, ...filters });
};

const openCreateModal = () => {
  selectedUser.value = null;
  showUserModal.value = true;
};

const editUser = (user) => {
  selectedUser.value = user;
  showUserModal.value = true;
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};
</script>
