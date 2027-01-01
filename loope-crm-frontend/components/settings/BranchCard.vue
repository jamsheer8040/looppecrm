<template>
  <div 
    class="bg-white rounded-2xl border border-crm-border shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col h-full"
    :style="{ borderLeft: `4px solid ${branch.color}` }"
  >
    <div class="p-5 flex-1">
      <div class="flex items-start justify-between mb-4">
        <div class="flex items-center gap-3">
          <UiBranchBadge :code="branch.code" :color="branch.color" :name="branch.name" size="md" />
          <div>
            <h3 class="text-sm font-bold text-crm-text tracking-tight">{{ branch.name }}</h3>
            <div class="flex items-center gap-2 mt-0.5">
              <span 
                class="w-1.5 h-1.5 rounded-full" 
                :class="branch.isActive ? 'bg-crm-success animate-pulse' : 'bg-crm-muted'"
              />
              <span class="text-[10px] font-bold uppercase tracking-widest" :class="branch.isActive ? 'text-crm-success' : 'text-crm-muted'">
                {{ branch.isActive ? 'Active' : 'Inactive' }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-3 gap-2 mb-4 bg-crm-raised/30 rounded-xl p-3 border border-crm-border/50">
        <div class="text-center px-1">
          <p class="text-[10px] font-bold text-crm-muted uppercase tracking-tight mb-1">Leads</p>
          <p class="text-sm font-bold text-crm-text">{{ branch.stats?.leads?.total || 0 }}</p>
        </div>
        <div class="text-center px-1 border-x border-crm-border/50">
          <p class="text-[10px] font-bold text-crm-muted uppercase tracking-tight mb-1">Deals</p>
          <p class="text-sm font-bold text-crm-text">{{ branch.stats?.deals?.total || 0 }}</p>
        </div>
        <div class="text-center px-1">
          <p class="text-[10px] font-bold text-crm-muted uppercase tracking-tight mb-1">Users</p>
          <p class="text-sm font-bold text-crm-text">{{ branch.stats?.users?.total || 0 }}</p>
        </div>
      </div>

      <!-- Financials -->
      <div class="space-y-2 mt-4 px-1">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Total Revenue</span>
          <span class="text-sm font-black text-crm-text">
            {{ formatCurrency(branch.stats?.orders?.revenue || 0) }}
          </span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Open Pipeline</span>
          <span class="text-xs font-bold text-crm-accent">
             {{ formatCurrency(branch.stats?.deals?.totalValue || 0) }}
          </span>
        </div>
      </div>
    </div>

    <!-- Actions -->
    <div class="p-3 bg-slate-50 border-t border-crm-border flex items-center justify-between gap-2">
      <UiButton size="xs" variant="ghost" class="flex-1" @click="$emit('view', branch.id)">
        <template #leading><ExternalLink class="w-3 h-3" /></template>
        View Branch
      </UiButton>
      <div class="flex items-center gap-1">
        <UiButton size="xs" variant="ghost" class="px-2" @click="$emit('edit', branch)">
          <Edit2 class="w-3.5 h-3.5 text-crm-muted hover:text-crm-accent" />
        </UiButton>
        <UiButton size="xs" variant="ghost" class="px-2" @click="$emit('delete', branch.id)">
          <Trash2 class="w-3.5 h-3.5 text-crm-muted hover:text-crm-danger" />
        </UiButton>
      </div>
    </div>
  </div>
</template>

<script setup>
const currencyStore = useCurrencyStore();
import { ExternalLink, Edit2, Trash2 } from 'lucide-vue-next';

const props = defineProps({
  branch: {
    type: Object,
    required: true
  }
});

defineEmits(['view', 'edit', 'delete']);

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value, currencyStore.codeFor(props.branch.id));
};
</script>
