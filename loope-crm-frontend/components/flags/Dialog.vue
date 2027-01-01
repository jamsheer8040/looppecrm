<template>
  <UiModal :model-value="modelValue" :title="source ? 'Hand over to a colleague' : 'Add a flag'" size="sm" @update:model-value="$emit('update:modelValue', $event)">
    <form :id="formId" class="space-y-4" data-flag-form @submit.prevent="save">
      <p v-if="source || label" class="text-xs text-crm-muted break-words">{{ source ? [source.title, source.detail].filter(Boolean).join(' · ') : label }}</p>
      <UiInput :id="`${formId}-title`" v-model="form.title" label="What needs to be done?" maxlength="200" :disabled="saving" />
      <FlagsRecordPicker v-if="!source && !id" v-model="record" v-model:pending="picking" :disabled="saving" />
      <UiSelect v-model="form.assigneeId" label="Who should do it?" :placeholder="source ? 'Choose a colleague' : ''" :options="options" :disabled="saving" />
      <div>
        <p class="block text-sm font-medium text-crm-text-secondary mb-1">By when?</p>
        <FlagsDayPicker v-model="form.dueDate" allow-today :max="366" :disabled="saving" />
      </div>
      <div>
        <label :for="`${formId}-note`" class="block text-sm font-medium text-crm-text-secondary mb-1">Note (optional)</label>
        <textarea :id="`${formId}-note`" v-model="form.note" rows="3" maxlength="1000" :disabled="saving" class="w-full rounded-lg border border-crm-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent" />
      </div>
      <label class="flex items-center gap-2 text-sm text-crm-text"><input v-model="form.isUrgent" type="checkbox" :disabled="saving" class="h-4 w-4 rounded border-crm-border text-crm-accent" /> Urgent: show it at the top</label>
      <p v-if="toOther" class="text-xs text-crm-muted">You keep it under "Waiting on others". When they finish, it comes back for you to confirm. You are flagged again if they pass the date.</p>
      <p v-if="source && loadedPeople && !people.length" class="text-xs text-rose-600">There is no colleague in this branch to hand it to.</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" size="sm" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton type="submit" :form="formId" size="sm" class="disabled:opacity-50 disabled:cursor-not-allowed" :loading="saving" :disabled="!form.title.trim() || !form.assigneeId || !form.dueDate || picking">{{ source ? 'Hand over' : toOther ? 'Send flag' : 'Add flag' }}</UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { inDays } from '~/utils/flagDates';
// source: one of your flags to hand over. type/id/label: the record a new flag is about.
const props = defineProps({ modelValue: Boolean, source: Object, type: String, id: String, label: String, title: String });
const emit = defineEmits(['update:modelValue', 'saved']);
const auth = useAuthStore(); const toast = useToast(); const flags = useFlagsStore();
const formId = `flag-${useId()}`;
const people = ref([]); const loadedPeople = ref(false); const saving = ref(false);
const record = ref(null); const picking = ref(false); // a record chosen here, when the form was not opened from one
const form = reactive({ title: '', note: '', dueDate: '', isUrgent: false, assigneeId: '' });
const options = computed(() => [...(props.source ? [] : [{ label: 'Me', value: auth.user?.id }]), ...people.value.map(p => ({ label: p.name, value: p.id }))]);
const toOther = computed(() => form.assigneeId && form.assigneeId !== auth.user?.id);

watch(() => props.modelValue, async open => {
  if (!open) return;
  Object.assign(form, { title: (props.source?.title || props.title || '').slice(0, 200), note: '', dueDate: inDays(1), isUrgent: props.source?.band === 'NOW', assigneeId: props.source ? '' : auth.user?.id });
  record.value = null; picking.value = false;
  loadedPeople.value = false;
  try { people.value = await useApi().get('/flags/people'); } catch { people.value = []; }
  loadedPeople.value = true;
}, { immediate: true });

async function save() {
  if (saving.value || picking.value) return;
  saving.value = true;
  const link = props.id ? { type: props.type, id: props.id } : record.value;
  try {
    await useApi().post('/flags', { title: form.title, note: form.note, dueDate: form.dueDate, isUrgent: form.isUrgent, assigneeId: form.assigneeId,
      ...(props.source ? { sourceKey: props.source.key } : link ? { recordType: link.type, recordId: link.id } : {}) });
    toast.showSuccess(toOther.value ? `Flagged to ${options.value.find(o => o.value === form.assigneeId)?.label}` : 'Flag added');
    emit('update:modelValue', false); emit('saved');
    flags.load();
  } catch { /* shown by useApi */ } finally { saving.value = false; }
}
</script>
