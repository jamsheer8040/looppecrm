<template>
  <UiModal :model-value="modelValue" title="Update Lead Stage" @update:model-value="$emit('update:modelValue', $event)">
    <form class="space-y-4" @submit.prevent="save">
      <UiSelect v-model="status" label="Lead Stage" :options="leadStages" :disabled="saving" />
      <UiInput v-if="status === 'FOLLOW_UP'" v-model="date" label="Next Follow-up Date (Dubai)" type="date" :min="dubaiToday()" :disabled="saving" />
      <div v-if="['LOST', 'ARCHIVED'].includes(status)" class="space-y-1">
        <label class="text-sm text-crm-text-secondary">Reason (required)</label>
        <textarea v-model="reason" maxlength="5000" class="w-full border border-crm-border rounded-lg p-3 text-sm" rows="4" :disabled="saving" />
      </div>
      <p v-if="error" role="alert" class="text-xs text-crm-danger">{{ error }}</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton :loading="saving" @click="save">Save Stage</UiButton>
    </template>
  </UiModal>
</template>
<script setup>
import { dubaiToday, leadDate, leadStages } from '~/utils/leadDates';
const props = defineProps({ modelValue: Boolean, lead: Object, initialStatus: String });
const emit = defineEmits(['update:modelValue', 'saved']);
const store = useLeadsStore();
const status = ref('NEW'); const date = ref(''); const reason = ref(''); const error = ref(''); const saving = ref(false);
watch(() => props.modelValue, open => {
  if (!open) return;
  status.value = props.initialStatus || props.lead?.status || 'NEW';
  date.value = leadDate(props.lead?.nextFollowUpDate);
  reason.value = props.lead?.closureReason || ''; error.value = '';
});
async function save() {
  if (saving.value || !props.lead) return;
  saving.value = true; error.value = '';
  try {
    const saved = await store.changeStatus(props.lead.id, status.value, {
      expectedRevision: props.lead.revision,
      ...(status.value === 'FOLLOW_UP' ? { nextFollowUpDate: date.value } : {}),
      ...(['LOST', 'ARCHIVED'].includes(status.value) ? { closureReason: reason.value } : {})
    });
    emit('saved', saved); emit('update:modelValue', false);
  } catch (err) { error.value = err.data?.message || err.message || 'Could not update the stage'; }
  finally { saving.value = false; }
}
</script>
