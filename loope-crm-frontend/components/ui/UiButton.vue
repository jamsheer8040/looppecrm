<template>
  <button
    :class="[
      'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2',
      variantClasses,
      sizeClasses,
      loading ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'
    ]"
    :disabled="loading || disabled"
    @click="$emit('click', $event)"
  >
    <component :is="Loader2" v-if="loading" class="animate-spin" :class="iconSizeClasses" />
    <slot name="leading" v-if="!loading" />
    <slot />
    <slot name="trailing" />
  </button>
</template>

<script setup>
import { Loader2 } from 'lucide-vue-next';

const props = defineProps({
  variant: {
    type: String,
    default: 'primary' // primary, secondary, ghost, danger
  },
  size: {
    type: String,
    default: 'md' // sm, md, lg
  },
  loading: Boolean,
  disabled: Boolean
});

defineEmits(['click']);

const variantClasses = computed(() => {
  switch (props.variant) {
    case 'primary':
      return 'bg-crm-accent text-white hover:bg-crm-accent-hover focus:ring-crm-accent/50 shadow-sm';
    case 'secondary':
      return 'bg-white border border-crm-border text-crm-text hover:bg-crm-raised focus:ring-crm-border shadow-sm';
    case 'ghost':
      return 'bg-transparent text-crm-text-secondary hover:bg-crm-raised focus:ring-crm-raised';
    case 'danger':
      return 'bg-crm-danger text-white hover:bg-red-600 focus:ring-red-500 shadow-sm';
    default:
      return '';
  }
});

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm': return 'h-7 px-3 text-xs';
    case 'md': return 'h-9 px-4 text-sm';
    case 'lg': return 'h-11 px-6 text-base';
    default: return 'h-9 px-4 text-sm';
  }
});

const iconSizeClasses = computed(() => {
  switch (props.size) {
    case 'sm': return 'w-3 h-3';
    case 'md': return 'w-4 h-4';
    case 'lg': return 'w-5 h-5';
    default: return 'w-4 h-4';
  }
});
</script>
