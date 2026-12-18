<template>
  <div class="w-full py-2">
    <div class="relative flex justify-between items-center max-w-2xl mx-auto">
      
      <!-- Connecting Line -->
      <div class="absolute left-0 top-1/2 -mt-0.5 w-full h-1 bg-crm-border rounded-full z-0" />
      <div 
        class="absolute left-0 top-1/2 -mt-0.5 h-1 bg-crm-accent rounded-full z-0 transition-all duration-500"
        :style="{ width: progressPercentage + '%' }"
      />

      <!-- Step Nodes -->
      <div 
        v-for="(step, index) in steps" 
        :key="step.key"
        class="relative flex flex-col items-center z-10"
      >
        <div 
          class="w-8 h-8 rounded-full border-2 flex items-center justify-center bg-white transition-colors duration-300"
          :class="getStepClasses(step.key, index)"
        >
          <Check v-if="index <= currentIndex" class="w-4 h-4 stroke-[3]" />
          <div v-else class="w-2.5 h-2.5 rounded-full bg-crm-muted" />
        </div>
        <span 
          class="absolute top-10 text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
          :class="index <= currentIndex ? 'text-crm-text' : 'text-crm-muted'"
        >
          {{ step.label }}
        </span>
      </div>

    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { Check } from 'lucide-vue-next';

const props = defineProps({
  status: {
    type: String,
    required: true
  },
  requiresApproval: {
    type: Boolean,
    default: true
  }
});

const steps = computed(() => {
  if (props.requiresApproval) {
    return [
      { key: 'DRAFT', label: 'Draft' },
      { key: 'PENDING_APPROVAL', label: 'Pending' },
      { key: 'APPROVED', label: 'Approved' },
      { key: 'ACCEPTED', label: 'Accepted' }
    ];
  } else {
    // If quote doesn't require approval, simplify the timeline visual
    return [
      { key: 'DRAFT', label: 'Draft' },
      { key: 'ACCEPTED', label: 'Accepted' }
    ];
  }
});

const currentIndex = computed(() => {
  // If rejected, just freeze timeline at pending
  if (props.status === 'REJECTED') {
    return steps.value.findIndex(s => s.key === 'PENDING_APPROVAL');
  }
  return steps.value.findIndex(s => s.key === props.status);
});

const progressPercentage = computed(() => {
  const total = steps.value.length - 1;
  const current = currentIndex.value;
  if (total <= 0) return 0;
  return (current / total) * 100;
});

const getStepClasses = (stepKey, index) => {
  if (props.status === 'REJECTED' && stepKey === 'PENDING_APPROVAL') {
    return 'border-rose-500 bg-rose-500 text-white';
  }
  if (index < currentIndex.value) {
    return 'border-crm-accent bg-crm-accent text-white';
  }
  if (index === currentIndex.value) {
    return 'border-crm-accent bg-white text-crm-accent shadow-md shadow-crm-accent/20 scale-110';
  }
  return 'border-crm-border text-crm-muted';
};
</script>
