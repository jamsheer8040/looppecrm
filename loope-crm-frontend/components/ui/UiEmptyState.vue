<template>
  <div class="flex flex-col items-center justify-center py-12 px-4 text-center">
    <div class="p-4 bg-crm-raised rounded-full mb-4 text-crm-muted">
      <component :is="icon" class="w-10 h-10" />
    </div>
    <h3 class="text-base font-semibold text-crm-text mb-1">{{ title || defaultTitle }}</h3>
    <p class="text-sm text-crm-text-secondary max-w-[280px] mb-6">
      {{ description || defaultDescription }}
    </p>
    <slot name="action" />
  </div>
</template>

<script setup>
import { Inbox, Search, AlertCircle } from 'lucide-vue-next';

const props = defineProps({
  variant: {
    type: String,
    default: 'default' // default, search, error
  },
  title: String,
  description: String
});

const icon = computed(() => {
  switch (props.variant) {
    case 'search': return Search;
    case 'error': return AlertCircle;
    default: return Inbox;
  }
});

const defaultTitle = computed(() => {
  switch (props.variant) {
    case 'search': return 'No results found';
    case 'error': return 'Something went wrong';
    default: return 'No data available';
  }
});

const defaultDescription = computed(() => {
  switch (props.variant) {
    case 'search': return 'Try adjusting your filters or search terms to find what you looking for.';
    case 'error': return 'There was an issue loading the data. Please try refreshing the page.';
    default: return 'You haven\'t added any items yet. Start by creating your first record.';
  }
});
</script>
