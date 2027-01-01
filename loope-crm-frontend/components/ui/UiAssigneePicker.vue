<template>
  <div data-assignee-picker>
    <div class="flex items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <UiAvatar :name="person?.name || 'Unassigned'" size="sm" />
        <p class="text-sm font-semibold truncate" :class="person ? 'text-crm-text' : 'text-crm-muted'" data-assignee-name>{{ person?.name || 'Unassigned' }}</p>
      </div>
      <div v-if="!editing" class="flex items-center gap-2 shrink-0">
        <UiTakeButton v-if="!person && takeType && canTake" :type="takeType" :id="takeId" @taken="$emit('taken')" />
        <UiButton v-if="canChange" variant="ghost" size="xs" @click="start">{{ person ? 'Change' : 'Assign' }}</UiButton>
      </div>
    </div>
    <div v-if="editing" class="mt-3 space-y-3">
      <UiSelect v-model="chosen" :options="options" aria-label="Assigned to" :disabled="saving" />
      <div class="flex justify-end gap-2">
        <UiButton variant="ghost" size="xs" :disabled="saving" @click="editing = false">Cancel</UiButton>
        <UiButton size="xs" :loading="saving" @click="submit">Save</UiButton>
      </div>
    </div>
  </div>
</template>

<script setup>
// save(id) receives a user id, or null for Unassigned.
const props = defineProps({ person: Object, canChange: Boolean, takeType: String, takeId: String, save: { type: Function, required: true } });
defineEmits(['taken']);
const { options, load, canTake } = useAssignees();
const toast = useToast();
const editing = ref(false); const saving = ref(false); const chosen = ref('');
function start() { chosen.value = props.person?.id || UNASSIGNED; editing.value = true; load(); }
async function submit() {
  saving.value = true;
  try {
    await props.save(assigneeValue(chosen.value) ?? null);
    editing.value = false;
    toast.showSuccess('Assigned person changed');
  } catch (err) { toast.showError(err?.data?.message || 'Could not change the assigned person'); }
  finally { saving.value = false; }
}
</script>
