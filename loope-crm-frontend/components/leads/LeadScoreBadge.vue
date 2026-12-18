<template>
  <div 
    :class="[
      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider',
      colorClasses
    ]"
  >
    <div :class="['w-1.5 h-1.5 rounded-full', dotClasses]" />
    <span>{{ score }}</span>
  </div>
</template>

<script setup>
const props = defineProps({
  score: {
    type: Number,
    default: 0
  }
});

const colorClasses = computed(() => {
  if (props.score >= 71) return 'bg-emerald-50 text-crm-success border-emerald-100';
  if (props.score >= 41) return 'bg-amber-50 text-crm-warning border-amber-100';
  return 'bg-rose-50 text-crm-danger border-rose-100';
});

const dotClasses = computed(() => {
  if (props.score >= 71) return 'bg-crm-success';
  if (props.score >= 41) return 'bg-crm-warning';
  return 'bg-crm-danger';
});
</script>
