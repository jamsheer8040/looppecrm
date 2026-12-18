<template>
  <div class="w-full">
    <label v-if="label" class="block text-sm font-medium text-crm-text-secondary mb-1">
      {{ label }}
    </label>
    <div class="relative">
      <select
        :value="modelValue"
        :disabled="disabled"
        class="appearance-none bg-white border border-crm-border rounded-lg py-2 pl-3 pr-10 text-sm transition-all focus:border-crm-accent focus:ring-2 focus:ring-crm-accent/10 outline-none w-full disabled:bg-crm-raised disabled:cursor-not-allowed"
        @change="$emit('update:modelValue', $event.target.value)"
      >
        <option v-if="placeholder" value="" disabled selected>{{ placeholder }}</option>
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
      <div class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted pointer-events-none">
        <component :is="ChevronDown" class="w-4 h-4" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ChevronDown } from 'lucide-vue-next';

const props = defineProps({
  modelValue: [String, Number],
  options: {
    type: Array,
    default: () => []
  },
  label: String,
  placeholder: String,
  disabled: Boolean
});

defineEmits(['update:modelValue']);
</script>
