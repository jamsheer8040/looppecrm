<template>
  <UiModal :model-value="modelValue" :title="contract ? `Edit ${contract.contractNumber}` : 'New AMC Contract'" size="xl" @update:model-value="$emit('update:modelValue', $event)">
    <form class="space-y-6" data-contract-form @submit.prevent>
      <p v-if="active" class="text-xs rounded-lg bg-amber-50 text-amber-800 p-3">This contract is active: the period, entitlement, SLA and value are fixed. Renew the contract to change them.</p>

      <!-- Customer -->
      <section class="space-y-3">
        <div v-if="contract || lockedCustomer" class="rounded-lg bg-crm-raised p-3 text-sm"><span class="text-crm-muted">Customer:</span> <span class="font-semibold">{{ contract?.customer?.name || lockedCustomer?.label }}</span></div>
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <UiInput v-model="customerSearch" label="Search customer" placeholder="Name or phone…" @update:model-value="findCustomers" />
          <UiSelect v-model="form.customerId" label="Customer" placeholder="Choose a customer" :options="customers" @update:model-value="customerChanged" />
        </div>
        <UiInput v-model="form.title" label="Contract title" maxlength="200" placeholder="e.g. CCTV and access control AMC" />
      </section>

      <!-- Period & entitlement -->
      <section class="space-y-3">
        <h4 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Period and entitlement</h4>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <UiInput v-model="form.startDate" type="date" label="Start date" :disabled="active" />
          <UiInput v-model="form.endDate" type="date" label="End date" :disabled="active" />
          <UiSelect v-model="form.coverage" label="Coverage" :options="COVERAGE" :disabled="active" />
        </div>
        <!-- Remote & Onsite Support Allowances -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="rounded-xl border border-crm-border bg-crm-raised/30 p-3 space-y-2">
            <p class="text-xs font-bold text-crm-text">Remote Calls</p>
            <div class="flex items-center gap-2">
              <UiSelect v-model="form.remoteCallUnit" class="flex-1" aria-label="Remote call limit type" :disabled="active" :options="CALL_UNITS" data-remote-call-unit />
              <input
                v-if="form.remoteCallUnit !== 'UNLIMITED'"
                v-model="form.remoteCallsLimit"
                type="number"
                min="0"
                :step="form.remoteCallUnit === 'HOURS' ? '0.5' : '1'"
                :disabled="active"
                :placeholder="form.remoteCallUnit === 'HOURS' ? 'Hours' : 'Calls'"
                class="w-28 bg-white border border-crm-border rounded-lg px-2.5 py-2 text-xs font-semibold text-right tabular-nums"
                data-remote-calls-limit
              />
            </div>
          </div>

          <div class="rounded-xl border border-crm-border bg-crm-raised/30 p-3 space-y-2">
            <p class="text-xs font-bold text-crm-text">Onsite Calls</p>
            <div class="flex items-center gap-2">
              <UiSelect v-model="form.onsiteCallUnit" class="flex-1" aria-label="Onsite call limit type" :disabled="active" :options="CALL_UNITS" data-onsite-call-unit />
              <input
                v-if="form.onsiteCallUnit !== 'UNLIMITED'"
                v-model="form.onsiteCallsLimit"
                type="number"
                min="0"
                :step="form.onsiteCallUnit === 'HOURS' ? '0.5' : '1'"
                :disabled="active"
                :placeholder="form.onsiteCallUnit === 'HOURS' ? 'Hours' : 'Calls'"
                class="w-28 bg-white border border-crm-border rounded-lg px-2.5 py-2 text-xs font-semibold text-right tabular-nums"
                data-onsite-calls-limit
              />
            </div>
          </div>
        </div>

        <div v-if="contract?.callsAllowed != null" data-shared-limit>
          <UiInput v-model="form.callsAllowed" type="number" min="0" step="1" label="Total call limit (remote and onsite together)" :disabled="active" />
          <p class="text-xs text-crm-muted mt-1">Applies to whichever of remote or onsite is set to Unlimited above. Clear it to remove this limit.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <UiInput v-model="form.ppmVisits" type="number" min="0" max="52" label="Preventive visits in the period" :disabled="active" />
          <UiInput v-model="form.extraCallRate" type="number" min="0" step="any" :label="`Extra call rate (${currency}, beyond allowance)`" :disabled="active" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <UiInput v-model="form.contractValue" type="number" min="0" step="any" :label="`Contract value (${currency})`" :disabled="active" />
          <UiSelect v-model="form.billingPlan" label="Billing" :options="BILLING" :disabled="active" />
          <UiInput v-model="form.paymentStatus" label="Payment status" placeholder="e.g. Paid, Q1 invoiced" />
        </div>
      </section>

      <!-- SLA & hours -->
      <section class="space-y-3">
        <label class="inline-flex items-center gap-2 text-sm cursor-pointer"><input v-model="customSla" type="checkbox" class="w-4 h-4 shrink-0 rounded border-crm-border text-indigo-600 focus:ring-indigo-500" :disabled="active" /> <span>Contract has its own response / resolution times</span></label>
        <div v-if="customSla" class="overflow-x-auto">
          <table class="w-full text-sm min-w-[520px]">
            <thead><tr class="text-left text-xs text-crm-muted"><th class="py-1">Priority</th><th>Response (hours)</th><th>Resolution (hours)</th><th>24×7</th></tr></thead>
            <tbody>
              <tr v-for="p in PRIORITIES" :key="p.value" class="border-t border-crm-border/60">
                <td class="py-1.5 font-semibold" :class="p.cls">{{ p.label }}</td>
                <td><input v-model.number="sla[p.value].response" type="number" min="0.25" step="0.25" class="w-24 border border-crm-border rounded-lg px-2 py-1" :disabled="active" /></td>
                <td><input v-model.number="sla[p.value].resolution" type="number" min="0.25" step="0.25" class="w-24 border border-crm-border rounded-lg px-2 py-1" :disabled="active" /></td>
                <td><input v-model="sla[p.value].allHours" type="checkbox" class="w-4 h-4 shrink-0" :disabled="active" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <label class="inline-flex items-center gap-2 text-sm cursor-pointer"><input v-model="customHours" type="checkbox" class="w-4 h-4 shrink-0 rounded border-crm-border text-indigo-600 focus:ring-indigo-500" :disabled="active" /> <span>Contract has its own coverage hours</span></label>
        <div v-if="customHours" class="space-y-2">
          <div class="flex flex-wrap gap-2">
            <label v-for="(d, i) in DAYS" :key="d" class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border cursor-pointer" :class="hours.days.includes(i) ? 'border-crm-accent bg-indigo-50/60' : 'border-crm-border'">
              <input type="checkbox" class="w-3.5 h-3.5 shrink-0" :checked="hours.days.includes(i)" :disabled="active" @change="toggleDay(i)" /> {{ d }}
            </label>
          </div>
          <div class="flex gap-3"><UiInput v-model="hours.start" type="time" label="From" class="w-32" :disabled="active" /><UiInput v-model="hours.end" type="time" label="To" class="w-32" :disabled="active" /></div>
        </div>
      </section>

      <!-- People & site -->
      <section class="space-y-3">
        <h4 class="text-xs font-bold uppercase tracking-wider text-crm-muted">People and site</h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <UiSelect v-if="assignees.isManager.value" v-model="form.ownerId" data-contract-owner label="Account owner" placeholder="Choose a person" :options="ownerOptions" />
          <UiSelect v-model="form.defaultEngineerId" label="Default engineer" placeholder="None (use auto-assign)" :options="people" />
        </div>
        <UiInput v-model="form.siteAddress" label="Site address" placeholder="Defaults to the customer's address" />
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <UiInput v-model="form.siteContactName" label="Site contact" />
          <UiInput v-model="form.siteContactPhone" label="Site contact phone" />
          <UiInput v-model="form.invoiceRef" label="Invoice reference" />
        </div>
      </section>

      <!-- Assets -->
      <section class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Covered equipment</h4>
          <div class="flex gap-2">
            <UiButton v-if="form.customerId || contract" size="xs" variant="secondary" :loading="importing" @click="importFromOrders">Add from sales orders</UiButton>
            <UiButton size="xs" variant="secondary" @click="assets.push(blankAsset())">Add row</UiButton>
          </div>
        </div>
        <p v-if="!assets.length" class="text-xs text-crm-muted">No equipment listed yet.</p>
        <div v-for="(a, i) in assets" :key="i" class="grid grid-cols-12 gap-2 items-end" data-asset-row>
          <UiInput v-model="a.description" label="Description" class="col-span-12 sm:col-span-4" />
          <UiInput v-model="a.quantity" type="number" min="1" label="Qty" class="col-span-3 sm:col-span-1" />
          <UiInput v-model="a.serialNumber" label="Serial no." class="col-span-9 sm:col-span-3" />
          <UiInput v-model="a.location" label="Location" class="col-span-10 sm:col-span-3" />
          <button type="button" class="col-span-2 sm:col-span-1 text-crm-muted hover:text-crm-danger pb-2" aria-label="Remove row" @click="assets.splice(i, 1)">✕</button>
        </div>
      </section>

      <div>
        <label class="text-sm text-crm-text-secondary">Terms (one per line, printed on the contract)</label>
        <textarea v-model="form.terms" rows="4" maxlength="20000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" />
      </div>
      <div>
        <label class="text-sm text-crm-text-secondary">Internal notes</label>
        <textarea v-model="form.notes" rows="2" maxlength="5000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" />
      </div>
      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
    </form>
    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton :loading="saving" data-save-contract @click="save">{{ contract ? 'Save changes' : 'Save as draft' }}</UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { COVERAGE, BILLING, dateInput } from '~/utils/contracts';
