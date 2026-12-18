<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:model-value', $event)"
    title="Delete Branch"
    size="sm"
  >
    <div class="space-y-6">
      <div class="flex flex-col items-center text-center">
        <div class="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center text-crm-danger mb-4">
          <AlertTriangle class="w-8 h-8" />
        </div>
        <h3 class="text-lg font-bold text-crm-text">Are you absolutely sure?</h3>
        <p class="text-sm text-crm-text-secondary mt-2">
          This action cannot be undone. Deleting a branch will permanently remove all associated configurations.
        </p>
      </div>

      <div v-if="hasDependencies" class="p-4 bg-amber-50 border border-amber-100 rounded-xl">
        <div class="flex gap-3">
          <ShieldAlert class="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p class="text-xs font-bold text-amber-900 leading-tight">Branch Protection Active</p>
            <p class="text-[11px] text-amber-700 mt-1">
              This branch currently has active users or data attached. You must reassign or delete them before this branch can be removed.
            </p>
          </div>
        </div>
      </div>

      <div class="flex flex-col gap-2 pt-2">
        <UiButton 
          variant="danger" 
          class="w-full" 
          :disabled="hasDependencies"
          :loading="loading"
          @click="confirmDelete"
        >
          {{ hasDependencies ? 'Cannot Delete' : 'Confirm Deletion' }}
        </UiButton>
        <UiButton 
          variant="ghost" 
          class="w-full" 
          @click="$emit('update:model-value', false)"
        >
          Keep Branch
        </UiButton>
      </div>
    </div>
  </UiModal>
</template>

<script setup>
import { AlertTriangle, ShieldAlert } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  branchId: String
});

const emit = defineEmits(['update:model-value', 'deleted']);

const branchesStore = useBranchesStore();
const toast = useToast();

const loading = ref(false);
const hasDependencies = ref(false);

// In a real app, we'd check if branch has users/leads/deals
// For now, we'll simulate a check or allow it if the store provides this info
watch(() => props.branchId, (id) => {
  if (id) {
    const branch = branchesStore.branches.find(b => b.id === id);
    // Simple check: if _count from API exists and is > 0
    if (branch?._count && (branch._count.users > 0)) {
       hasDependencies.value = true;
    } else {
       hasDependencies.value = false;
    }
  }
}, { immediate: true });

const confirmDelete = async () => {
  if (loading.value || hasDependencies.value) return;
  
  loading.value = true;
  try {
    await branchesStore.deleteBranch(props.branchId);
    toast.showSuccess('Branch deleted successfully');
    emit('deleted');
    emit('update:model-value', false);
  } catch (err) {
    toast.showError(err.data?.message || 'Failed to delete branch');
  } finally {
    loading.value = false;
  }
};
</script>
