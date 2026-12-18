<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="stage ? 'Delete Stage?' : 'Delete Stage?'"
    size="sm"
  >
    <div v-if="stage" class="flex flex-col items-center text-center">
      <!-- Has deals — block deletion -->
      <template v-if="dealCount > 0">
        <div class="w-14 h-14 bg-rose-50 rounded-full flex items-center justify-center mb-4">
          <XCircle class="w-7 h-7 text-crm-danger" />
        </div>
        <div class="w-full p-3 bg-rose-50 border border-rose-200 rounded-xl mb-4 text-left">
          <p class="text-sm font-semibold text-crm-danger">Cannot Delete</p>
          <p class="text-xs text-crm-danger/80 mt-1">
            <strong>{{ dealCount }}</strong> {{ dealCount === 1 ? 'deal is' : 'deals are' }} currently in the
            <strong>"{{ stage.name }}"</strong> stage.
          </p>
        </div>
        <p class="text-xs text-crm-text-secondary">
          Move or close all deals in this stage before deleting it.
        </p>
        <NuxtLink
          :to="`/deals?stageId=${stage.id}`"
          class="mt-3 text-xs font-semibold text-crm-accent hover:underline flex items-center gap-1"
          @click="$emit('update:modelValue', false)"
        >
          <ExternalLink class="w-3 h-3" /> View Deals in this Stage
        </NuxtLink>
      </template>

      <!-- Safe to delete -->
      <template v-else>
        <div class="w-14 h-14 bg-rose-50 rounded-full flex items-center justify-center mb-4">
          <Trash2 class="w-7 h-7 text-crm-danger" />
        </div>
        <p class="text-sm text-crm-text-secondary leading-relaxed">
          This will permanently delete the
          <strong class="text-crm-text">"{{ stage.name }}"</strong> stage.
          This action cannot be undone.
        </p>
      </template>
    </div>

    <template #footer>
      <UiButton variant="secondary" class="flex-1" @click="$emit('update:modelValue', false)" :disabled="loading">
        {{ dealCount > 0 ? 'Close' : 'Cancel' }}
      </UiButton>
      <UiButton
        v-if="dealCount === 0"
        variant="danger"
        class="flex-1"
        :loading="loading"
        @click="$emit('confirm')"
        id="confirm-delete-stage-btn"
      >
        Delete Stage
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { Trash2, XCircle, ExternalLink } from 'lucide-vue-next';

defineProps({
  modelValue: Boolean,
  stage: Object,
  dealCount: { type: Number, default: 0 },
  loading: Boolean
});

defineEmits(['update:modelValue', 'confirm']);
</script>