import { PRIORITIES } from '~/utils/tickets';

const props = defineProps({ modelValue: Boolean, contract: { type: Object, default: null }, lockedCustomer: { type: Object, default: null } });
const emit = defineEmits(['update:modelValue', 'saved']);
const api = useApi();
const CALL_UNITS = [{ label: 'Unlimited', value: 'UNLIMITED' }, { label: 'Limited Calls', value: 'CALLS' }, { label: 'Limited Hours', value: 'HOURS' }];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const currency = computed(() => useCurrencyStore().codeFor(props.contract?.branchId || props.lockedCustomer?.branchId || customers.value.find(c => c.value === form.customerId)?.branchId));
const active = computed(() => props.contract?.status === 'ACTIVE');

const blank = () => ({ customerId: '', title: '', startDate: '', endDate: '', coverage: 'COMPREHENSIVE', callsAllowed: '', remoteCallUnit: 'UNLIMITED', remoteCallsLimit: '', onsiteCallUnit: 'UNLIMITED', onsiteCallsLimit: '', ppmVisits: 4, extraCallRate: '', contractValue: '', billingPlan: 'ONE_TIME',
  paymentStatus: '', ownerId: '', defaultEngineerId: '', siteAddress: '', siteContactName: '', siteContactPhone: '', invoiceRef: '', terms: '', notes: '' });
