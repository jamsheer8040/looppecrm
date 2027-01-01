<template>
  <UiModal
    :model-value="modelValue"
    @update:modelValue="$emit('update:modelValue', $event)"
    :title="displayTitle"
    size="lg"
    class="max-w-full"
  >
    <form @submit.prevent="handleSubmit" class="space-y-6">


      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="md:col-span-2">
          <UiInput
            v-model="form.title"
            label="Deal Title"
            placeholder="e.g. 50 Enterprise Licenses for Tech Co"
            required
            :disabled="loading"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="space-y-1.5">
          <label class="block text-xs font-bold text-crm-text">Associated Lead / Customer <span class="text-rose-500">*</span></label>
          <div v-if="deal || lead" class="px-3.5 py-2.5 rounded-xl bg-crm-raised/60 border border-crm-border text-sm font-medium text-crm-text truncate">
            {{ selectedLeadSummary?.label || deal?.lead?.company || lead?.company || 'Linked Lead' }}
          </div>
          <div v-else ref="leadDropdownRef" class="relative">
            <div class="relative flex items-center">
              <Search class="absolute left-3 w-4 h-4 text-crm-muted pointer-events-none" />
              <input
                v-model="leadQuery"
                type="text"
                placeholder="Search lead or customer..."
                :disabled="loading"
                class="w-full bg-white border border-crm-border rounded-xl pl-9 pr-8 py-2.5 text-sm text-crm-text focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all"
                data-deal-lead-search
                @focus="leadDropdownOpen = true"
                @input="onLeadSearchInput"
                @keydown.escape="leadDropdownOpen = false"
              />
              <button
                v-if="leadQuery || form.leadId"
                type="button"
                class="absolute right-2.5 p-0.5 rounded text-crm-muted hover:text-crm-text"
                title="Clear selection"
                @click="clearLeadSelection"
              >
                <X class="w-4 h-4" />
              </button>
              <button
                v-else
                type="button"
                class="absolute right-2.5 p-0.5 rounded text-crm-muted hover:text-crm-text"
                title="Show leads"
                @click="leadDropdownOpen = !leadDropdownOpen"
              >
                <ChevronDown class="w-4 h-4 transition-transform" :class="leadDropdownOpen ? 'rotate-180' : ''" />
              </button>
            </div>

            <div
              v-if="leadDropdownOpen"
              class="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-crm-border rounded-xl shadow-lg py-1 text-xs"
            >
              <div v-if="leadSearching" class="px-3 py-2.5 text-crm-muted">Searching...</div>
              <template v-else-if="filteredLeadOptions.length">
                <button
                  v-for="opt in filteredLeadOptions"
                  :key="opt.value + opt.badge"
                  type="button"
                  class="w-full text-left px-3 py-2 hover:bg-crm-raised flex items-center justify-between gap-2 transition-colors"
                  :class="form.leadId === opt.value ? 'bg-indigo-50/70 text-crm-accent font-bold' : 'text-crm-text'"
                  @click="selectLeadOption(opt)"
                >
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0"
                        :class="opt.badge === 'Customer' ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'"
                      >
                        {{ opt.badge }}
                      </span>
                      <span class="truncate">{{ opt.label }}</span>
                    </div>
                    <p v-if="opt.meta" class="text-[11px] text-crm-muted truncate mt-0.5">{{ opt.meta }}</p>
                  </div>
                  <Check v-if="form.leadId === opt.value" class="w-3.5 h-3.5 shrink-0 text-crm-accent" />
                </button>
              </template>
              <div v-else class="px-3 py-2.5 flex items-center justify-between gap-2">
                <span class="text-crm-muted italic">No matching lead or customer found.</span>
                <button
                  v-if="hasUnmatchedLeadQuery"
                  type="button"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white font-bold transition-colors shrink-0 cursor-pointer"
                  data-deal-inline-new-lead
                  @click.stop="openInlineNewLead"
                >
                  <Plus class="w-3.5 h-3.5" />
                  <span>{{ inlineNewLeadButtonText }}</span>
                </button>
              </div>
            </div>
          </div>
          <!-- Auto-fetched Lead / Customer Details Preview -->
          <div v-if="selectedLeadSummary" class="px-3 py-2 rounded-lg bg-emerald-50/60 border border-emerald-200/80 text-[11px] text-crm-text-secondary">
            <span class="font-bold text-emerald-800">{{ selectedLeadSummary.company || selectedLeadSummary.label }}</span>
            <span v-if="selectedLeadSummary.meta"> · {{ selectedLeadSummary.meta }}</span>
          </div>
        </div>
        <UiSelect
          v-model="form.stageId"
          label="Pipeline Stage"
          :options="stageOptions"
          required
          :disabled="loading"
        />
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <UiInput
          v-model.number="form.value"
          :label="`Value (${currency})`"
          type="number"
          step="any"
          min="0"
          placeholder="0.00"
          required
          :disabled="loading"
        />
        
        <UiInput
          v-model.number="form.probability"
          label="Probability (%)"
          type="number"
          min="0"
          max="100"
          :disabled="loading"
        />

        <UiInput
          v-model="form.expectedCloseDate"
          label="Expected Close"
          type="date"
          :disabled="loading"
          required
          max="2099-12-31"
        />
      </div>

      <UiSelect v-if="!deal && assignees.isManager.value" v-model="ownerId" label="Deal Owner" :options="withOwner(assignees.options.value, usual)" :disabled="loading" data-deal-owner />

      <div class="space-y-1">
        <label class="text-xs font-bold text-crm-text">Notes & Strategy</label>
        <textarea
          v-model="form.notes"
          class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all min-h-[140px]"
          placeholder="What's the plan to win this deal?"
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
        {{ deal ? 'Save Changes' : 'Create Deal' }}
      </UiButton>
    </template>
  </UiModal>

  <LeadsLeadFormModal
    v-model="showInlineLeadModal"
    :initial-name="inlineLeadSeed"
    @saved="onInlineLeadSaved"
  />
