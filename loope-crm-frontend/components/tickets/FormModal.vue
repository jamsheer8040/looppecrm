<template>
  <UiModal :model-value="modelValue" title="New Ticket" size="lg" @update:model-value="$emit('update:modelValue', $event)">
    <form class="space-y-5" data-ticket-form @submit.prevent>
      <!-- Type -->
      <div>
        <p class="text-sm text-crm-text-secondary mb-2">Ticket type</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button v-for="t in TICKET_TYPES" :key="t.value" type="button" :disabled="!activeTypes.includes(t.value) || locked || saving"
            class="text-left rounded-lg border p-3 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            :class="form.type === t.value ? 'border-crm-accent bg-indigo-50/60 ring-2 ring-crm-accent/20' : 'border-crm-border hover:border-crm-accent/50'"
            :data-ticket-type="t.value" @click="chooseType(t.value)">
            <span class="text-sm font-semibold text-crm-text">{{ t.label }}</span>
            <span class="block text-xs text-crm-muted mt-0.5">{{ t.hint }}</span>
          </button>
        </div>
      </div>

      <!-- Linked record -->
      <div v-if="form.type">
        <div v-if="locked" class="rounded-lg bg-crm-raised p-3 text-sm">
          <span class="text-crm-muted">{{ pickerLabel }}:</span> <span class="font-semibold text-crm-text">{{ lockedLabel || 'Selected record' }}</span>
        </div>
        <div v-else class="space-y-2">
          <UiSelect v-if="form.type === 'SITE_VISIT'" v-model="siteFor" label="Visit for" :options="[{ label: 'Lead', value: 'lead' }, { label: 'Deal', value: 'deal' }]" :disabled="saving" @update:model-value="resetPick" />
          <UiInput v-model="search" :label="`Search ${pickerLabel.toLowerCase()}`" placeholder="Type a name, number or phone…" :disabled="saving" @update:model-value="findRecords" />
          <UiSelect v-model="picked" :label="pickerLabel" placeholder="Choose a record" :options="records" :disabled="saving || searching" />
          <p v-if="form.type === 'POC'" class="text-xs text-crm-muted">Only existing POCs are listed. Create the POC under Operations → POC first.</p>
          <p v-if="form.type === 'AMC_CALL'" class="text-xs text-crm-muted">Only contracts active today are listed.</p>
        </div>
        <!-- AMC call: remote vs onsite mode, covered asset and remaining calls/hours -->
        <div v-if="form.type === 'AMC_CALL' && contract" class="mt-3 space-y-2.5" data-contract-info>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="text-left rounded-lg border px-3 py-2 text-xs transition-colors"
              :class="form.callMode === 'REMOTE' ? 'border-indigo-500 bg-indigo-50/70 text-indigo-900 font-bold' : 'border-crm-border bg-white text-crm-text'"
              data-call-mode-remote
              @click="form.callMode = 'REMOTE'"
            >
              <span class="block">Remote Call</span>
              <span class="text-[11px] font-normal text-crm-muted">{{ modeAllowanceLabel(contract.usage?.remote) }}</span>
            </button>
            <button
              type="button"
              class="text-left rounded-lg border px-3 py-2 text-xs transition-colors"
              :class="form.callMode === 'ONSITE' ? 'border-emerald-500 bg-emerald-50/70 text-emerald-900 font-bold' : 'border-crm-border bg-white text-crm-text'"
              data-call-mode-onsite
              @click="form.callMode = 'ONSITE'"
            >
              <span class="block">Onsite Call</span>
              <span class="text-[11px] font-normal text-crm-muted">{{ modeAllowanceLabel(contract.usage?.onsite) }}</span>
            </button>
          </div>
          <UiSelect v-if="contract.assets.length" v-model="form.contractAssetId" label="Covered equipment (optional)" placeholder="Not specific" :options="contract.assets.map(a => ({ label: [a.description, a.serialNumber, a.location].filter(Boolean).join(' · '), value: a.id }))" />
        </div>
        <div v-if="overLimit" class="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-2" data-allowance-choice>
          <p class="text-sm text-amber-900">{{ overLimit }}</p>
          <div class="flex flex-wrap gap-2">
            <UiButton size="sm" :loading="saving" data-over-billable @click="save('BILLABLE')">Create as billable call</UiButton>
            <UiButton v-if="auth.hasPermission('contracts', 'override')" size="sm" variant="secondary" :loading="saving" data-over-override @click="save('OVERRIDE')">Manager override (not billable)</UiButton>
          </div>
        </div>
      </div>

      <template v-if="form.type">
        <UiInput v-model="form.title" label="Title" maxlength="200" placeholder="Short summary of the request" :disabled="saving" />
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <UiSelect v-model="form.priority" label="Priority" :options="PRIORITIES" :disabled="saving" />
          <UiSelect v-model="form.source" label="Source" :options="SOURCES" :disabled="saving" />
          <UiSelect v-model="form.category" label="Category" placeholder="None" :options="categoryOptions" :disabled="saving || !categoryOptions.length" />
        </div>
        <div>
          <label class="text-sm text-crm-text-secondary">Description</label>
          <textarea v-model="form.description" rows="4" maxlength="10000" :disabled="saving" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" placeholder="What happened, what is needed, any error messages…" />
        </div>
        <UiSelect v-model="form.assignedToId" label="Assign to" placeholder="Auto-assign / leave unassigned" :options="assigneeOptions" :disabled="saving" />
        <details class="rounded-lg border border-crm-border p-3">
          <summary class="text-sm font-medium text-crm-text cursor-pointer">Contact, site and asset <span class="text-xs text-crm-muted">(filled from the customer when left blank)</span></summary>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-3">
            <UiInput v-model="form.contactName" label="Contact name" :disabled="saving" />
            <UiInput v-model="form.contactPhone" label="Contact phone" :disabled="saving" />
            <UiInput v-model="form.contactEmail" label="Contact email" :disabled="saving" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            <UiInput v-model="form.siteAddress" label="Site address" :disabled="saving" />
            <UiInput v-model="form.serialNumber" label="Serial / asset no." :disabled="saving" />
          </div>
          <label class="flex items-center gap-2 text-sm text-crm-text-secondary mt-3"><input v-model="form.isBillable" type="checkbox" :disabled="saving" /> Billable work</label>
        </details>
      </template>
      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton :loading="saving" :disabled="!form.type" data-ticket-create @click="save">Create Ticket</UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { TICKET_TYPES, PRIORITIES, SOURCES } from '~/utils/tickets';

