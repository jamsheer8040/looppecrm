<template>
  <div class="h-full flex flex-col space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl sm:text-3xl font-black text-crm-text tracking-tight">People Management</h1>
        <p class="text-sm text-crm-muted mt-1 font-medium">Manage team members, roles, and profiles</p>
      </div>
      <UiButton id="invite-user-btn" @click="openUserForm(null)">
        <template #leading><UserPlus class="w-4 h-4" /></template>
        Invite User
      </UiButton>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <UiStatCard label="Total Users" :value="usersStore.users.length" :icon="Users" color="blue" />
      <UiStatCard label="Active Users" :value="activeUserCount" :icon="UserCheck" color="green" />
      <UiStatCard label="Agents" :value="agentCount" :icon="User" color="amber" />
    </div>

    <!-- Filters -->
    <div class="flex flex-col md:flex-row gap-4 items-center">
      <UiInput v-model="userSearch" placeholder="Search users..." no-margin class="w-full md:w-80">
        <template #leading><Search class="w-4 h-4" /></template>
      </UiInput>
      <div class="flex items-center gap-2 md:ml-auto">
        <button 
          v-for="r in roleFilters" :key="r.value" 
          @click="userRoleFilter = r.value"
          :class="['px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all', userRoleFilter === r.value ? 'bg-crm-accent text-white border-crm-accent' : 'bg-white text-crm-muted border-crm-border hover:border-crm-accent']"
        >{{ r.label }}</button>
      </div>
    </div>

    <!-- User Table -->
    <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm bg-white">
      <table class="w-full text-left">
        <thead class="bg-crm-raised/50 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
          <tr>
            <th class="px-4 py-3">User</th>
            <th class="px-4 py-3">Role</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-crm-border/50">
          <tr v-for="user in filteredUsers" :key="user.id" class="hover:bg-crm-raised/30">
            <td class="px-4 py-3">
              <div class="flex items-center gap-3">
                <UiAvatar :name="user.name" size="sm" />
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-crm-text leading-none">{{ user.name }}</p>
                  <p class="text-[11px] text-crm-muted mt-0.5 truncate">{{ user.email }}</p>
                </div>
              </div>
            </td>
            <td class="px-4 py-3">
              <SettingsUserRoleBadge :role="user.role" />
            </td>
            <td class="px-4 py-3 text-right">
              <div class="flex items-center justify-end gap-2">
                <NuxtLink :to="`/staff/${user.id}`">
                  <UiButton variant="ghost" size="xs">View Profile</UiButton>
                </NuxtLink>
                <UiButton variant="ghost" size="xs" @click="openUserForm(user)">Edit</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <SettingsUserFormModal v-model="userFormOpen" :user="selectedUser" @success="usersStore.fetchUsers()" />
  </div>
</template>

<script setup>
import { Users, UserPlus, UserCheck, User, Search } from 'lucide-vue-next';

definePageMeta({ middleware: ['auth'] });

const usersStore = useUsersStore();

const userSearch = ref('');
const userRoleFilter = ref('');
const userFormOpen = ref(false);
const selectedUser = ref(null);

const activeUserCount = computed(() => usersStore.users.filter(u => u.isActive).length);
const agentCount = computed(() => usersStore.users.filter(u => u.role === 'AGENT').length);

const roleFilters = [
  { label: 'All', value: '' },
  { label: 'Admin', value: 'ADMIN' },
  { label: 'Manager', value: 'MANAGER' },
  { label: 'Engineer', value: 'ENGINEER' },
  { label: 'External Engineer', value: 'EXTERNAL_ENGINEER' },
  { label: 'Agent', value: 'AGENT' },
];

const filteredUsers = computed(() => {
  let list = usersStore.users;
  const q = userSearch.value.toLowerCase();
  if (q) list = list.filter(u => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  if (userRoleFilter.value) list = list.filter(u => u.role === userRoleFilter.value);
  return list;
});

const openUserForm = (user) => {
  selectedUser.value = user;
  userFormOpen.value = true;
};

onMounted(() => {
  if (usersStore.users.length === 0) {
    usersStore.fetchUsers();
  }
});
</script>