</template>

<script setup>
import { onMounted, onUnmounted } from 'vue';
import { Search, X, ChevronDown, Check, Plus } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  deal: {
    type: Object,
    default: null
  },
  lead: {
    type: Object,
    default: null
  },
  initialTitle: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:modelValue', 'saved']);
const dealsStore = useDealsStore();
const leadsStore = useLeadsStore();
const authStore = useAuthStore();
const branchesStore = useBranchesStore();
const toast = useToast();
const api = useApi();

const assignees = useAssignees();
const ownerId = ref(''); const usual = ref(null); // '' = the customer's owner
const loading = ref(false);
const error = ref(null);
const leadsList = ref([]);
const customersList = ref([]);
const matchPool = ref([]);
const leadQuery = ref('');
const leadDropdownOpen = ref(false);
const leadSearching = ref(false);
const leadDropdownRef = ref(null);
const showInlineLeadModal = ref(false);
const inlineLeadSeed = ref('');
let leadSearchTimer = null;

const form = reactive({
  branchId: '',
  title: '',
  leadId: '',
  stageId: '',
  value: 0,
  probability: 0,
  expectedCloseDate: '',
  notes: ''
});

const branchOptions = computed(() => {
  return branchesStore.branches.map(b => ({
    label: `${b.name} (${b.code})`,
    value: b.id
  }));
});

const stageOptions = computed(() => {
  return dealsStore.stages.map(s => ({
    label: `${s.name} (${s.probability}%)`,
    value: s.id
  }));
});

const allLeadOptions = computed(() => {
  const byLeadId = new Map();
  const addOpt = (value, badge, label, meta, raw) => {
    if (!value || byLeadId.has(value)) return;
    byLeadId.set(value, { value, badge, label, meta, searchText: `${label} ${meta}`.toLowerCase(), raw });
  };
  for (const c of customersList.value) {
    if (!c.leadId) continue;
    const label = c.company && c.name && c.name.toLowerCase() !== c.company.toLowerCase() ? `${c.company} · ${c.name}` : (c.name || c.company);
    const meta = [c.phone, c.email].filter(Boolean).join(' · ');
    addOpt(c.leadId, 'Customer', label, meta, c);
  }
  for (const l of [...matchPool.value, ...leadsList.value]) {
    const person = [l.firstName, l.lastName].filter(Boolean).join(' ').trim();
    const label = [l.company || 'Private', person && person.toLowerCase() !== (l.company || '').toLowerCase() ? person : ''].filter(Boolean).join(' · ');
    const meta = [l.phone, l.email].filter(Boolean).join(' · ');
    addOpt(l.id, l.type === 'CUSTOMER' ? 'Customer' : 'Lead', label, meta, l);
  }
  return Array.from(byLeadId.values());
});

