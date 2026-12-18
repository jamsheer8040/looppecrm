<template>
  <div class="flex items-center justify-between py-3">
    <div class="text-xs text-crm-text-secondary">
      Showing 
      <span class="font-semibold text-crm-text">{{ from }}</span> 
      to 
      <span class="font-semibold text-crm-text">{{ to }}</span> 
      of 
      <span class="font-semibold text-crm-text">{{ total }}</span> 
      results
    </div>
    
    <div class="flex items-center gap-1">
      <UiButton
        variant="ghost"
        size="sm"
        :disabled="modelValue <= 1"
        @click="$emit('update:modelValue', modelValue - 1)"
      >
        <ChevronLeft class="w-4 h-4" />
      </UiButton>
      
      <div class="flex items-center gap-1 mx-2">
        <template v-for="page in visiblePages" :key="page">
          <button
            v-if="page !== '...'"
            @click="$emit('update:modelValue', page)"
            :class="[
              'w-7 h-7 flex items-center justify-center rounded-lg text-xs font-medium transition-colors',
              modelValue === page ? 'bg-crm-accent text-white' : 'text-crm-text-secondary hover:bg-crm-raised'
            ]"
          >
            {{ page }}
          </button>
          <span v-else class="px-1 text-crm-muted">...</span>
        </template>
      </div>

      <UiButton
        variant="ghost"
        size="sm"
        :disabled="modelValue >= totalPages"
        @click="$emit('update:modelValue', modelValue + 1)"
      >
        <ChevronRight class="w-4 h-4" />
      </UiButton>
    </div>
  </div>
</template>

<script setup>
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';

const props = defineProps({
  modelValue: {
    type: Number,
    default: 1
  },
  total: {
    type: Number,
    default: 0
  },
  limit: {
    type: Number,
    default: 10
  }
});

defineEmits(['update:modelValue']);

const totalPages = computed(() => Math.ceil(props.total / props.limit));
const from = computed(() => (props.modelValue - 1) * props.limit + 1);
const to = computed(() => Math.min(props.modelValue * props.limit, props.total));

const visiblePages = computed(() => {
  const current = props.modelValue;
  const last = totalPages.value;
  const delta = 2;
  const range = [];
  const rangeWithDots = [];
  let l;

  for (let i = 1; i <= last; i++) {
    if (i === 1 || i === last || (i >= current - delta && i <= current + delta)) {
      range.push(i);
    }
  }

  for (const i of range) {
    if (l) {
      if (i - l === 2) {
        rangeWithDots.push(l + 1);
      } else if (i - l !== 1) {
        rangeWithDots.push('...');
      }
    }
    rangeWithDots.push(i);
    l = i;
  }

  return rangeWithDots;
});
</script>
