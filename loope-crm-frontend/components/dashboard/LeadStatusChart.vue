<template>
  <DashboardChartViewCard
    title="Lead Status Breakdown"
    storage-key="loope_dashboard_lead_status_view"
    unit="leads"
    empty-text="No leads yet"
    :segments="segments"
    :loading="loading"
  >
    <template #summary>
      <div class="flex items-center justify-between px-1 pb-3 border-b border-crm-border/50 mb-4">
        <span class="text-xs font-bold text-crm-muted uppercase tracking-wider">Total Leads</span>
        <span class="text-xl font-black text-crm-text">{{ leads?.total || 0 }}</span>
      </div>
    </template>
    <template #list="{ segments: rows }">
      <div class="space-y-1">
        <div v-for="seg in rows" :key="seg.key" class="px-1 py-2.5 rounded-xl hover:bg-crm-raised/40 transition-colors cursor-default">
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ backgroundColor: seg.color }"></span>
              <span class="text-xs font-bold text-crm-text uppercase tracking-wider">{{ seg.label }}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-[11px] font-black px-2 py-0.5 rounded-full text-crm-text" :style="{ backgroundColor: seg.color + '22' }">{{ seg.value }}</span>
              <span class="text-[10px] font-semibold text-crm-muted w-8 text-right">{{ Math.round(seg.percent) }}%</span>
            </div>
          </div>
          <div class="relative h-2 bg-crm-bg rounded-full overflow-hidden border border-crm-border/40">
            <div class="absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out"
              :style="{ width: seg.percent > 0 ? `${Math.max(seg.percent, 3)}%` : '0%', backgroundColor: seg.color }"></div>
          </div>
        </div>
      </div>
    </template>
  </DashboardChartViewCard>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  leads: { type: Object, default: null },
  loading: Boolean
});

// Fixed stage order and colors (validated for colour-vision deficiency; labels always shown).
const stages = [
  { key: 'new', label: 'New', color: '#6366f1' },
  { key: 'contacted', label: 'Contacted', color: '#10b981' },
  { key: 'qualified', label: 'Qualified', color: '#f59e0b' },
  { key: 'followUp', label: 'Follow Up', color: '#0ea5e9' },
  { key: 'lost', label: 'Lost', color: '#ef4444' },
  { key: 'archived', label: 'Archived', color: '#d946ef' }
];

const segments = computed(() => stages.map(stage => ({ ...stage, value: props.leads?.[stage.key] || 0 })));
</script>
