<template>
  <UiBadge :status="status" :variant="variant">
    {{ label }}
  </UiBadge>
</template>

<script setup>
const props = defineProps({
  status: {
    type: String,
    required: true
  }
});

const label = computed(() => {
  return props.status.replace(/_/g, ' ');
});

const variant = computed(() => {
  switch (props.status) {
    case 'NEW': return 'indigo';
    case 'PROCESSING': return 'blue';
    case 'QUALITY_CHECK': return 'amber';
    case 'SHIPPING': return 'purple';
    case 'DELIVERED': return 'green';
    case 'COMPLETED': return 'green';
    case 'CANCELLED': return 'red';
    default: return '';
  }
});
</script>
