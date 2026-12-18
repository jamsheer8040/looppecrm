<template>
  <div class="space-y-2">
    <div class="flex items-center justify-end text-xs font-bold uppercase tracking-widest text-crm-muted">
      <span :class="percentage === 100 ? 'text-crm-success' : 'text-crm-accent'">{{ percentage }}%</span>
    </div>
    <div class="h-2 w-full bg-crm-raised rounded-full overflow-hidden border border-crm-border">
      <div 
        class="h-full transition-all duration-1000 ease-out"
        :class="percentage === 100 ? 'bg-crm-success' : 'bg-crm-accent'"
        :style="{ width: `${percentage}%` }"
      ></div>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  stages: {
    type: Array,
    required: true
  }
});

const percentage = computed(() => {
  if (!props.stages.length) return 0;
  const completed = props.stages.filter(s => s.status === 'COMPLETED' || s.status === 'SKIPPED').length;
  return Math.round((completed / props.stages.length) * 100);
});
</script>
