<template>
  <span v-if="useFlagsStore().available" class="inline-flex">
    <button v-if="icon" type="button" class="p-1.5 rounded-lg text-crm-muted hover:text-crm-accent hover:bg-crm-raised transition-colors" title="Add a flag" :aria-label="`Add a flag to ${label || 'this'}`" data-flag-open @click.stop="open = true"><Flag class="w-4 h-4" /></button>
    <UiButton v-else variant="secondary" :size="size" data-flag-open @click="open = true"><template #leading><Flag class="w-3.5 h-3.5" /></template>Flag</UiButton>
    <FlagsDialog v-if="open" v-model="open" :type="type" :id="id" :label="label" />
  </span>
</template>

<script setup>
import { Flag } from 'lucide-vue-next';
// Raise a flag about a record, for yourself or a colleague.
defineProps({ type: { type: String, required: true }, id: { type: String, required: true }, label: String, icon: Boolean, size: { type: String, default: 'sm' } });
const open = ref(false);
</script>
