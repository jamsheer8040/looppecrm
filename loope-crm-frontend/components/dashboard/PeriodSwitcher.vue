<template>
  <div class="flex flex-wrap items-center gap-2" data-dashboard-period-switcher>
    <!-- Segmented Slab Switcher -->
    <div
      class="inline-flex items-center rounded-xl bg-crm-raised/70 border border-crm-border p-1 shadow-xs"
      role="group"
      aria-label="Dashboard time slab"
    >
      <button
        v-for="slab in SLABS"
        :key="slab.value"
        type="button"
        :data-period-slab="slab.value"
        :aria-pressed="period === slab.value"
        class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
        :class="period === slab.value
          ? 'bg-white text-crm-accent shadow-sm'
          : 'text-crm-muted hover:text-crm-text'"
        @click="selectSlab(slab.value)"
      >
        {{ slab.label }}
      </button>
    </div>

    <!-- Period Navigator (< Dec 2026 >) -->
    <div
      v-if="period !== 'ALL'"
      class="inline-flex items-center rounded-xl bg-white border border-crm-border p-0.5 shadow-xs"
    >
      <button
        type="button"
        class="p-1.5 rounded-lg text-crm-muted hover:text-crm-text hover:bg-crm-raised/60 transition-colors cursor-pointer"
        title="Previous period"
        aria-label="Previous period"
        data-period-prev
        @click="step(-1)"
      >
        <ChevronLeft class="w-3.5 h-3.5" />
      </button>
      <span class="px-2.5 text-xs font-bold text-crm-text tabular-nums min-w-[5.25rem] text-center" data-period-label>
        {{ periodLabel }}
      </span>
      <button
        type="button"
        class="p-1.5 rounded-lg text-crm-muted transition-colors"
        :class="offset >= 0 ? 'opacity-35 cursor-not-allowed' : 'hover:text-crm-text hover:bg-crm-raised/60 cursor-pointer'"
        :disabled="offset >= 0"
        title="Next period"
        aria-label="Next period"
        data-period-next
        @click="step(1)"
      >
        <ChevronRight class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { computeDashboardPeriod } from '~/utils/dashboardPeriod';

const props = defineProps({
  period: { type: String, default: 'MONTHLY' },
  offset: { type: Number, default: 0 },
  label: { type: String, default: '' }
});

const emit = defineEmits(['update:period', 'update:offset', 'change']);

const SLABS = [
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'YEARLY', label: 'Yearly' },
  { value: 'ALL', label: 'All Time' }
];

const periodLabel = computed(() => props.label || computeDashboardPeriod(props.period, props.offset).label);

function selectSlab(val) {
  if (val === props.period && props.offset === 0) return;
  emit('update:period', val);
  emit('update:offset', 0);
  emit('change', { period: val, offset: 0 });
}

function step(delta) {
  const next = Math.min(0, props.offset + delta);
  if (next === props.offset) return;
  emit('update:offset', next);
  emit('change', { period: props.period, offset: next });
}
</script>