const selectedLeadSummary = computed(() => {
  if (!form.leadId) return null;
  const opt = allLeadOptions.value.find(o => o.value === form.leadId);
  if (opt) return { ...opt, company: opt.raw?.company || opt.raw?.name || opt.label };
  const src = props.lead || props.deal?.lead;
  if (src && src.id === form.leadId) {
    return {
      value: src.id,
      label: src.company || [src.firstName, src.lastName].filter(Boolean).join(' '),
      company: src.company,
      meta: [src.phone, src.email].filter(Boolean).join(' · ')
    };
  }
  return null;
});

// A deal is in the currency of its lead's branch.
const currency = computed(() => useCurrencyStore().codeFor(props.deal?.branchId || selectedLeadSummary.value?.raw?.branchId || props.lead?.branchId));

const filteredLeadOptions = computed(() => {
  const q = leadQuery.value.trim().toLowerCase();
  const sel = selectedLeadSummary.value;
  if (!q || (sel && leadQuery.value.trim() === sel.label)) return allLeadOptions.value;
  return allLeadOptions.value.filter(opt => opt.searchText.includes(q));
});

const hasUnmatchedLeadQuery = computed(() => {
  const q = leadQuery.value.trim();
  const sel = selectedLeadSummary.value;
  return Boolean(q) && !(sel && q === sel.label);
});

const inlineNewLeadButtonText = computed(() => {
  const q = leadQuery.value.trim();
  return q ? `New Lead "${q.slice(0, 20)}${q.length > 20 ? '…' : ''}"` : 'New Lead';
});

function selectLeadOption(opt) {
  form.leadId = opt.value;
  leadQuery.value = opt.label;
  leadDropdownOpen.value = false;
}

function clearLeadSelection() {
  form.leadId = '';
  leadQuery.value = '';
  leadDropdownOpen.value = true;
}

function onLeadSearchInput() {
  leadDropdownOpen.value = true;
  if (selectedLeadSummary.value && leadQuery.value.trim() !== selectedLeadSummary.value.label) {
    form.leadId = '';
  }
  clearTimeout(leadSearchTimer);
  const q = leadQuery.value.trim();
  if (q.length >= 2) {
    leadSearchTimer = setTimeout(async () => {
      leadSearching.value = true;
      try {
        const res = await api.get('/leads/matches', { q, branchId: branchesStore.activeBranchId || undefined });
        const normalized = [
          ...(res?.customers || []).filter(c => c.leadId).map(c => ({ ...c, id: c.leadId, type: 'CUSTOMER' })),
          ...(res?.leads || []).map(l => ({ ...l, type: 'LEAD' }))
        ];
        matchPool.value = normalized;
      } catch { /* ignore */ }
      finally { leadSearching.value = false; }
    }, 200);
  }
}

function openInlineNewLead() {
  inlineLeadSeed.value = leadQuery.value.trim();
  leadDropdownOpen.value = false;
  showInlineLeadModal.value = true;
}

function onInlineLeadSaved(savedLead) {
  if (!savedLead?.id) {
    refreshLeadOptions();
    return;
  }
  leadsList.value = [savedLead, ...leadsList.value.filter(l => l.id !== savedLead.id)];
  const person = [savedLead.firstName, savedLead.lastName].filter(Boolean).join(' ').trim();
  const label = [savedLead.company || 'Private', person && person.toLowerCase() !== (savedLead.company || '').toLowerCase() ? person : ''].filter(Boolean).join(' · ');
  form.leadId = savedLead.id;
  leadQuery.value = label;
  if (!form.title.trim()) {
    form.title = `${savedLead.company || person || 'Customer'} - Deal`;
  }
}

const refreshLeadOptions = async () => {
  try {
    const [leadRes, custRes] = await Promise.allSettled([
      api.get('/leads', { limit: 100, active: 'true' }), // lost and archived leads cannot become deals
      api.get('/customers', { limit: 100 })
    ]);
    if (leadRes.status === 'fulfilled') {
      const r = leadRes.value;
      leadsList.value = Array.isArray(r) ? r : (r?.data || []);
    }
    if (custRes.status === 'fulfilled') {
      const c = custRes.value;
      customersList.value = Array.isArray(c) ? c : (c?.data || []);
    }
  } catch (err) {
    console.error('Failed to fetch leads:', err);
  }
};

function handleLeadDropdownOutside(e) {
  if (leadDropdownRef.value && !leadDropdownRef.value.contains(e.target)) {
    leadDropdownOpen.value = false;
  }
}

const displayTitle = computed(() => {
  if (props.deal) return 'Edit Deal';
  if (props.lead) return 'Convert Lead to Deal';
  return 'New Deal';
});

