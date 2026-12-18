<template>
  <UiCard :title="title" class="h-full">
    <template #header-action>
      <div class="flex items-center gap-1 rounded-lg bg-crm-raised/60 p-0.5" role="group" :aria-label="`${title} view`">
        <button
          v-for="option in viewOptions"
          :key="option.value"
          type="button"
          :title="option.label"
          :aria-label="option.label"
          :aria-pressed="view === option.value"
          :data-chart-view="option.value"
          class="p-1.5 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-crm-accent/40"
          :class="view === option.value ? 'bg-white text-crm-accent shadow-sm' : 'text-crm-muted hover:text-crm-text'"
          @click="setView(option.value)"
        >
          <component :is="option.icon" class="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </template>

    <slot v-if="loading" name="loading">
      <div class="space-y-5 py-2">
        <div v-for="i in 4" :key="i" class="space-y-2">
          <UiSkeleton class="h-3 w-28" />
          <UiSkeleton class="h-4 w-full rounded-full" />
        </div>
      </div>
    </slot>

    <div v-else class="py-1">
      <slot name="summary" />

      <!-- List view: each card keeps its own list layout -->
      <div v-if="view === 'list'" data-chart-list>
        <slot name="list" :segments="computedSegments" />
      </div>

      <!-- Pie view -->
      <div v-else-if="view === 'pie'" data-chart-pie>
        <div class="relative mx-auto w-48 h-48">
          <svg viewBox="0 0 200 200" class="w-full h-full" role="img" :aria-label="summaryLabel">
            <circle v-if="!total" cx="100" cy="100" r="90" class="fill-crm-raised" />
            <circle v-else-if="slices.length === 1" cx="100" cy="100" r="90" :fill="slices[0].color"
              class="cursor-pointer" @mouseenter="hovered = slices[0].key" @mouseleave="hovered = null">
              <title>{{ describe(slices[0]) }}</title>
            </circle>
            <template v-else>
              <path v-for="slice in slices" :key="slice.key" :d="slice.path" :fill="slice.color"
                stroke="white" stroke-width="2" stroke-linejoin="round"
                class="cursor-pointer transition-opacity"
                :opacity="hovered && hovered !== slice.key ? 0.45 : 1"
                @mouseenter="hovered = slice.key" @mouseleave="hovered = null">
                <title>{{ describe(slice) }}</title>
              </path>
            </template>
          </svg>
        </div>
        <p class="text-center text-xs text-crm-text-secondary mt-3 h-4" aria-live="polite">
          <template v-if="hoveredSegment">{{ describe(hoveredSegment) }}</template>
          <template v-else-if="!total">{{ emptyText }}</template>
        </p>
        <ul class="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 px-1">
          <li v-for="seg in computedSegments" :key="seg.key" class="flex items-center justify-between gap-2 text-xs rounded-md px-1 py-0.5"
            :class="hovered === seg.key ? 'bg-crm-raised/60' : ''"
            @mouseenter="hovered = seg.value ? seg.key : null" @mouseleave="hovered = null">
            <span class="flex items-center gap-2 min-w-0">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" :style="{ backgroundColor: seg.color }"></span>
              <span class="font-semibold text-crm-text truncate" :title="seg.label">{{ seg.label }}</span>
            </span>
            <span class="text-crm-muted shrink-0">{{ seg.value }} · {{ Math.round(seg.percent) }}%</span>
          </li>
        </ul>
      </div>

      <!-- Bar view -->
      <div v-else data-chart-bar>
        <div class="flex items-end justify-between gap-2 h-48 px-1 border-b border-crm-border" role="img" :aria-label="summaryLabel">
          <div v-for="seg in computedSegments" :key="seg.key" class="flex-1 h-full flex flex-col justify-end items-center min-w-0 cursor-default"
            :title="describe(seg)" @mouseenter="hovered = seg.key" @mouseleave="hovered = null">
            <span class="text-xs font-bold text-crm-text mb-1">{{ seg.value }}</span>
            <div class="w-full max-w-[2.25rem] rounded-t transition-all duration-700 ease-out"
              :style="{ height: barHeight(seg.value), backgroundColor: seg.color, opacity: hovered && hovered !== seg.key ? 0.45 : 1 }"></div>
          </div>
        </div>
        <div class="flex justify-between gap-2 px-1 mt-2">
          <span v-for="seg in computedSegments" :key="seg.key" class="flex-1 min-w-0 text-center text-[10px] font-bold uppercase tracking-wide text-crm-text-secondary leading-tight break-words">{{ seg.label }}</span>
        </div>
        <p class="text-center text-xs text-crm-text-secondary mt-3 h-4" aria-live="polite">
          <template v-if="hoveredSegment">{{ describe(hoveredSegment) }}</template>
        </p>
      </div>
    </div>
  </UiCard>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { List, PieChart, BarChart3 } from 'lucide-vue-next';

const props = defineProps({
  title: { type: String, required: true },
  // Each segment: { key, label, value, color, detail? } — detail is extra hover text (e.g. a currency amount).
  segments: { type: Array, default: () => [] },
  // The chosen view is saved on this device under this key until the user switches again.
  storageKey: { type: String, required: true },
  unit: { type: String, default: '' },
  emptyText: { type: String, default: 'No data yet' },
  loading: Boolean
});

const viewOptions = [
  { value: 'list', label: 'List view', icon: List },
  { value: 'pie', label: 'Pie chart', icon: PieChart },
  { value: 'bar', label: 'Bar chart', icon: BarChart3 }
];
const view = ref('list');
onMounted(() => {
  const saved = localStorage.getItem(props.storageKey);
  if (viewOptions.some(option => option.value === saved)) view.value = saved;
});
function setView(value) {
  view.value = value;
  localStorage.setItem(props.storageKey, value);
}

const hovered = ref(null);
const total = computed(() => props.segments.reduce((sum, seg) => sum + (seg.value || 0), 0));
const computedSegments = computed(() => props.segments.map(seg => ({
  ...seg, value: seg.value || 0, percent: total.value > 0 ? ((seg.value || 0) / total.value) * 100 : 0
})));
const hoveredSegment = computed(() => computedSegments.value.find(seg => seg.key === hovered.value) || null);
const describe = seg => `${seg.label}: ${seg.value}${props.unit ? ` ${props.unit}` : ''} (${Math.round(seg.percent)}%)${seg.detail ? ` · ${seg.detail}` : ''}`;
const summaryLabel = computed(() => `${props.title}: ${computedSegments.value.map(seg => `${seg.label} ${seg.value}`).join(', ')}`);

const point = (angle, r = 90) => [100 + r * Math.sin(angle), 100 - r * Math.cos(angle)];
const slices = computed(() => {
  let start = 0;
  return computedSegments.value.filter(seg => seg.value > 0).map(seg => {
    const sweep = (seg.value / total.value) * Math.PI * 2;
    const [x1, y1] = point(start);
    const [x2, y2] = point(start + sweep);
    const path = `M100 100 L${x1.toFixed(2)} ${y1.toFixed(2)} A90 90 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
    start += sweep;
    return { ...seg, path };
  });
});

const maxValue = computed(() => Math.max(1, ...computedSegments.value.map(seg => seg.value)));
// Leave room above the tallest bar for its value label.
const barHeight = value => value > 0 ? `${Math.max((value / maxValue.value) * 82, 2)}%` : '0px';
</script>
