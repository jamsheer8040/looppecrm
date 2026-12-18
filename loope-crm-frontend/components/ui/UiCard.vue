<template>
  <div
    :class="[
      'bg-white border border-crm-border rounded-xl shadow-sm overflow-hidden',
      clickable ? 'cursor-pointer hover:border-crm-accent/50 transition-colors' : ''
    ]"
    @click="$emit('click', $event)"
  >
    <!-- Header -->
    <div v-if="$slots.header || title" class="px-5 py-4 border-b border-crm-border flex items-center justify-between">
      <div>
        <h3 v-if="title" class="text-base font-semibold text-crm-text">{{ title }}</h3>
        <p v-if="subtitle" class="text-xs text-crm-text-secondary mt-0.5">{{ subtitle }}</p>
      </div>
      <slot name="header-action" />
    </div>

    <!-- Body -->
    <div :class="[noPadding ? '' : 'p-5']">
      <slot />
    </div>

    <!-- Footer -->
    <div v-if="$slots.footer" class="px-5 py-4 border-t border-crm-border bg-crm-raised/50">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  title: String,
  subtitle: String,
  noPadding: Boolean,
  clickable: Boolean
});

defineEmits(['click']);
</script>