onMounted(async () => {
  // Ensure stages are loaded
  if (dealsStore.stages.length === 0) {
    await dealsStore.fetchStages();
  }
  
  if (authStore.isSuperAdmin && branchesStore.branches.length === 0) {
    await branchesStore.fetchBranches();
  }
  
  document.addEventListener('click', handleLeadDropdownOutside);
  // Fetch leads for the dropdown
  await refreshLeadOptions();
});

onUnmounted(() => {
  document.removeEventListener('click', handleLeadDropdownOutside);
});

// Primary form initialization
watch(() => props.modelValue, (isOpen) => {
  if (!isOpen) return;
  leadDropdownOpen.value = false;
  error.value = null;
  refreshLeadOptions();
  ownerId.value = '';
  if (!props.deal && assignees.isManager.value) assignees.load();

  if (props.deal) {
    Object.assign(form, {
      title: props.deal.title || '',
      leadId: props.deal.leadId || '',
      stageId: props.deal.stageId || '',
      value: Number(props.deal.value) || 0,
      probability: props.deal.probability || 0,
      expectedCloseDate: props.deal.expectedCloseDate ? props.deal.expectedCloseDate.split('T')[0] : '',
      notes: props.deal.notes || ''
    });
  } else if (props.lead) {
    // Lead Conversion scenario - preselect Discovery stage by default
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 30);

    const discoveryStage = dealsStore.stages.find(s => s.name.toLowerCase().includes('discovery')) || dealsStore.stages[0];
    
    Object.assign(form, {
      title: props.lead.company 
        ? `${props.lead.company} - Deal` 
        : `${props.lead.firstName || ''} ${props.lead.lastName || 'Lead'}`.trim() + ' - Deal',
      leadId: props.lead.id,
      stageId: discoveryStage?.id || '',
      value: 0,
      probability: discoveryStage?.probability || 10,
      expectedCloseDate: defaultDate.toISOString().split('T')[0],
      notes: ''
    });
  } else {
    // Generic New Deal reset - preselect Discovery stage by default
    const discoveryStage = dealsStore.stages.find(s => s.name.toLowerCase().includes('discovery')) || dealsStore.stages[0];
    leadQuery.value = '';
    matchPool.value = [];
    Object.assign(form, {
      title: props.initialTitle || '',
      leadId: '',
      stageId: discoveryStage?.id || '',
      value: 0,
      probability: discoveryStage?.probability || 10,
      expectedCloseDate: '',
      notes: ''
    });
  }

}, { immediate: true });

watch(() => [props.modelValue, form.leadId], async ([open, leadId]) => {
  usual.value = null;
  if (!open || props.deal || !leadId || !assignees.isManager.value) return;
  const owner = await api.get('/quotes/default-owner', { leadId }).catch(() => null);
  if (form.leadId === leadId) usual.value = owner;
}, { immediate: true });

// Auto-update probability when stage changes in creation
watch(() => form.stageId, (newStageId) => {
  if (!props.deal && newStageId) {
    const stage = dealsStore.stages.find(s => s.id === newStageId);
    if (stage) form.probability = stage.probability;
  }
});

const handleSubmit = async () => {
  if (loading.value) return;
  
  loading.value = true;
  error.value = null;

  try {
    if (!form.leadId) {
      error.value = 'Please select or create an Associated Lead.';
      loading.value = false;
      return;
    }
    if (!form.expectedCloseDate) {
      error.value = 'Please select an expected close date.';
      loading.value = false;
      return;
    }

    const payload = { ...form };
    if (!props.deal && assignees.isManager.value) payload.ownerId = assigneeValue(ownerId.value);
    if (!payload.branchId && branchesStore.activeBranchId) {
      payload.branchId = branchesStore.activeBranchId;
    }
    payload.expectedCloseDate = new Date(payload.expectedCloseDate).toISOString();


    let savedRecord = null;
    if (props.deal) {
      savedRecord = await dealsStore.updateDeal(props.deal.id, payload);
      toast.showSuccess('Deal updated successfully');
    } else if (props.lead) {
      // Use the conversion endpoint
      savedRecord = await api.post(`/convert/lead/${props.lead.id}`, payload);
      toast.showSuccess('Lead successfully converted to Deal');
    } else {
      savedRecord = await dealsStore.createDeal(payload);
      toast.showSuccess('Deal created successfully');
    }
    emit('saved', savedRecord);
    emit('update:modelValue', false);
  } catch (err) {
    console.error('Save failed:', err);
    error.value = err.data?.message || 'There was an issue saving the deal. Please check all fields.';
  } finally {
    loading.value = false;
  }
};
</script>
