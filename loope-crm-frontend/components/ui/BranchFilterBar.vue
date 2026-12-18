<template>
  <div class="branch-filter-bar">
    <button
      v-if="false"
      class="branch-filter-pill"
      :class="{ active: modelValue === null }"
      @click="$emit('update:modelValue', null)"
    >
      <span class="all-dot" />
      All Branches
      <span class="count-chip">{{ totalCount }}</span>
    </button>
    <button
      v-for="branch in branches"
      :key="branch.id"
      class="branch-filter-pill"
      :class="{ active: modelValue === branch.id }"
      :style="modelValue === branch.id ? {
        backgroundColor: hexToRgba(branch.color, 0.1),
        borderColor: hexToRgba(branch.color, 0.4),
        color: branch.color
      } : {}"
      @click="$emit('update:modelValue', branch.id)"
    >
      <span class="branch-dot" :style="{ backgroundColor: branch.color }" />
      {{ branch.name }}
      <span class="count-chip">{{ getBranchCount(branch.id) }}</span>
    </button>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue';

const props = defineProps({
  modelValue: {
    type: String,
    default: null
  }
});

const emit = defineEmits(['update:modelValue']);

const branchesStore = useBranchesStore();

const branches = computed(() => branchesStore.branches);

const totalCount = computed(() => {
  return branchesStore.allBranchesStats.reduce((acc, curr) => acc + curr.leads.total, 0);
});

const getBranchCount = (branchId) => {
  const stats = branchesStore.allBranchesStats.find(s => s.branch.id === branchId);
  return stats ? stats.leads.total : 0;
};

onMounted(() => {
  if (branchesStore.branches.length === 0) branchesStore.fetchBranches();
  if (branchesStore.allBranchesStats.length === 0) branchesStore.fetchAllBranchesStats();
});

function hexToRgba(hex, alpha) {
  if (!hex) return 'transparent';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
</script>

<style scoped>
.branch-filter-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 0;
  flex-wrap: wrap;
}

.branch-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 20px;
  font-size: 13px;
  font-weight: 500;
  border: 1px solid var(--crm-border);
  background: var(--crm-surface);
  color: var(--crm-text-secondary);
  cursor: pointer;
  transition: all 0.15s;
}

.branch-filter-pill:hover {
  border-color: var(--crm-border-strong);
  color: var(--crm-text);
}

.branch-filter-pill.active {
  font-weight: 600;
}

.branch-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.all-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--crm-muted);
  flex-shrink: 0;
}

.count-chip {
  background: var(--crm-raised);
  border: 1px solid var(--crm-border);
  border-radius: 10px;
  padding: 0 6px;
  font-size: 10px;
  font-weight: 700;
  color: var(--crm-muted);
}
</style>
