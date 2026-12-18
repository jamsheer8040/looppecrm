<template>
  <div class="card p-5">
    <div class="flex items-start justify-between">
      <div class="flex items-center gap-4">
        <div 
          :class="[
            'p-2.5 rounded-xl',
            colorClasses
          ]"
        >
          <component :is="icon" class="w-5 h-5" />
        </div>
        <div>
          <p class="text-[10px] uppercase tracking-widest font-bold text-crm-muted mb-0.5">
            {{ label }}
          </p>
          <h3 class="text-xl font-bold text-crm-text leading-none">
            {{ value }}
          </h3>
        </div>
      </div>
      
      <div 
        v-if="trend" 
        :class="[
          'flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg text-[10px] font-bold border',
          trend > 0 ? 'bg-emerald-50 text-crm-success border-emerald-100' : 'bg-rose-50 text-crm-danger border-rose-100'
        ]"
      >
        <component :is="trend > 0 ? ArrowUpRight : ArrowDownRight" class="w-3 h-3" />
        {{ Math.abs(trend) }}%
      </div>
    </div>
  </div>
</template>

<script setup>
import { ArrowUpRight, ArrowDownRight } from 'lucide-vue-next';

const props = defineProps({
  label: String,
  value: [String, Number],
  icon: [Object, Function],

  color: {
    type: String,
    default: 'indigo'
  },
  trend: Number // Percentage change
});

const colorClasses = computed(() => {
  switch (props.color) {
    case 'green': return 'bg-emerald-50 text-crm-success';
    case 'amber': return 'bg-amber-50 text-crm-warning';
    case 'red': return 'bg-rose-50 text-crm-danger';
    case 'blue': return 'bg-blue-50 text-crm-info';
    default: return 'bg-indigo-50 text-crm-accent';
  }
});
</script>
