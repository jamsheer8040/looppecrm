<template>
  <DashboardChartViewCard
    title="Pipeline by Stage"
    storage-key="loope_dashboard_pipeline_stage_view"
    unit="deals"
    empty-text="No deals yet"
    :segments="segments"
    :loading="loading"
  >
    <template #loading>
      <div class="space-y-6 py-2">
        <div v-for="i in 5" :key="i" class="space-y-2">
          <UiSkeleton class="h-3 w-24" />
          <UiSkeleton class="h-6 w-full rounded-lg" />
        </div>
      </div>
    </template>
    <template #summary>
      <div class="flex items-center justify-between px-1 pb-3 border-b border-crm-border/50 mb-4" data-pipeline-total>
        <span class="text-xs font-bold text-crm-muted uppercase tracking-wider">Total Deals</span>
        <span class="text-xl font-black text-crm-text">{{ totalDeals }}</span>
      </div>
    </template>
    <template #list="{ segments: rows }">
      <div class="space-y-6 py-1">
        <div v-for="seg in rows" :key="seg.key" class="relative">
          <div class="flex items-center justify-between mb-2 px-1">
            <span class="text-xs font-bold text-crm-text uppercase tracking-wider">{{ seg.label }}</span>
            <div class="flex items-center gap-3">
              <span class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">{{ seg.value }} Deals</span>
              <span class="text-xs font-bold text-crm-text">{{ seg.detail }}</span>
            </div>
          </div>
          <div class="relative h-2.5 bg-crm-bg rounded-full overflow-hidden border border-crm-border/50">
            <div class="absolute inset-y-0 left-0 bg-crm-accent rounded-full transition-all duration-1000 ease-out"
              :style="{ width: `${Math.max(seg.percent, 2)}%` }"></div>
          </div>
        </div>
      </div>
    </template>
  </DashboardChartViewCard>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  pipeline: { type: Array, default: () => [] },
  formatCurrency: { type: Function, required: true },
  loading: Boolean
});

// Stages are an ordered progression and their number is configurable per branch,
// so they use one hue, light for early stages and darker toward closing.
const ramp = ['#c7d2fe', '#a5b4fc', '#818cf8', '#6366f1', '#4f46e5', '#4338ca', '#3730a3', '#312e81'];
const shade = (index, count) => count <= 1 ? ramp[4] : ramp[Math.round(2 + (index * 5) / (count - 1))];

const totalDeals = computed(() => (props.pipeline || []).reduce((sum, stage) => sum + (stage.dealCount || 0), 0));

const segments = computed(() => (props.pipeline || []).map((stage, index, all) => ({
  key: `${index}-${stage.stageName}`,
  label: stage.stageName,
  value: stage.dealCount || 0,
  detail: props.formatCurrency(stage.stageValue || 0),
  color: shade(index, all.length)
})));
</script>
