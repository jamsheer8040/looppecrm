<template>
  <div class="flex flex-col items-center gap-4" role="progressbar" aria-label="POC elapsed time" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
    <div class="relative w-40 h-40">
      <svg viewBox="0 0 120 120" class="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" stroke-width="9" class="text-crm-border" />
        <circle cx="60" cy="60" r="50" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" :stroke-dasharray="`${percent * Math.PI} ${100 * Math.PI}`" class="text-crm-accent transition-all duration-700 motion-reduce:transition-none" />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center"><span class="text-3xl font-bold text-crm-text">{{ percent }}%</span><span class="text-xs text-crm-muted">time elapsed</span></div>
    </div>
    <p class="text-sm text-center" :class="overdue ? 'text-crm-danger' : 'text-crm-text-secondary'">{{ poc.status === 'COMPLETED' ? 'Completed · timeline frozen at completion' : !poc.startedAt ? 'Waiting for manual start' : overdue ? 'Past planned end date' : 'Growing from actual start to planned end' }}</p>
    <p class="text-xs text-crm-muted text-center">{{ poc.status === 'COMPLETED' ? 'Actual completion: ' + format(poc.completedAt) : 'Planned end: ' + poc.plannedEndDate.slice(0, 10) }} · Dubai time</p>
  </div>
</template>
<script setup>
import { dubaiToday } from '~/utils/leadDates';
const props = defineProps({ poc: { type: Object, required: true } });
const now = ref(Date.now()); let timer;
onMounted(() => { timer = setInterval(() => { now.value = Date.now(); }, 30000); });
onBeforeUnmount(() => clearInterval(timer));
const percent = computed(() => {
  if (!props.poc.startedAt) return 0;
  const start = new Date(props.poc.startedAt).getTime();
  const end = new Date(`${props.poc.plannedEndDate.slice(0, 10)}T23:59:59.999+04:00`).getTime();
  const current = props.poc.completedAt ? new Date(props.poc.completedAt).getTime() : now.value;
  return Math.round(Math.max(0, Math.min(100, (current - start) / Math.max(1, end - start) * 100)));
});
const overdue = computed(() => props.poc.status !== 'COMPLETED' && props.poc.plannedEndDate.slice(0, 10) < dubaiToday());
const format = date => new Date(date).toLocaleString('en-GB', { timeZone: 'Asia/Dubai' });
</script>