const blankAsset = () => ({ description: '', quantity: 1, serialNumber: '', location: '', productId: null, salesOrderId: null });
const form = reactive(blank()); const assets = ref([]);
const customSla = ref(false); const customHours = ref(false);
const sla = reactive({}); const hours = reactive({ days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' });
const people = ref([]); const me = useAuthStore().user;
const assignees = useAssignees(); const usual = ref(null); // the customer's owner
const ownerOptions = computed(() => (props.contract ? o => o : o => withOwner(o, usual.value))([{ label: `Me (${me?.name || 'myself'})`, value: me?.id }, { label: 'Unassigned', value: UNASSIGNED }, ...people.value.filter(p => p.value !== me?.id)]));
watch(() => [form.customerId, props.modelValue], async ([customerId, open]) => {
  usual.value = null;
  if (!customerId || !open || props.contract || !assignees.isManager.value) return;
  const owner = await api.get('/quotes/default-owner', { customerId }).catch(() => null);
  if (form.customerId === customerId) usual.value = owner;
});
 const customers = ref([]); const customerSearch = ref('');
const saving = ref(false); const error = ref(''); const importing = ref(false);

watch(() => props.modelValue, async open => {
  if (!open) return;
  error.value = '';
  const c = props.contract;
  Object.assign(form, blank());
  const settings = await api.get('/tickets/settings').catch(() => null);
  for (const p of PRIORITIES) {
    const s = c?.sla?.[p.value] || settings?.sla?.[p.value] || { response: 60, resolution: 480 };
    sla[p.value] = { response: s.response / 60, resolution: s.resolution / 60, allHours: !!s.allHours };
  }
  Object.assign(hours, c?.coverageHours || settings?.businessHours || { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' });
  customSla.value = !!c?.sla; customHours.value = !!c?.coverageHours;
  if (c) {
    Object.assign(form, { title: c.title, startDate: dateInput(c.startDate), endDate: dateInput(c.endDate), coverage: c.coverage, callsAllowed: c.callsAllowed ?? '',
      remoteCallUnit: c.remoteCallUnit || 'UNLIMITED', remoteCallsLimit: c.remoteCallsLimit ?? '',
      onsiteCallUnit: c.onsiteCallUnit || 'UNLIMITED', onsiteCallsLimit: c.onsiteCallsLimit ?? '',
      ppmVisits: c.ppmVisits,
      extraCallRate: c.extraCallRate ?? '', contractValue: c.contractValue, billingPlan: c.billingPlan, paymentStatus: c.paymentStatus || '', ownerId: c.ownerId || UNASSIGNED, defaultEngineerId: c.defaultEngineerId || '',
      siteAddress: c.siteAddress || '', siteContactName: c.siteContactName || '', siteContactPhone: c.siteContactPhone || '', invoiceRef: c.invoiceRef || '', terms: c.terms || '', notes: c.notes || '' });
    assets.value = c.assets.map(a => ({ id: a.id, description: a.description, quantity: a.quantity, serialNumber: a.serialNumber || '', location: a.location || '', productId: a.productId, salesOrderId: a.salesOrderId }));
  } else {
    assets.value = [];
    const today = new Date(Date.now() + 4 * 3600000);
    form.startDate = today.toISOString().slice(0, 10);
    const end = new Date(today); end.setUTCFullYear(end.getUTCFullYear() + 1); end.setUTCDate(end.getUTCDate() - 1);
    form.endDate = end.toISOString().slice(0, 10);
    if (props.lockedCustomer) { form.customerId = props.lockedCustomer.id; customerChanged(); }
    else findCustomers();
  }
  try { people.value = (await api.get('/tickets/assignees')).map(u => ({ label: `${u.name} · ${u.role.toLowerCase()}`, value: u.id })); } catch { people.value = []; }
});

const list = r => Array.isArray(r) ? r : (r?.items || r?.data || []);
let timer;
function findCustomers() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try { customers.value = list(await api.get('/customers', { search: customerSearch.value || undefined, limit: 20 })).map(c => ({ label: [c.name, c.phone].filter(Boolean).join(' · '), value: c.id, branchId: c.branchId })); }
    catch { customers.value = []; }
  }, 250);
}
function customerChanged() { if (!form.title && form.customerId) form.title = 'Annual Maintenance Contract'; }
function toggleDay(i) { hours.days = hours.days.includes(i) ? hours.days.filter(d => d !== i) : [...hours.days, i].sort(); }

// Fills the equipment list from the items on the customer's sales orders.
async function importFromOrders() {
  importing.value = true;
  try {
    const customerId = props.contract?.customerId || form.customerId;
    const orders = list(await api.get('/orders', { customerId, limit: 50 })).filter(o => !o.customerId || o.customerId === customerId);
    for (const o of orders) {
      const full = await api.get(`/orders/${o.id}`);
      for (const item of full.items || []) {
        const description = (item.productName || 'Item').slice(0, 300);
        if (assets.value.some(x => x.salesOrderId === o.id && x.description === description)) continue;
        assets.value.push({ description, quantity: Math.max(1, Math.round(Number(item.quantity) || 1)), serialNumber: '', location: '', productId: null, salesOrderId: o.id });
      }
    }
    if (!orders.length) error.value = 'This customer has no sales orders to import from.';
  } catch { error.value = 'Could not load the customer\'s sales orders.'; }
  finally { importing.value = false; }
}

function payload() {
  const num = v => v === '' || v == null ? null : Number(v);
  const body = { title: form.title, siteAddress: form.siteAddress || null, siteContactName: form.siteContactName || null, siteContactPhone: form.siteContactPhone || null,
    terms: form.terms || null, notes: form.notes || null, paymentStatus: form.paymentStatus || null, invoiceRef: form.invoiceRef || null,
    defaultEngineerId: form.defaultEngineerId || null,
    assets: assets.value.filter(a => a.description.trim()).map(a => ({ ...(a.id ? { id: a.id } : {}), description: a.description, quantity: Number(a.quantity) || 1, serialNumber: a.serialNumber || null, location: a.location || null, productId: a.productId || null, salesOrderId: a.salesOrderId || null })) };
  body.ownerId = assigneeValue(form.ownerId);
  if (!active.value) Object.assign(body, {
    startDate: form.startDate, endDate: form.endDate, coverage: form.coverage, callsAllowed: num(form.callsAllowed),
    remoteCallUnit: form.remoteCallUnit, remoteCallsLimit: form.remoteCallUnit === 'UNLIMITED' ? null : num(form.remoteCallsLimit),
    onsiteCallUnit: form.onsiteCallUnit, onsiteCallsLimit: form.onsiteCallUnit === 'UNLIMITED' ? null : num(form.onsiteCallsLimit),
    ppmVisits: Number(form.ppmVisits) || 0,
    extraCallRate: num(form.extraCallRate), contractValue: num(form.contractValue) ?? 0, billingPlan: form.billingPlan,
    sla: customSla.value ? Object.fromEntries(PRIORITIES.map(p => [p.value, { response: Math.round(sla[p.value].response * 60), resolution: Math.round(sla[p.value].resolution * 60), allHours: !!sla[p.value].allHours }])) : null,
    coverageHours: customHours.value ? { days: hours.days, start: hours.start, end: hours.end } : null
  });
  return body;
}

async function save() {
  error.value = '';
  if (!props.contract && !form.customerId) { error.value = 'Choose the customer'; return; }
  saving.value = true;
  try {
    const body = payload();
    const saved = props.contract
      ? await api.patch(`/contracts/${props.contract.id}`, { ...body, expectedRevision: props.contract.revision })
      : await api.post('/contracts', { ...body, customerId: form.customerId });
    emit('saved', saved); emit('update:modelValue', false);
  } catch (err) { error.value = err.data?.message || 'Could not save the contract'; }
  finally { saving.value = false; }
}
</script>
