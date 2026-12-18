<template>
  <span
    class="branch-badge"
    :class="`size-${size}`"
    :style="{
      backgroundColor: colorTint,
      color: props.color,
      borderColor: colorBorder,
    }"
    :title="name"
  >
    <span class="branch-dot" :style="{ backgroundColor: color }" />
    {{ code }}
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  code: {
    type: String,
    required: true
  },
  color: {
    type: String,
    required: true
  },
  name: {
    type: String,
    default: 'Branch'
  },
  size: {
    type: String,
    default: 'sm',
    validator: (value) => ['xs', 'sm', 'md'].includes(value)
  }
});

// Convert hex to RGB then apply opacity
function hexToRgba(hex, alpha) {
  if (!hex) return 'transparent';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const colorTint = computed(() => hexToRgba(props.color, 0.12));
const colorBorder = computed(() => hexToRgba(props.color, 0.3));
</script>

<style scoped>
.branch-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border-radius: 5px;
  border: 1px solid;
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
  font-family: inherit;
  transition: opacity 0.1s;
}

.size-xs {
  padding: 1px 5px;
  font-size: 9px;
  border-radius: 3px;
}

.size-sm {
  padding: 2px 7px;
  font-size: 10px;
}

.size-md {
  padding: 4px 10px;
  font-size: 12px;
}

.branch-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}
</style>
