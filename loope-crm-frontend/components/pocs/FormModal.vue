<template>
  <UiModal :model-value="modelValue" :title="poc ? 'Edit POC' : 'Create POC'" @update:model-value="$emit('update:modelValue', $event)">
    <form class="space-y-4" @submit.prevent="save">
      <p v-if="loading" role="status" class="text-sm text-crm-muted">Loading selections…</p>
      <UiInput v-model="form.title" label="POC Title" :disabled="saving" />
      <div v-if="!poc && !sourceType" class="space-y-3">
        <UiSelect v-model="selectionType" label="Customer / Prospect" :options="selectionTypes" :disabled="saving" @update:model-value="selectionId = ''; search = ''; findPeople()" />
        <UiInput v-model="search" label="Search by name or phone" :disabled="saving" @update:model-value="searchPeople" />
        <UiSelect v-model="selectionId" label="Select customer / prospect" placeholder="Choose a record" :options="people" :disabled="saving || loading" />
      </div>
      <div v-else class="rounded-lg bg-crm-raised p-3 text-sm text-crm-text-secondary">
        <p>{{ poc?.customer?.name || poc?.lead?.company || context?.lead?.company }}</p>
        <p v-if="sourceType || poc?.sourceType" class="text-xs text-crm-muted mt-1">From {{ context?.sourceLabel || poc?.sourceLabel }} · {{ sourceType || poc?.sourceType }}</p>
      </div>
      <UiSelect v-if="!poc" v-model="form.brandId" label="Vendor (Brand Master)" placeholder="Select vendor" :options="brands" :disabled="saving || loading" />
      <UiSelect v-if="!poc && auth.hasPermission('pocs', 'assign') && ['SUPER', 'ADMIN', 'MANAGER'].includes(auth.user?.role)" v-model="form.assignedToId" label="Assigned To" :options="users" :disabled="saving || loading" />
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <UiInput v-model="form.plannedStartDate" label="Expected Start Date (Dubai)" type="date" :min="dubaiToday()" :disabled="saving || !!poc?.startedAt" />
        <UiInput v-model="form.plannedEndDate" label="Planned End Date (Dubai)" type="date" :min="form.plannedStartDate > dubaiToday() ? form.plannedStartDate : dubaiToday()" :disabled="saving" />
      </div>
      <div><label class="text-sm text-crm-text-secondary">Description (optional)</label><textarea v-model="form.description" rows="3" maxlength="5000" :disabled="saving" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" /></div>
      <p class="text-xs text-crm-muted">The POC starts only when you click Start POC. End-date reminders appear in-app one day before and on the due date.</p>
      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
    </form>
    <template #footer><UiButton variant="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton><UiButton :loading="saving" :disabled="loading || loadFailed" @click="save">{{ poc ? 'Save Changes' : 'Create POC' }}</UiButton></template>
  </UiModal>
</template>
<script setup>
import { dubaiToday } from '~/utils/leadDates';
const props = defineProps({ modelValue: Boolean, poc: Object, sourceType: String, sourceId: String });
const emit = defineEmits(['update:modelValue', 'saved']);
const api = useApi(); const auth = useAuthStore();
const form = reactive({ title: '', description: '', brandId: '', assignedToId: '', plannedStartDate: '', plannedEndDate: '' });
const selectionType = ref('LEAD'); const selectionId = ref(''); const search = ref(''); const people = ref([]); const context = ref(null);
const brands = ref([]); const users = ref([]); const loading = ref(false); const saving = ref(false); const error = ref(''); const loadFailed = ref(false);
const selectionTypes = computed(() => [{ label: 'Lead / Prospect', value: 'LEAD', module: 'leads' }, { label: 'Existing Customer', value: 'CUSTOMER', module: 'customers' }].filter(option => auth.hasPermission(option.module, 'view')));
let searchTimer; let peopleRequest = 0;
onBeforeUnmount(() => { clearTimeout(searchTimer); peopleRequest++; });
const searchPeople = () => { clearTimeout(searchTimer); searchTimer = setTimeout(findPeople, 250); };
async function findPeople() {
  const current = ++peopleRequest;
  try {
    const result = await api.get(selectionType.value === 'CUSTOMER' ? '/customers' : '/leads', { search: search.value, page: 1, limit: 20 });
    if (current !== peopleRequest) return;
    people.value = (result.data || result).map(item => ({ label: `${item.company || item.name || [item.firstName, item.lastName].filter(Boolean).join(' ')}${item.phone ? ' · ' + item.phone : ''}`, value: item.id }));
  } catch (err) { if (current === peopleRequest) { people.value = []; error.value = err.data?.message || 'Could not load customers / prospects'; } }
}
watch(() => props.modelValue, async open => {
  if (!open) return;
  error.value = ''; loadFailed.value = false; loading.value = true; context.value = null; selectionId.value = ''; search.value = '';
  Object.assign(form, { title: props.poc?.title || '', description: props.poc?.description || '', brandId: '', assignedToId: auth.user?.id,
    plannedStartDate: props.poc?.plannedStartDate?.slice(0, 10) || dubaiToday(), plannedEndDate: props.poc?.plannedEndDate?.slice(0, 10) || '' });
  try {
    if (!props.poc) {
      brands.value = (await api.get('/product-brands')).map(item => ({ label: item.name, value: item.id }));
      if (auth.hasPermission('pocs', 'assign') && ['SUPER', 'ADMIN', 'MANAGER'].includes(auth.user?.role)) {
        const result = await api.get('/users'); users.value = (result.data || result).map(user => ({ label: user.name, value: user.id }));
      }
      if (props.sourceType) {
        context.value = await api.get('/pocs/source', { type: props.sourceType, id: props.sourceId });
        form.title = `POC – ${context.value.sourceLabel}`; form.brandId = context.value.lead.brandId || '';
      } else {
        selectionType.value = selectionTypes.value[0]?.value || 'LEAD'; await findPeople();
      }
    }
  } catch (err) { error.value = err.data?.message || 'Could not prepare POC form'; loadFailed.value = true; }
  finally { loading.value = false; }
});
async function save() {
  if (saving.value || loading.value || loadFailed.value) return;
  if (!form.title.trim() || !form.plannedStartDate || !form.plannedEndDate || (!props.poc && (!form.brandId || (!props.sourceType && !selectionId.value)))) { error.value = 'Select a customer / prospect, vendor, title and both planned dates.'; return; }
  saving.value = true; error.value = '';
  try {
    const payload = { title: form.title, description: form.description, plannedStartDate: form.plannedStartDate, plannedEndDate: form.plannedEndDate };
    let result;
    if (props.poc) result = await api.put(`/pocs/${props.poc.id}`, { ...payload, expectedRevision: props.poc.revision });
    else result = await api.post('/pocs', { ...payload, brandId: form.brandId, assignedToId: form.assignedToId,
      ...(props.sourceType ? { sourceType: props.sourceType, sourceId: props.sourceId } : selectionType.value === 'CUSTOMER' ? { customerId: selectionId.value } : { leadId: selectionId.value }) });
    emit('saved', result); emit('update:modelValue', false);
  } catch (err) { error.value = err.data?.message || 'Could not save POC'; }
  finally { saving.value = false; }
}
</script>