// prefill: { type, customerId|salesOrderId|leadId|dealId|pocId, label } — set when opened from a record page.
const props = defineProps({ modelValue: Boolean, prefill: { type: Object, default: null } });
const emit = defineEmits(['update:modelValue', 'saved']);
const api = useApi(); const auth = useAuthStore();

const settings = ref(null); const assignees = ref([]);
const activeTypes = computed(() => settings.value?.activeTypes || []);
const blank = () => ({ contractAssetId: '', callMode: 'REMOTE', type: '', title: '', description: '', priority: 'MEDIUM', source: 'PHONE', category: '', assignedToId: '', contactName: '', contactPhone: '', contactEmail: '', siteAddress: '', serialNumber: '', isBillable: false });
const form = reactive(blank());
const search = ref(''); const records = ref([]); const picked = ref(''); const searching = ref(false); const siteFor = ref('lead');
const saving = ref(false); const error = ref('');
const locked = computed(() => !!props.prefill?.type);
const lockedLabel = computed(() => props.prefill?.label);

const contract = ref(null); const overLimit = ref('');
watch(picked, id => { if (form.type === 'AMC_CALL') loadContract(id); });
async function loadContract(id) {
  contract.value = null; form.contractAssetId = ''; overLimit.value = '';
  if (!id) return;
  try { contract.value = await api.get(`/contracts/${id}`); } catch { contract.value = null; }
}
function modeAllowanceLabel(m) {
  if (!m || m.unit === 'UNLIMITED') return 'Unlimited';
  const unit = m.unit === 'HOURS' ? 'h' : ' calls';
  return `${m.remaining}${unit} of ${m.allowed}${unit} left${m.unit === 'SHARED' ? ' (remote + onsite)' : ''}`;
}
const pickerLabel = computed(() => ({ INSTALLATION: 'Sales order', SUPPORT: 'Customer', POC: 'POC', AMC_CALL: 'Contract', SITE_VISIT: siteFor.value === 'deal' ? 'Deal' : 'Lead' }[form.type] || 'Record'));
const categoryOptions = computed(() => (settings.value?.categories?.[form.type] || []).map(c => ({ label: c, value: c })));
const canAssignOthers = computed(() => auth.hasPermission('tickets', 'assign'));
const assigneeOptions = computed(() => assignees.value.filter(u => canAssignOthers.value || u.id === auth.user?.id).map(u => ({ label: `${u.name} · ${u.role.toLowerCase()}`, value: u.id })));

watch(() => props.modelValue, async open => {
  if (!open) return;
  Object.assign(form, blank()); error.value = ''; search.value = ''; records.value = []; picked.value = ''; siteFor.value = props.prefill?.dealId ? 'deal' : 'lead';
  try {
    [settings.value, assignees.value] = await Promise.all([api.get('/tickets/settings'), api.get('/tickets/assignees')]);
  } catch { error.value = 'Could not load ticket settings'; }
  if (props.prefill?.type) chooseType(props.prefill.type);
  if (props.prefill?.contractId) loadContract(props.prefill.contractId);
});

