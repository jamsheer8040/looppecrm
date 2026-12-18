<template>
  <UiModal :model-value="modelValue" title="Add Follow-up" @update:model-value="$emit('update:modelValue', $event)">
    <form class="space-y-4" @submit.prevent="save">
      <p class="text-xs text-crm-muted">{{ mode === 'CONTACT' ? 'Record a contact that already happened.' : 'Schedule the next contact. This does not count as a completed contact.' }}</p>
      <UiSelect v-if="mode === 'CONTACT'" v-model="form.channel" label="Contact Channel" :options="channels" :disabled="saving" />
      <UiInput v-if="mode === 'CONTACT'" v-model="form.time" label="Actual Contact Time (Dubai)" type="datetime-local" :disabled="saving" />
      <div v-if="mode === 'CONTACT'" class="space-y-1">
        <label class="text-sm text-crm-text-secondary">Contact Notes (required)</label>
        <textarea v-model="form.notes" maxlength="5000" rows="4" class="w-full border border-crm-border rounded-lg p-3 text-sm" :disabled="saving" />
      </div>
      <UiInput v-model="form.nextFollowUpDate" :label="mode === 'SCHEDULE' ? 'Next Follow-up Date (required, Dubai)' : 'Next Follow-up Date (optional, Dubai)'" type="date" :min="dubaiToday()" :disabled="saving" />
      <div v-if="mode === 'CONTACT'" class="space-y-1">
        <label class="text-sm text-crm-text-secondary">Attachment (optional)</label>
        <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" :disabled="saving" class="block text-xs w-full" @change="file = $event.target.files?.[0] || null" />
        <p class="text-xs text-crm-muted">One PDF, JPEG, PNG or WebP, up to 10 MB. Only users with access to this lead can download it.</p>
      </div>
      <p v-if="mode === 'CONTACT'" class="text-xs text-crm-muted">{{ lead?.status === 'FOLLOW_UP' ? 'Leaving the next date empty completes the pending follow-up and moves this lead to Qualified.' : 'Choose a next date to move this lead to Follow Up.' }}</p>
      <p v-if="error" role="alert" class="text-xs text-crm-danger">{{ error }}</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton :loading="saving" @click="save">Save Follow-up</UiButton>
    </template>
  </UiModal>
</template>
<script setup>
import { dubaiToday } from '~/utils/leadDates';
const props = defineProps({ modelValue: Boolean, lead: Object, initialMode: { type: String, default: 'CONTACT' } });
const emit = defineEmits(['update:modelValue', 'saved']);
const api = useApi(); const store = useLeadsStore();
const saving = ref(false); const error = ref(''); const key = ref(''); const submitted = ref(null); const scheduleRevision = ref(0);
const form = reactive({ channel: 'CALL', time: '', notes: '', nextFollowUpDate: '' });
const file = ref(null);
const mode = ref('CONTACT');
const revision = ref(0);
const channels = ['CALL', 'WHATSAPP', 'MEETING', 'EMAIL'].map(value => ({ label: value === 'WHATSAPP' ? 'WhatsApp' : value.charAt(0) + value.slice(1).toLowerCase(), value }));
watch(() => props.modelValue, open => {
  if (!open) return;
  // Offset rendering explicitly uses Dubai, independent of the device's timezone.
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  Object.assign(form, { channel: 'CALL', time: parts.replace(' ', 'T'), notes: '', nextFollowUpDate: '' });
  mode.value = props.initialMode === 'SCHEDULE' ? 'SCHEDULE' : 'CONTACT'; revision.value = props.lead?.revision;
  key.value = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
  scheduleRevision.value = props.lead?.scheduleRevision || 0; submitted.value = null; error.value = ''; file.value = null;
});
async function save() {
  if (saving.value || !props.lead) return;
  if (mode.value !== 'SCHEDULE' && !form.notes.trim()) { error.value = 'Notes are required.'; return; }
  if (mode.value === 'CONTACT' && !form.time) { error.value = 'Actual contact time is required.'; return; }
  if (mode.value === 'SCHEDULE' && !form.nextFollowUpDate) { error.value = 'Choose the next follow-up date.'; return; }
  const payload = mode.value === 'CONTACT'
    ? { channel: form.channel, notes: form.notes, occurredAt: `${form.time}:00+04:00`, nextFollowUpDate: form.nextFollowUpDate || null, expectedScheduleRevision: scheduleRevision.value, idempotencyKey: key.value }
    : { status: 'FOLLOW_UP', nextFollowUpDate: form.nextFollowUpDate, expectedRevision: revision.value };
  // Changed input receives a new key; unchanged retry uses exactly the same payload.
  if (mode.value === 'CONTACT' && file.value && file.value.size > 10 * 1024 * 1024) { error.value = 'Attachment must be 10 MB or smaller.'; return; }
  const signature = JSON.stringify({ mode: mode.value, ...payload, file: mode.value === 'CONTACT' && file.value ? [file.value.name, file.value.size, file.value.lastModified] : null });
  if (submitted.value && submitted.value !== signature) {
    error.value = 'Refresh the lead before changing a follow-up that may already have been saved.'; return;
  }
  saving.value = true; error.value = ''; submitted.value = signature;
  try {
    if (mode.value === 'CONTACT') {
      const body = new FormData(); body.append('payload', JSON.stringify(payload));
      if (file.value) body.append('attachment', file.value);
      await api.post(`/leads/${props.lead.id}/follow-ups`, body);
    } else await store.changeStatus(props.lead.id, 'FOLLOW_UP', payload);
    await store.fetchLeadById(props.lead.id);
    emit('saved'); emit('update:modelValue', false);
  } catch (err) {
    error.value = err.data?.message || err.message || 'Could not record follow-up';
    // Validation failures wrote nothing; allow correction without reopening the dialog.
    if (err.status === 400) submitted.value = null;
  } finally { saving.value = false; }
}
</script>
