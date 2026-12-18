<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="targetUser ? (isActivating ? `Reactivate ${targetUser.name}?` : `Deactivate ${targetUser.name}?`) : ''"
    size="sm"
  >
    <div class="flex flex-col items-center text-center">
      <!-- Icon -->
      <div
        :class="[
          'w-14 h-14 rounded-full flex items-center justify-center mb-4',
          isActivating ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
        ]"
      >
        <component :is="isActivating ? UserCheck : AlertTriangle" class="w-7 h-7" />
      </div>

      <!-- Message -->
      <p class="text-sm text-crm-text-secondary leading-relaxed max-w-[280px]">
        <template v-if="isActivating">
          <strong class="text-crm-text">{{ targetUser?.name }}</strong> will regain access to Loope CRM immediately. You can deactivate them again at any time.
        </template>
        <template v-else>
          <strong class="text-crm-text">{{ targetUser?.name }}</strong> will lose access to Loope CRM immediately. You can reactivate them at any time.
        </template>
      </p>
    </div>

    <template #footer>
      <UiButton variant="secondary" class="flex-1" @click="$emit('update:modelValue', false)" :disabled="loading">
        Cancel
      </UiButton>
      <UiButton
        :variant="isActivating ? 'primary' : 'danger'"
        class="flex-1"
        :loading="loading"
        @click="$emit('confirm')"
      >
        {{ isActivating ? 'Reactivate' : 'Deactivate' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { AlertTriangle, UserCheck } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  targetUser: Object,
  loading: Boolean
});

defineEmits(['update:modelValue', 'confirm']);

const isActivating = computed(() => !props.targetUser?.isActive);
</script>