function chooseType(type) {
  form.type = type;
  form.priority = settings.value?.defaultPriority?.[type] || 'MEDIUM';
  form.category = '';
  resetPick();
}
function resetPick() { picked.value = ''; records.value = []; search.value = ''; overLimit.value = ''; if (!locked.value) { contract.value = null; findRecords(); } }

const list = r => Array.isArray(r) ? r : (r?.items || r?.data || []);
const leadName = l => l ? (l.company || [l.firstName, l.lastName].filter(Boolean).join(' ')) : '';
let timer; let seq = 0;
function findRecords() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const mine = ++seq; searching.value = true;
    try {
      const q = { search: search.value || undefined, limit: 20 };
      let rows = [];
      if (form.type === 'SUPPORT') rows = list(await api.get('/customers', q)).map(c => ({ value: c.id, label: [c.name, c.company && c.company !== c.name ? c.company : null, c.phone].filter(Boolean).join(' · ') }));
      if (form.type === 'INSTALLATION') rows = list(await api.get('/orders', q)).map(o => ({ value: o.id, label: [o.orderNumber, o.customer?.name || o.customer?.company].filter(Boolean).join(' · ') }));
      if (form.type === 'AMC_CALL') rows = list(await api.get('/contracts', { ...q, activeOnly: 'true' })).map(c => ({ value: c.id, label: [c.contractNumber, c.customer?.name, c.title].filter(Boolean).join(' · ') }));
      if (form.type === 'POC') rows = list(await api.get('/pocs', q)).map(p => ({ value: p.id, label: [p.title, p.customer?.name || p.lead?.company].filter(Boolean).join(' · ') }));
      if (form.type === 'SITE_VISIT' && siteFor.value === 'lead') rows = list(await api.get('/leads', q)).map(l => ({ value: l.id, label: [leadName(l), l.phone].filter(Boolean).join(' · ') }));
      if (form.type === 'SITE_VISIT' && siteFor.value === 'deal') rows = list(await api.get('/deals', q)).map(d => ({ value: d.id, label: [d.title, leadName(d.lead)].filter(Boolean).join(' · ') }));
      if (mine === seq) records.value = rows;
    } catch { if (mine === seq) records.value = []; }
    finally { if (mine === seq) searching.value = false; }
  }, 250);
}

function link() {
  const p = props.prefill || {};
  const id = locked.value ? null : picked.value;
  if (form.type === 'INSTALLATION') return { salesOrderId: p.salesOrderId || id };
  if (form.type === 'SUPPORT') return { customerId: p.customerId || id, ...(p.salesOrderId ? { salesOrderId: p.salesOrderId } : {}) };
  if (form.type === 'POC') return { pocId: p.pocId || id };
  if (form.type === 'AMC_CALL') return { contractId: p.contractId || id };
  if (form.type === 'SITE_VISIT') return locked.value ? (p.dealId ? { dealId: p.dealId } : { leadId: p.leadId }) : (siteFor.value === 'deal' ? { dealId: id } : { leadId: id });
  return {};
}

async function save(overDecision) {
  error.value = '';
  const linkFields = link();
  if (Object.values(linkFields).every(v => !v)) { error.value = `Choose the ${pickerLabel.value.toLowerCase()}`; return; }
  if (!form.title.trim()) { error.value = 'Enter a title'; return; }
  const body = { ...linkFields, ...(props.prefill?.chatThreadId ? { chatThreadId: props.prefill.chatThreadId } : {}), type: form.type, title: form.title, priority: form.priority, source: form.source, isBillable: form.isBillable };
  if (form.type === 'AMC_CALL') {
    body.callMode = form.callMode || 'REMOTE';
    if (form.contractAssetId) body.contractAssetId = form.contractAssetId;
  }
  if (typeof overDecision === 'string') body.overLimit = overDecision;
  for (const k of ['description', 'category', 'assignedToId', 'contactName', 'contactPhone', 'contactEmail', 'siteAddress', 'serialNumber']) if (String(form[k] || '').trim()) body[k] = form[k];
  saving.value = true;
  try {
    const ticket = await api.post('/tickets', body);
    emit('saved', ticket); emit('update:modelValue', false);
  } catch (err) {
    // All calls used: ask whether to bill this one or override (managers).
    if (err.data?.code === 'ALLOWANCE_USED') { overLimit.value = err.data.message; return; }
    error.value = err.data?.message || 'Could not create the ticket';
  }
  finally { saving.value = false; }
}
</script>
