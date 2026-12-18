<template>
  <div class="relative" ref="dropdownRef">
    <!-- Interactive Toggle Button (when user has 2+ allowed branches) -->
    <button
      v-if="canSwitchBranches"
      @click="isOpen = !isOpen"
      class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-crm-border bg-white hover:bg-crm-raised transition-all shadow-sm group cursor-pointer"
      :title="`Current Branch: ${currentBranch?.name || 'Select Branch'}`"
    >
      <UiBranchBadge
        v-if="currentBranch"
        :code="currentBranch.code"
        :color="currentBranch.color"
        :name="currentBranch.name"
        size="sm"
      />
      <span class="text-xs font-semibold text-crm-text max-w-[110px] truncate hidden sm:inline">
        {{ currentBranch?.name || 'Select Branch' }}
      </span>
      <ChevronDown class="w-3.5 h-3.5 text-crm-muted group-hover:text-crm-text transition-colors ml-0.5" />
    </button>

    <!-- Fixed / Locked Display (when user has only 1 allocated branch) -->
    <div
      v-else
      class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-crm-border/60 bg-slate-50/80 cursor-default select-none"
      :title="`Allocated Branch: ${currentBranch?.name || 'Main Branch'}`"
    >
      <UiBranchBadge
        v-if="currentBranch"
        :code="currentBranch.code"
        :color="currentBranch.color"
        :name="currentBranch.name"
        size="sm"
      />
      <span class="text-xs font-semibold text-crm-text max-w-[110px] truncate hidden sm:inline">
        {{ currentBranch?.name || 'Main Branch' }}
      </span>
    </div>

    <!-- Dropdown Menu -->
    <Transition name="dropdown">
      <div
        v-if="isOpen && canSwitchBranches"
        class="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-dropdown border border-crm-border py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
      >
        <div class="px-3 py-1.5 border-b border-crm-border/60 mb-1">
          <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider">Switch Active Branch</p>
        </div>

        <div class="max-h-60 overflow-y-auto divide-y divide-crm-border/30">
          <!-- All Branches Option (Temporarily hidden - can be checked and re-enabled later) -->
          <!--
          <button
            v-if="auth.isSuperAdmin"
            @click="selectBranch('all')"
            :class="[
              'w-full flex items-center justify-between px-3 py-2 text-left hover:bg-crm-raised/60 transition-colors',
              branchesStore.activeBranchId === 'all' ? 'bg-indigo-50/40 font-semibold' : ''
            ]"
          >
            <div class="flex items-center gap-2 min-w-0">
              <UiBranchBadge code="ALL" color="#475569" name="All Branches" size="xs" />
              <span class="text-xs text-crm-text truncate">All Branches</span>
            </div>
            <Check v-if="branchesStore.activeBranchId === 'all'" class="w-4 h-4 text-crm-accent shrink-0 ml-2" />
          </button>
          -->

          <button
            v-for="b in allowedBranches"
            :key="b.id"
            @click="selectBranch(b.id)"
            :class="[
              'w-full flex items-center justify-between px-3 py-2 text-left hover:bg-crm-raised/60 transition-colors',
              b.id === branchesStore.activeBranchId ? 'bg-indigo-50/40 font-semibold' : ''
            ]"
          >
            <div class="flex items-center gap-2 min-w-0">
              <UiBranchBadge :code="b.code" :color="b.color" :name="b.name" size="xs" />
              <span class="text-xs text-crm-text truncate">{{ b.name }}</span>
            </div>
            <Check v-if="b.id === branchesStore.activeBranchId" class="w-4 h-4 text-crm-accent shrink-0 ml-2" />
          </button>
        </div>

        <div v-if="auth.isSuperAdmin" class="p-1 border-t border-crm-border/60 mt-1">
          <NuxtLink to="/super/branches" class="flex items-center gap-2 px-3 py-1.5 text-xs text-crm-accent font-semibold hover:bg-indigo-50 rounded-lg" @click="isOpen = false">
            <Building class="w-3.5 h-3.5" />
            Manage Branches
          </NuxtLink>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ChevronDown, Check, Building } from 'lucide-vue-next';
import { onClickOutside } from '@vueuse/core';

const auth = useAuthStore();
const branchesStore = useBranchesStore();

const isOpen = ref(false);
const dropdownRef = ref(null);

onClickOutside(dropdownRef, () => {
  isOpen.value = false;
});

onMounted(() => {
  if (branchesStore.branches.length === 0) {
    branchesStore.fetchBranches();
  }
});

const currentBranch = computed(() => {
  if (branchesStore.activeBranchId === 'all') {
    return { id: 'all', name: 'All Branches', code: 'ALL', color: '#475569' };
  }
  return branchesStore.currentActiveBranch;
});
const allowedBranches = computed(() => branchesStore.userAllowedBranches);
const canSwitchBranches = computed(() => allowedBranches.value.length > 1);

const selectBranch = (id) => {
  if (branchesStore.activeBranchId !== id) {
    branchesStore.setActiveBranch(id);
    isOpen.value = false;
    // Reload active page data
    window.location.reload();
  } else {
    isOpen.value = false;
  }
};
</script>

<style scoped>
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.15s ease;
}
.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
