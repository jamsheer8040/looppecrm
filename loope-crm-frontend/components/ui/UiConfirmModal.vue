<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="title"
    size="sm"
  >
    <div class="flex flex-col items-center text-center">
      <div 
        :class="[
          'w-12 h-12 rounded-full flex items-center justify-center mb-4',
          variant === 'danger' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600'
        ]"
      >
        <AlertTriangle v-if="variant === 'danger'" class="w-6 h-6" />
        <Info v-else class="w-6 h-6" />
      </div>
      <p class="text-sm text-crm-text-secondary leading-relaxed">
        {{ message }}
      </p>
    </div>

    <template #footer>
      <div class="flex items-center gap-3 w-full">
        <UiButton 
          variant="secondary" 
          class="flex-1" 
          @click="$emit('update:modelValue', false)"
          :disabled="loading"
        >
          Cancel
        </UiButton>
        <UiButton 
          :variant="variant === 'danger' ? 'danger' : 'primary'"
          class="flex-1"
          @click="$emit('confirm')"
          :loading="loading"
        >
          {{ confirmLabel }}
        </UiButton>
      </div>
    </template>
  </UiModal>
</template>

<script setup>
import { AlertTriangle, Info } from 'lucide-vue-next';

defineProps({
  modelValue: Boolean,
  title: {
    type: String,
    default: 'Are you sure?'
  },
  message: {
    type: String,
    required: true
  },
  confirmLabel: {
    type: String,
    default: 'Confirm'
  },
  variant: {
    type: String,
    default: 'danger' // danger, warning
  },
  loading: Boolean
});

defineEmits(['update:modelValue', 'confirm']);
</script>
