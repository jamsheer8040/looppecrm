<template>
  <UiModal
    :model-value="modelValue"
    :title="lead ? 'Edit Lead' : 'Create New Lead'"
    size="lg"
    @update:modelValue="$emit('update:modelValue', $event)"
  >
    <form @submit.prevent="handleSubmit" class="space-y-6">

      <!-- Existing Customer / Company Matcher (only when creating a New Lead) -->
      <div v-if="!lead" class="space-y-2">
        <div v-if="linkedTarget" class="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide shrink-0"
              :class="linkedTarget.type === 'CUSTOMER' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-indigo-100 text-indigo-700 border border-indigo-200'"
            >
              {{ linkedTarget.type === 'CUSTOMER' ? 'Existing Customer' : 'Existing Lead' }}
            </span>
            <div class="min-w-0">
              <p class="text-xs font-bold text-crm-text truncate">
                {{ linkedTarget.company || linkedTarget.name }}
                <span v-if="linkedTarget.subject" class="font-normal text-crm-text-secondary"> · {{ linkedTarget.subject }}</span>
              </p>
              <p class="text-[11px] text-crm-muted truncate">
                {{ [linkedTarget.phone, linkedTarget.email].filter(Boolean).join(' • ') || 'Linked repeat inquiry — new follow-up schedule & requirement' }}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="text-xs font-semibold text-crm-muted hover:text-crm-danger shrink-0 px-2 py-1 rounded-lg hover:bg-white/80 transition-colors"
            @click="clearLinkedTarget"
          >
            Unlink
          </button>
        </div>

        <div v-else class="space-y-2">
          <UiInput
            v-model="matchQuery"
            label="Existing Customer / Company (Optional)"
            placeholder="Search by customer name, company, phone, or email to link..."
            no-margin
            :disabled="loading"
          />
          <div v-if="matchSearching" class="text-[11px] text-crm-muted px-1">Searching matching customers &amp; leads...</div>
          <div v-else-if="hasMatches" class="border border-crm-border rounded-xl bg-white shadow-sm overflow-hidden">
            <div class="px-3 py-1.5 bg-crm-raised/60 border-b border-crm-border flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase tracking-wider text-crm-muted">Matching Records Found</span>
              <span class="text-[10px] text-crm-muted">Click to link as a new inquiry</span>
            </div>
            <div class="divide-y divide-crm-border max-h-48 overflow-y-auto">
              <button
                v-for="cust in matchResults.customers"
                :key="`c-${cust.id}`"
                type="button"
                class="w-full text-left px-3 py-2 hover:bg-emerald-50/50 transition-colors flex items-center justify-between gap-3"
                @click="selectMatch(cust)"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0">Customer</span>
                    <span class="text-xs font-bold text-crm-text truncate">{{ cust.name }}</span>
                  </div>
                  <p class="text-[11px] text-crm-muted truncate mt-0.5">
                    {{ [cust.phone, cust.email, cust.country].filter(Boolean).join(' • ') || 'Approved / Existing Customer' }}
                  </p>
                </div>
                <span class="text-[11px] font-semibold text-emerald-700 shrink-0">Select &rarr;</span>
              </button>
              <button
                v-for="ld in matchResults.leads"
                :key="`l-${ld.id}`"
                type="button"
                class="w-full text-left px-3 py-2 hover:bg-indigo-50/50 transition-colors flex items-center justify-between gap-3"
                @click="selectMatch(ld)"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 shrink-0">Lead · {{ ld.status }}</span>
                    <span class="text-xs font-bold text-crm-text truncate">{{ ld.company }}</span>
                    <span v-if="ld.subject" class="text-[11px] text-crm-text-secondary truncate">— {{ ld.subject }}</span>
                  </div>
                  <p class="text-[11px] text-crm-muted truncate mt-0.5">
                    {{ [ld.phone, ld.email, ld.assignedToName ? `Owner: ${ld.assignedToName}` : ''].filter(Boolean).join(' • ') }}
                  </p>
                </div>
                <span class="text-[11px] font-semibold text-crm-accent shrink-0">Add Inquiry &rarr;</span>
              </button>
            </div>
          </div>
          <div v-else-if="matchQuery.trim().length >= 2 && matchSearched" class="text-[11px] text-crm-muted px-1">
            No matching customer or lead found — a new lead will be created.
          </div>
        </div>
      </div>

      <!-- Lead Name (Primary & Mandatory) -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiInput
          v-model="form.company"
          label="Lead Name"
          placeholder="Customer or company name"
          required
          :disabled="loading"
        />
        <UiSelect
          v-model="form.source"
          label="Lead Source"
          :options="sourceOptions"
          :disabled="loading"
        />
      </div>

      <!-- Requirement / Inquiry Subject & Urgency -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiInput
          v-model="form.subject"
          label="Requirement / Inquiry (Optional)"
          placeholder="e.g. Server upgrade, Urgent pricing"
          :disabled="loading"
        />
        <UiSelect
          v-model="form.urgency"
          label="Urgency"
          :options="urgencyOptions"
          :disabled="loading"
        />
      </div>

      <!-- Contact Name (Optional) -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiInput
          v-model="form.firstName"
          label="First Name (Optional)"
          placeholder="e.g. John"
          :disabled="loading"
        />
        <UiInput
          v-model="form.lastName"
          label="Last Name (Optional)"
          placeholder="e.g. Doe"
          :disabled="loading"
        />
      </div>

      <!-- Email & Phone (Optional) -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiInput
          v-model="form.email"
          label="Email Address (Optional)"
          type="email"
          placeholder="john@example.com"
          :disabled="loading"
        />
        <UiInput
          v-model="form.phone"
          label="Phone / WhatsApp"
          placeholder="050 000 1001 or +971500001001"
          required
          :disabled="loading"
        />
      </div>

      <!-- Industry, City, Country, Brand (Optional) -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <UiSelect
            :model-value="form.industry"
            label="Industry"
            :options="industryOptions"
            :disabled="loading"
            @update:modelValue="onIndustrySelect"
          />
          <p v-if="autoIndustrySource" class="text-[11px] text-emerald-600 font-medium mt-1">
            Auto-picked from existing record ({{ autoIndustrySource }})
          </p>
        </div>
        <UiBrandSelect
          v-model="form.brandId"
          v-model:brandName="form.brandName"
          label="Brand"
          placeholder="Search or type brand..."
        />
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiInput
          v-model="form.city"
          label="City"
          placeholder="e.g. Dubai"
          :disabled="loading"
        />
        <UiInput
          v-model="form.country"
          label="Country"
          placeholder="e.g. UAE"
          :disabled="loading"
        />
      </div>


      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiSelect
          v-model="form.status"
          label="Lead Status"
          :options="statusOptions"
          :disabled="loading"
        />
        <UiInput
          v-if="lead"
          v-model.number="form.score"
          label="Calculated Score"
          type="number"
          disabled
        />
        <div v-else-if="linkedManager && !canAssign" data-lead-manager>
          <p class="block text-sm font-medium text-crm-text-secondary mb-1">Account Manager</p>
          <p class="border border-crm-border bg-crm-raised rounded-lg px-3 py-2 text-sm text-crm-text">{{ linkedManager }}</p>
          <p class="text-[11px] text-crm-muted mt-1">This customer's leads go to its account manager.</p>
        </div>
        <UiSelect
          v-else-if="canAssign"
          v-model="form.assignedToId"
          label="Lead Owner"
          :options="assigneeOptions"
          :disabled="loading"
          data-lead-assign
        />
        <p v-if="!lead && canAssign && linkedManager" class="text-[11px] text-crm-muted -mt-4 md:col-start-2">Choosing someone else also makes them this customer's account manager.</p>
      </div>

      <div class="space-y-1">
        <UiInput v-if="form.status === 'FOLLOW_UP'" v-model="form.nextFollowUpDate" label="Next Follow-up Date (Dubai)" type="date" :min="dubaiToday()" :disabled="loading" />
        <div v-if="['LOST', 'ARCHIVED'].includes(form.status)" class="space-y-1 mb-4">
          <label class="text-xs font-bold text-crm-text">Closure Reason (required)</label>
          <textarea v-model="form.closureReason" maxlength="5000" rows="3" class="w-full border border-crm-border rounded-lg p-3 text-sm" :disabled="loading" />
        </div>
        <label class="text-xs font-bold text-crm-text">Notes</label>
        <textarea
          v-model="form.notes"
          class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all min-h-[100px]"
          placeholder="Internal notes about this lead..."
          :disabled="loading"
        ></textarea>
      </div>

      <div v-if="error" class="p-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-crm-danger font-medium">
        {{ error }}
      </div>
    </form>

    <template #footer>
      <UiButton variant="secondary" @click="$emit('update:modelValue', false)" :disabled="loading">
        Cancel
      </UiButton>
      <UiButton @click="handleSubmit" :loading="loading">
        {{ lead ? 'Save Changes' : 'Create Lead' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { dubaiToday, leadDate } from '~/utils/leadDates';
import { findMatchingFirmIndustry } from '~/utils/firmIndustryMatch';
const props = defineProps({
  modelValue: Boolean,
  lead: {
    type: Object,
    default: null
  },
  prefillCustomer: {
    type: Object,
    default: null
  },
  initialName: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:modelValue', 'saved']);
const api = useApi();
const leadsStore = useLeadsStore();
const authStore = useAuthStore();
const branchesStore = useBranchesStore();
const toast = useToast();

const loading = ref(false);
const error = ref(null);
// Managers can hand a new lead to someone in the branch; everyone else keeps their own leads.
const canAssign = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role) && authStore.hasPermission('leads', 'assign'));
const assignees = ref([]);
const assigneeOptions = computed(() => [
  // The first choice is what happens when nothing is picked: the customer's account manager, otherwise me.
  { label: linkedManager.value ? `${linkedManager.value} (account manager)` : `Me (${authStore.user?.name || 'myself'})`, value: '' },
  ...(linkedManager.value && linkedManager.value !== authStore.user?.name ? [{ label: `Me (${authStore.user?.name || 'myself'})`, value: authStore.user?.id }] : []),
  { label: 'Unassigned', value: UNASSIGNED },
  ...assignees.value.filter(u => u.id !== authStore.user?.id && u.name !== linkedManager.value && u.role !== 'EXTERNAL_ENGINEER').map(u => ({ label: u.name, value: u.id }))
]);
async function loadAssignees() {
  if (!canAssign.value) return;
  try {
    const res = await api.get('/users', { limit: 200, status: 'ACTIVE' });
    assignees.value = (res?.data || res || []).sort((a, b) => a.name.localeCompare(b.name));
  } catch { assignees.value = []; }
}
const masterIndustries = ref([]);
const masterSources = ref([]);

const matchQuery = ref('');
const matchSearching = ref(false);
const matchSearched = ref(false);
const matchResults = reactive({ customers: [], leads: [] });
const linkedTarget = ref(null);
const linkedManager = computed(() => (form.linkedCustomerId && linkedTarget.value?.accountManagerName) || '');
const industryManual = ref(false);
const autoIndustrySource = ref('');
let matchTimer = null;

const hasMatches = computed(() => matchResults.customers.length > 0 || matchResults.leads.length > 0);

const onIndustrySelect = (val) => {
  form.industry = val;
  industryManual.value = Boolean(val);
  autoIndustrySource.value = '';
};

const runMatchSearch = async (q) => {
  const term = String(q || '').trim();
  if (props.lead || linkedTarget.value || term.length < 2) {
    matchResults.customers = [];
    matchResults.leads = [];
    matchSearched.value = false;
    return;
  }
  matchSearching.value = true;
  try {
    const res = await api.get('/leads/matches', {
      q: term,
      branchId: branchesStore.activeBranchId || undefined
    });
    matchResults.customers = res?.customers || [];
    matchResults.leads = res?.leads || [];
    matchSearched.value = true;
    if (!industryManual.value) {
      const firmHit = findMatchingFirmIndustry(form.company || term, matchResults.customers, matchResults.leads, form.phone);
      if (firmHit) {
        form.industry = firmHit.industry;
        autoIndustrySource.value = firmHit.sourceLabel;
      } else if (autoIndustrySource.value) {
        form.industry = '';
        autoIndustrySource.value = '';
      }
    }
  } catch {
    matchResults.customers = [];
    matchResults.leads = [];
  } finally {
    matchSearching.value = false;
  }
};

const scheduleMatchSearch = (q) => {
  if (matchTimer) clearTimeout(matchTimer);
  matchTimer = setTimeout(() => runMatchSearch(q), 250);
};

const selectMatch = (item) => {
  linkedTarget.value = item;
  if (item.type === 'CUSTOMER') {
    form.linkedCustomerId = item.id;
    form.parentLeadId = item.leadId || '';
  } else {
    form.parentLeadId = item.parentLeadId || item.id;
    form.linkedCustomerId = item.linkedCustomerId || '';
  }
  form.company = item.company || item.name || form.company;
  if (item.firstName) form.firstName = item.firstName;
  if (item.lastName) form.lastName = item.lastName;
  if (item.email) form.email = item.email;
  if (item.phone) form.phone = item.phone;
  if (item.industry) {
    form.industry = item.industry;
    industryManual.value = false;
    autoIndustrySource.value = item.company || item.name || 'Linked record';
  }
  if (item.city) form.city = item.city;
  if (item.country) form.country = item.country;
  if (item.brandId) form.brandId = item.brandId;
  if (item.brandName) form.brandName = item.brandName;
  matchQuery.value = '';
  matchResults.customers = [];
  matchResults.leads = [];
  matchSearched.value = false;
};

const clearLinkedTarget = () => {
  linkedTarget.value = null;
  form.linkedCustomerId = '';
  form.parentLeadId = '';
};

const loadPrefillCustomer = async () => {
  if (props.lead || !props.prefillCustomer?.id) return;
  try {
    const c = await api.get(`/customers/${props.prefillCustomer.id}`);
    if (c?.id) {
      selectMatch({
        type: 'CUSTOMER',
        id: c.id,
        leadId: c.leadId,
        name: c.name,
        company: c.company || c.name,
        firstName: c.lead?.firstName || '',
        lastName: c.lead?.lastName || '',
        email: c.email || '',
        phone: c.phone || c.lead?.phone || '',
        industry: c.industry || c.lead?.industry || '',
        city: c.lead?.city || '',
        country: c.country || c.lead?.country || '',
        brandId: c.lead?.brandId || '',
        brandName: c.lead?.brand?.name || '',
        accountManagerName: c.accountManager?.isActive ? c.accountManager.name : null
      });
    }
  } catch { /* user can still enter manually */ }
};

const loadMasters = async () => {
  const [indRes, srcRes] = await Promise.allSettled([
    api.get('/industries'),
    api.get('/lead-sources')
  ]);
  if (indRes.status === 'fulfilled' && Array.isArray(indRes.value)) {
    masterIndustries.value = indRes.value;
  }
  if (srcRes.status === 'fulfilled' && Array.isArray(srcRes.value) && srcRes.value.length) {
    masterSources.value = srcRes.value;
  }
};

const form = reactive({
  assignedToId: '', // new leads only; empty = the person creating it
  branchId: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  company: '',
  subject: '',
  urgency: 'NORMAL',
  linkedCustomerId: '',
  parentLeadId: '',
  brandId: '',
  brandName: '',
  industry: '',
  city: '',
  country: '',
  source: 'MANUAL',
  status: 'NEW',
  nextFollowUpDate: '',
  closureReason: '',
  score: 0,
  notes: ''
});

const urgencyOptions = [
  { label: 'Low', value: 'LOW' },
  { label: 'Normal', value: 'NORMAL' },
  { label: 'High', value: 'HIGH' },
  { label: 'Urgent (ASAP)', value: 'URGENT' }
];

const resetNewForm = () => {
  industryManual.value = false;
  autoIndustrySource.value = '';
  Object.assign(form, {
    assignedToId: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    company: '',
    subject: '',
    urgency: 'NORMAL',
    linkedCustomerId: '',
    parentLeadId: '',
    brandId: '',
    brandName: '',
    industry: '',
    city: '',
    country: '',
    source: 'MANUAL',
    status: 'NEW',
    nextFollowUpDate: '',
    closureReason: '',
    score: 0,
    notes: ''
  });
};

watch(() => props.modelValue, (open) => {
  if (!open) return;
  error.value = null;
  loadMasters();
  if (!props.lead) {
    clearLinkedTarget();
    resetNewForm();
    loadAssignees();
    matchQuery.value = '';
    matchResults.customers = [];
    matchResults.leads = [];
    matchSearched.value = false;
    if (props.initialName) form.company = props.initialName;
    if (props.prefillCustomer?.id) loadPrefillCustomer();
  } else {
    // Reopening the same lead must not bring back edits that were cancelled.
    fillFromLead(props.lead);
  }
}, { immediate: true });

watch(() => matchQuery.value, (val) => {
  scheduleMatchSearch(val);
});

watch(() => [form.company, form.phone, form.email], ([company, phone, email]) => {
  if (!props.modelValue || props.lead || linkedTarget.value || matchQuery.value.trim()) return;
  const candidate = [phone, company, email].map(v => String(v || '').trim()).find(v => v.length >= 3);
  if (candidate) scheduleMatchSearch(candidate);
  else {
    matchResults.customers = [];
    matchResults.leads = [];
    matchSearched.value = false;
    if (!industryManual.value && autoIndustrySource.value) {
      form.industry = '';
      autoIndustrySource.value = '';
    }
  }
});

const branchOptions = computed(() => {
  return branchesStore.branches.map(b => ({
    label: `${b.name} (${b.code})`,
    value: b.id
  }));
});

onMounted(async () => {
  if (authStore.isSuperAdmin && branchesStore.branches.length === 0) {
    await branchesStore.fetchBranches();
  }
});

const DEFAULT_SOURCES = [
  { label: 'Manual Entry', value: 'MANUAL' },
  { label: 'WhatsApp', value: 'WHATSAPP' },
  { label: 'External Import', value: 'IMPORT' },
  { label: 'Web Form', value: 'WEB' }
];

const sourceOptions = computed(() => {
  const base = masterSources.value.length ? [...masterSources.value] : [...DEFAULT_SOURCES];
  if (form.source && !base.some(o => o.value === form.source)) {
    base.unshift({ label: form.source, value: form.source });
  }
  return base;
});

const industryOptions = computed(() => {
  const opts = [{ label: 'Select industry...', value: '' }];
  const names = [...masterIndustries.value];
  if (form.industry && !names.includes(form.industry)) {
    names.unshift(form.industry);
  }
  for (const name of names) {
    opts.push({ label: name, value: name });
  }
  return opts;
});

const ACTIVE_STATUS_OPTIONS = [
  { label: 'New', value: 'NEW' },
  { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' },
  { label: 'Follow Up', value: 'FOLLOW_UP' }
];

const CLOSED_STATUS_OPTIONS = [
  { label: 'Lost', value: 'LOST' },
  { label: 'Archived', value: 'ARCHIVED' }
];

const statusOptions = computed(() =>
  props.lead ? [...ACTIVE_STATUS_OPTIONS, ...CLOSED_STATUS_OPTIONS] : ACTIVE_STATUS_OPTIONS
);

function fillFromLead(newLead) {
    Object.assign(form, {
      firstName: newLead.firstName || '',
      lastName: newLead.lastName || '',
      email: newLead.email || '',
      phone: newLead.phone || '',
      company: newLead.company || '',
      subject: newLead.subject || '',
      urgency: newLead.urgency || 'NORMAL',
      linkedCustomerId: newLead.linkedCustomerId || '',
      parentLeadId: newLead.parentLeadId || '',
      brandId: newLead.brandId || newLead.brand?.id || '',
      brandName: newLead.brand?.name || '',
      industry: newLead.industry || '',
      city: newLead.city || '',
      country: newLead.country || '',
      source: newLead.source || 'MANUAL',
      status: newLead.status || 'NEW',
      nextFollowUpDate: leadDate(newLead.nextFollowUpDate),
      closureReason: newLead.closureReason || '',
      score: newLead.score || 0,
      notes: newLead.notes || ''
    });
}

watch(() => props.lead, (newLead) => {
  if (newLead) fillFromLead(newLead);
  else resetNewForm();
}, { immediate: true });


const handleSubmit = async () => {
  error.value = null;

  if (!form.company || !form.company.trim()) {
    error.value = 'Lead Name is required.';
    return;
  }
  if (!form.phone || !form.phone.trim()) {
    error.value = 'Phone / WhatsApp is required.';
    return;
  }

  loading.value = true;

  try {
    const payload = {
      ...form,
      subject: form.subject?.trim() || null,
      nextFollowUpDate: form.status === 'FOLLOW_UP' ? form.nextFollowUpDate : null,
      closureReason: ['LOST', 'ARCHIVED'].includes(form.status) ? form.closureReason : null
    };
    delete payload.linkedCustomerId;
    delete payload.parentLeadId;
    delete payload.assignedToId;
    let savedRecord = null;
    if (props.lead) {
      savedRecord = await leadsStore.updateLead(props.lead.id, { ...payload, expectedRevision: props.lead.revision });
      toast.showSuccess('Lead updated successfully');
    } else {
      if (form.linkedCustomerId) payload.linkedCustomerId = form.linkedCustomerId;
      if (form.parentLeadId) payload.parentLeadId = form.parentLeadId;
      if (canAssign.value && form.assignedToId) payload.assignedToId = assigneeValue(form.assignedToId);
      form.branchId = branchesStore.activeBranchId || undefined;
      savedRecord = await leadsStore.createLead({ ...payload, branchId: form.branchId });
      toast.showSuccess('Lead created successfully');
    }

    emit('saved', savedRecord);
    emit('update:modelValue', false);
  } catch (err) {
    const errData = err.data || err.response?._data;
    if (errData?.errors && Array.isArray(errData.errors) && errData.errors.length > 0) {
      error.value = errData.errors.map(e => e.msg || e.message).filter(Boolean).join(', ');
    } else {
      error.value = errData?.message || err.message || 'There was an issue saving the lead.';
    }
  } finally {
    loading.value = false;
  }
};
</script>

