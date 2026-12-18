<template>
  <div class="space-y-6 py-6 max-w-4xl mx-auto">

    <!-- Back -->
    <button
      class="flex items-center gap-2 text-sm text-crm-muted hover:text-crm-text transition-colors"
      @click="navigateTo('/settings/users')"
    >
      <ArrowLeft class="w-4 h-4" />
      Back to Users
    </button>

    <!-- Loading skeleton -->
    <template v-if="usersStore.loading && !user">
      <div class="card p-6 animate-pulse space-y-4">
        <div class="flex items-center gap-4">
          <div class="w-16 h-16 rounded-full bg-crm-raised"></div>
          <div class="space-y-2">
            <div class="h-5 bg-crm-raised rounded w-40"></div>
            <div class="h-3 bg-crm-raised rounded w-56"></div>
          </div>
        </div>
      </div>
    </template>

    <!-- Not found -->
    <template v-else-if="!user && !usersStore.loading">
      <UiEmptyState
        variant="error"
        title="User Not Found"
        description="This user doesn't exist or you don't have permission to view them."
      >
        <template #action>
          <UiButton @click="navigateTo('/settings/users')">Go Back</UiButton>
        </template>
      </UiEmptyState>
    </template>

    <!-- Content -->
    <template v-else-if="user">
      <!-- Profile Card -->
      <div class="card p-6">
        <div class="flex flex-col sm:flex-row sm:items-center gap-6">
          <!-- Avatar -->
          <div class="relative shrink-0">
            <div class="w-20 h-20 rounded-2xl bg-crm-accent flex items-center justify-center text-white text-2xl font-bold shadow-md">
              {{ initials }}
            </div>
            <div
              :class="['absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-white', user.isActive ? 'bg-emerald-500' : 'bg-slate-300']"
            ></div>
          </div>

          <!-- Info -->
          <div class="flex-1 min-w-0">
            <div class="flex flex-col sm:flex-row sm:items-center gap-3">
              <h2 class="text-xl font-bold text-crm-text">{{ user.name }}</h2>
              <SettingsUserRoleBadge :role="user.role" />
            </div>
            <p class="text-sm text-crm-muted mt-1">{{ user.email }}</p>
            <div class="flex items-center gap-4 mt-3 text-xs text-crm-muted">
              <span class="flex items-center gap-1.5">
                <Calendar class="w-3.5 h-3.5" />
                Joined {{ formatDate(user.createdAt) }}
              </span>
              <span class="flex items-center gap-1.5" :class="user.isActive ? 'text-emerald-600' : 'text-slate-400'">
                <span :class="['w-2 h-2 rounded-full', user.isActive ? 'bg-emerald-500' : 'bg-slate-300']"></span>
                {{ user.isActive ? 'Active' : 'Inactive' }}
              </span>
            </div>
          </div>

          <!-- Edit button -->
          <UiButton
            v-if="authStore.user?.role === 'ADMIN'"
            variant="secondary"
            size="sm"
            @click="formOpen = true"
            id="edit-user-btn"
          >
            <template #leading><Pencil class="w-3.5 h-3.5" /></template>
            Edit
          </UiButton>
        </div>
      </div>

      <!-- Stats Row -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <UiStatCard
          label="Assigned Leads"
          :value="stats.leads"
          :icon="Users"
          color="blue"
        />
        <UiStatCard
          label="Owned Deals"
          :value="stats.deals"
          :icon="TrendingUp"
          color="indigo"
        />
        <UiStatCard
          label="Tasks Completed"
          :value="stats.tasks"
          :icon="CheckCircle2"
          color="green"
        />
      </div>

      <!-- Details card -->
      <div class="card p-6 space-y-4">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-widest">Account Details</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p class="text-xs text-crm-muted font-medium uppercase tracking-wider mb-1">User ID</p>
            <p class="text-crm-text font-mono text-xs bg-crm-raised py-1.5 px-2.5 rounded-lg">{{ user.id }}</p>
          </div>
          <div>
            <p class="text-xs text-crm-muted font-medium uppercase tracking-wider mb-1">Role</p>
            <SettingsUserRoleBadge :role="user.role" />
          </div>
          <div>
            <p class="text-xs text-crm-muted font-medium uppercase tracking-wider mb-1">Account Created</p>
            <p class="text-crm-text">{{ formatDate(user.createdAt) }}</p>
          </div>
          <div>
            <p class="text-xs text-crm-muted font-medium uppercase tracking-wider mb-1">Last Updated</p>
            <p class="text-crm-text">{{ formatDate(user.updatedAt) }}</p>
          </div>
        </div>
      </div>
    </template>

    <!-- Edit Modal -->
    <SettingsUserFormModal
      v-model="formOpen"
      :user="user"
      @success="refresh"
    />
  </div>
</template>

<script setup>
import {
  ArrowLeft, Pencil, Calendar, Users, TrendingUp, CheckCircle2
} from 'lucide-vue-next';

definePageMeta({ middleware: ['auth', 'admin'] });

const route = useRoute();
const authStore = useAuthStore();
const usersStore = useUsersStore();
const api = useApi();

const user = ref(null);
const formOpen = ref(false);
const stats = ref({ leads: 0, deals: 0, tasks: 0 });

const initials = computed(() => {
  if (!user.value?.name) return '?';
  const parts = user.value.name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
});

const formatDate = (d) => new Intl.DateTimeFormat('en-US', {
  month: 'long', day: 'numeric', year: 'numeric'
}).format(new Date(d));

const refresh = async () => {
  // fetches user by route param (plain string, no TS cast needed)
  user.value = await usersStore.fetchUserById(route.params.id);
  await loadStats();
};

const loadStats = async () => {
  try {
    const [leads, deals, tasks] = await Promise.all([
      api.get('/leads', { assignedToId: route.params.id, limit: 1 }),
      api.get('/deals', { ownerId: route.params.id, limit: 1 }),
      api.get('/tasks', { assignedToId: route.params.id, status: 'DONE', limit: 1 }),
    ]);
    stats.value = {
      leads: leads?.pagination?.total ?? leads?.length ?? 0,
      deals: deals?.pagination?.total ?? deals?.length ?? 0,
      tasks: tasks?.pagination?.total ?? tasks?.length ?? 0,
    };
  } catch (e) {
    // Stats are supplementary — fail silently
  }
};

onMounted(refresh);
</script>
