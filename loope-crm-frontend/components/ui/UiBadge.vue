<template>
  <span
    :class="[
      'badge',
      statusClass,
      variantClass
    ]"
  >
    <slot />
  </span>
</template>

<script setup>
const props = defineProps({
  status: {
    type: String,
    default: ''
  },
  variant: {
    type: String,
    default: ''
  }
});

const statusClass = computed(() => {
  if (!props.status) return '';
  return `badge-${props.status.toLowerCase().replace(/_/g, '-')}`;
});

const variantClass = computed(() => {
  if (!props.variant) return '';
  // Manual color overrides if status classes aren't enough
  switch (props.variant) {
    case 'indigo': return 'background: #EEF2FF; color: #4338CA;';
    case 'gray': return 'background: #F8FAFC; color: #475569;';
    default: return '';
  }
});
</script>
