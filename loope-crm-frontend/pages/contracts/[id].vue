<template>
  <div class="space-y-5 pb-10" data-contract-detail>
    <div v-if="loading && !c" class="space-y-3"><UiSkeleton class="h-24 w-full" /><UiSkeleton class="h-64 w-full" /></div>
    <UiCard v-else-if="error && !c"><p class="py-8 text-center text-sm text-crm-danger">{{ error }} <NuxtLink to="/contracts" class="underline">Back to contracts</NuxtLink></p></UiCard>

    <template v-else-if="c">
      <!-- Header -->
      <div class="bg-white border border-crm-border rounded-2xl p-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <NuxtLink to="/contracts" class="text-xs text-crm-muted hover:underline">← AMC Contracts</NuxtLink>
            <div class="flex flex-wrap items-center gap-2 mt-1">
              <h1 class="text-xl font-bold text-crm-text">{{ c.contractNumber }}</h1>
              <span class="text-xs font-semibold px-2 py-1 rounded-full" :class="contractStatus(c.displayStatus).cls" data-contract-status>{{ contractStatus(c.displayStatus).label }}</span>
              <span class="text-xs text-crm-muted">{{ c.coverage === 'COMPREHENSIVE' ? 'Comprehensive' : 'Non-comprehensive' }}</span>
            </div>
            <p class="text-base text-crm-text mt-1">{{ c.title }}</p>
            <p class="text-xs text-crm-muted mt-1">
              <NuxtLink :to="`/customers/${c.customer.id}`" class="text-crm-accent hover:underline">{{ c.customer.name }}</NuxtLink>
              · {{ day(c.startDate) }} – {{ day(c.endDate) }}<span v-if="['ACTIVE', 'EXPIRING'].includes(c.displayStatus)"> · {{ c.daysLeft }} days left</span> · {{ c.branch?.name }}
            </p>
            <p v-if="c.renewedFrom" class="text-xs text-crm-muted mt-1">Renews <NuxtLink :to="`/contracts/${c.renewedFrom.id}`" class="underline">{{ c.renewedFrom.contractNumber }}</NuxtLink></p>
            <p v-if="c.renewedTo" class="text-xs text-crm-muted mt-1">Renewal: <NuxtLink :to="`/contracts/${c.renewedTo.id}`" class="underline">{{ c.renewedTo.contractNumber }}</NuxtLink> ({{ contractStatus(c.renewedTo.status).label.toLowerCase() }})</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UiFlag type="contract" :id="c.id" :label="`${c.contractNumber} · ${c.customer.name}`" />
            <TicketsCreateButton v-if="c.status === 'ACTIVE'" type="AMC_CALL" field="contractId" :id="c.id" :label="`${c.contractNumber} · ${c.customer.name}`" text="Log AMC Call" />
            <UiButton v-if="c.can.activate" size="sm" data-activate @click="activate">Activate</UiButton>
            <UiButton v-if="c.can.renew" size="sm" variant="secondary" data-renew @click="renew">Renew</UiButton>
            <UiButton v-if="c.can.edit" size="sm" variant="secondary" @click="showEdit = true">Edit</UiButton>
            <UiButton size="sm" variant="secondary" :loading="downloading === 'pdf'" @click="download('pdf')">Contract PDF</UiButton>
            <UiButton size="sm" variant="secondary" :loading="downloading === 'statement'" @click="download('statement')">Statement</UiButton>
            <UiButton v-if="c.can.cancel" size="sm" variant="ghost" @click="showCancel = true">Cancel</UiButton>
          </div>
        </div>
      </div>

      <!-- Utilisation -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-usage>
        <div class="bg-white border border-crm-border rounded-xl p-4">
          <p class="text-[10px] font-bold uppercase tracking-wider text-indigo-500">Remote calls</p>
          <template v-if="c.usage.remote">
            <p class="text-2xl font-black text-crm-text mt-1">
              {{ c.usage.remote.unit === 'UNLIMITED' ? c.usage.remote.callsUsed : `${c.usage.remote.used}${c.usage.remote.unit === 'HOURS' ? 'h' : ''} / ${c.usage.remote.allowed}${c.usage.remote.unit === 'HOURS' ? 'h' : ''}` }}
            </p>
            <p class="text-xs text-crm-muted">
              <template v-if="c.usage.remote.unit === 'UNLIMITED'">used · unlimited<span v-if="c.usage.remote.hoursUsed"> · {{ c.usage.remote.hoursUsed }}h logged</span></template>
              <template v-else>{{ c.usage.remote.remaining }}{{ c.usage.remote.unit === 'HOURS' ? 'h' : '' }} remaining<span v-if="c.usage.remote.open"> · {{ c.usage.remote.open }} open</span><span v-if="c.usage.remote.unit === 'SHARED'" class="block">One limit for remote and onsite · {{ c.usage.remote.callsUsed }} remote</span></template>
            </p>
            <div v-if="c.usage.remote.percent != null" class="h-2 bg-crm-raised rounded-full mt-3 overflow-hidden">
              <div class="h-full bg-indigo-500" :style="{ width: `${c.usage.remote.percent}%` }" />
            </div>
          </template>
          <p v-if="c.usage.callsBillable" class="text-xs text-amber-700 mt-2">{{ c.usage.callsBillable }} billable extra call{{ c.usage.callsBillable === 1 ? '' : 's' }}</p>
        </div>

        <div class="bg-white border border-crm-border rounded-xl p-4">
          <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Onsite calls</p>
          <template v-if="c.usage.onsite">
            <p class="text-2xl font-black text-crm-text mt-1">
              {{ c.usage.onsite.unit === 'UNLIMITED' ? c.usage.onsite.callsUsed : `${c.usage.onsite.used}${c.usage.onsite.unit === 'HOURS' ? 'h' : ''} / ${c.usage.onsite.allowed}${c.usage.onsite.unit === 'HOURS' ? 'h' : ''}` }}
            </p>
            <p class="text-xs text-crm-muted">
              <template v-if="c.usage.onsite.unit === 'UNLIMITED'">used · unlimited<span v-if="c.usage.onsite.hoursUsed"> · {{ c.usage.onsite.hoursUsed }}h logged</span></template>
              <template v-else>{{ c.usage.onsite.remaining }}{{ c.usage.onsite.unit === 'HOURS' ? 'h' : '' }} remaining<span v-if="c.usage.onsite.open"> · {{ c.usage.onsite.open }} open</span><span v-if="c.usage.onsite.unit === 'SHARED'" class="block">One limit for remote and onsite · {{ c.usage.onsite.callsUsed }} onsite</span></template>
            </p>
            <div v-if="c.usage.onsite.percent != null" class="h-2 bg-crm-raised rounded-full mt-3 overflow-hidden">
              <div class="h-full bg-emerald-500" :style="{ width: `${c.usage.onsite.percent}%` }" />
            </div>
          </template>
        </div>

        <div class="bg-white border border-crm-border rounded-xl p-4">
          <p class="text-[10px] font-bold uppercase tracking-wider text-crm-muted">Preventive visits</p>
          <p class="text-2xl font-black text-crm-text mt-1">{{ c.usage.ppmDone }} / {{ c.usage.ppmPlanned }}</p>
          <p class="text-xs" :class="c.usage.ppmOverdue ? 'text-rose-600' : 'text-crm-muted'">{{ c.usage.ppmOverdue ? `${c.usage.ppmOverdue} overdue` : `${c.usage.ppmUpcoming} upcoming` }}</p>
          <div v-if="c.usage.ppmPlanned" class="h-2 bg-crm-raised rounded-full mt-3 overflow-hidden flex">
            <div class="h-full bg-emerald-500" :style="{ width: `${pct(c.usage.ppmDone, c.usage.ppmPlanned)}%` }" />
            <div class="h-full bg-rose-400" :style="{ width: `${pct(c.usage.ppmOverdue, c.usage.ppmPlanned)}%` }" />
          </div>
        </div>
        <div class="bg-white border border-crm-border rounded-xl p-4">
          <p class="text-[10px] font-bold uppercase tracking-wider text-crm-muted">Contract value</p>
          <p class="text-2xl font-black text-crm-text mt-1">{{ formatCurrency(c.contractValue) }}</p>
          <p class="text-xs text-crm-muted">{{ billingLabel(c.billingPlan) }} billing<span v-if="c.paymentStatus"> · {{ c.paymentStatus }}</span></p>
          <p v-if="c.extraCallRate != null" class="text-xs text-crm-muted mt-1">Extra calls: {{ formatCurrency(c.extraCallRate) }} each</p>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <div class="xl:col-span-2 space-y-4">
          <!-- Schedule -->
          <UiCard v-if="c.schedule.length || c.ppmVisits" title="Preventive maintenance schedule">
            <p v-if="!c.schedule.length" class="text-sm text-crm-muted">{{ c.ppmVisits }} visits will be scheduled when the contract is activated.</p>
            <table v-else class="w-full text-sm" data-schedule>
              <thead><tr class="text-left text-xs text-crm-muted"><th class="py-1">Visit</th><th>Due</th><th>Ticket</th><th></th></tr></thead>
              <tbody>
                <tr v-for="v in c.schedule" :key="v.id" class="border-t border-crm-border/60">
                  <td class="py-2">{{ v.visitNo }}</td>
                  <td>
                    <input v-if="c.can.schedule && !v.doneAt && editingVisit === v.id" type="date" :value="dateInput(v.dueDate)" :min="dateInput(c.startDate)" :max="dateInput(c.endDate)" class="border border-crm-border rounded px-2 py-0.5 text-sm" @change="reschedule(v, $event.target.value)" />
                    <span v-else :class="!v.doneAt && dateInput(v.dueDate) < today ? 'text-rose-600' : ''">{{ day(v.dueDate) }}</span>
                    <button v-if="c.can.schedule && !v.doneAt && editingVisit !== v.id" type="button" class="ml-2 text-xs text-crm-accent hover:underline" @click="editingVisit = v.id">Move</button>
                  </td>
                  <td>
                    <NuxtLink v-if="v.ticket" :to="`/tickets/${v.ticket.id}`" class="text-crm-accent hover:underline">{{ v.ticket.ticketNumber }}</NuxtLink>
                    <span v-if="v.ticket" class="text-xs text-crm-muted"> · {{ statusMeta(v.ticket.status).label }}<span v-if="v.ticket.assignedTo"> · {{ v.ticket.assignedTo.name }}</span></span>
                    <span v-else class="text-xs text-crm-muted">Created automatically {{ leadDays }} days before</span>
                  </td>
                  <td class="text-right">
                    <span v-if="v.doneAt" class="text-xs font-semibold text-emerald-700">Done {{ day(v.doneAt) }}</span>
                    <UiButton v-else-if="!v.ticket && c.can.schedule" size="xs" variant="secondary" @click="visitTicket(v)">Create ticket now</UiButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </UiCard>

          <TicketsLinked field="contractId" :id="c.id" :label="c.contractNumber" />

          <UiCard title="Covered equipment">
            <p v-if="!c.assets.length" class="text-sm text-crm-muted">No equipment listed.</p>
            <table v-else class="w-full text-sm">
              <thead><tr class="text-left text-xs text-crm-muted"><th class="py-1">Description</th><th>Qty</th><th>Serial</th><th>Location</th><th>Order</th></tr></thead>
              <tbody>
                <tr v-for="a in c.assets" :key="a.id" class="border-t border-crm-border/60">
                  <td class="py-2">{{ a.description }}</td><td>{{ a.quantity }}</td><td>{{ a.serialNumber || '—' }}</td><td>{{ a.location || '—' }}</td>
                  <td><NuxtLink v-if="a.salesOrder" :to="`/orders/${a.salesOrder.id}`" class="text-crm-accent hover:underline">{{ a.salesOrder.orderNumber }}</NuxtLink><span v-else>—</span></td>
                </tr>
              </tbody>
            </table>
          </UiCard>
        </div>

        <div class="space-y-4">
          <UiCard title="Service levels">
            <dl class="text-sm space-y-2">
              <div v-for="p in PRIORITIES" :key="p.value" class="flex justify-between gap-2"><dt :class="p.cls" class="font-semibold">{{ p.label }}</dt><dd class="text-crm-text-secondary text-right">{{ slaText(p.value) }}</dd></div>
              <div class="pt-2 border-t border-crm-border"><dt class="text-xs text-crm-muted">Coverage hours</dt><dd class="text-crm-text">{{ hoursText }}</dd></div>
            </dl>
          </UiCard>
          <UiCard title="Engineers with access" data-contract-engineers>
            <p class="text-xs text-crm-muted mb-2">Internal and external engineers listed here can be assigned this contract's calls and visits. External engineers see only these tickets.</p>
            <div v-for="e in c.engineers" :key="e.id" class="flex items-center justify-between gap-2 text-sm py-1.5 border-b border-crm-border/60 last:border-0">
              <span>{{ e.user.name }}<span class="text-xs text-crm-muted"> · {{ e.user.role === 'EXTERNAL_ENGINEER' ? (e.user.companyName || 'External') : 'Engineer' }}</span><span v-if="e.user.id === c.defaultEngineerId" class="text-xs text-crm-accent"> · default</span></span>
              <button v-if="c.can.edit && e.user.id !== c.defaultEngineerId" type="button" class="text-xs text-crm-muted hover:text-crm-danger" @click="removeEngineer(e.user)">Remove</button>
            </div>
            <p v-if="!c.engineers.length" class="text-sm text-crm-muted">No engineers yet.</p>
            <div v-if="c.can.edit" class="flex gap-2 mt-3">
              <UiSelect v-model="addEngineerId" class="flex-1 min-w-0" aria-label="Add engineer" placeholder="Add engineer…" :options="eligible.filter(u => !c.engineers.some(e => e.user.id === u.id)).map(u => ({ value: u.id, label: `${u.name}${u.role === 'EXTERNAL_ENGINEER' ? ` (${u.companyName || 'external'})` : ''}` }))" data-add-engineer @open="loadEligible" />
              <UiButton size="sm" variant="secondary" :disabled="!addEngineerId" @click="addEngineer">Add</UiButton>
            </div>
          </UiCard>
          <UiCard title="People and site">
            <dl class="text-sm space-y-2">
              <div><dt class="text-xs text-crm-muted">Account owner</dt><dd class="flex items-center gap-2">{{ c.owner?.name || 'Unassigned' }}<UiTakeButton v-if="!c.owner && canTake" type="contract" :id="c.id" @taken="load" /></dd><UiTransfer type="contract" :id="c.id" :owner-id="c.owner?.id" class="mt-2" @changed="load" /></div>
              <div><dt class="text-xs text-crm-muted">Default engineer</dt><dd>{{ c.defaultEngineer?.name || 'None (auto-assign)' }}</dd></div>
              <div><dt class="text-xs text-crm-muted">Site</dt><dd class="whitespace-pre-line">{{ c.siteAddress || '—' }}</dd></div>
              <div><dt class="text-xs text-crm-muted">Site contact</dt><dd>{{ [c.siteContactName, c.siteContactPhone].filter(Boolean).join(' · ') || '—' }}</dd></div>
              <div v-if="c.invoiceRef"><dt class="text-xs text-crm-muted">Invoice</dt><dd>{{ c.invoiceRef }}</dd></div>
              <div v-if="c.notes"><dt class="text-xs text-crm-muted">Notes</dt><dd class="whitespace-pre-line">{{ c.notes }}</dd></div>
            </dl>
          </UiCard>
          <UiCard title="History">
            <ol class="space-y-2 text-xs" data-contract-events>
              <li v-for="e in c.events" :key="e.id" class="border-l-2 border-crm-border pl-3"><p class="text-crm-text">{{ e.message }}</p><p class="text-crm-muted">{{ e.actor?.name || 'System' }} · {{ dateTime(e.createdAt) }}</p></li>
            </ol>
          </UiCard>
        </div>
      </div>
    </template>

    <ContractsFormModal v-model="showEdit" :contract="c" @saved="x => (c = x)" />
    <UiModal v-model="showCancel" title="Cancel contract" size="sm">
      <label class="text-sm text-crm-text-secondary">Reason</label>
      <textarea v-model="cancelReason" rows="3" maxlength="2000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" />
      <template #footer><UiButton variant="secondary" :disabled="busy" @click="showCancel = false">Back</UiButton><UiButton :loading="busy" :disabled="!cancelReason.trim()" @click="cancel">Cancel contract</UiButton></template>
    </UiModal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { contractStatus, billingLabel, day, dateInput } from '~/utils/contracts';
import { PRIORITIES, statusMeta, dateTime } from '~/utils/tickets';

definePageMeta({ middleware: 'auth' });
const api = useApi(); const route = useRoute(); const toast = useToast();
const currencyStore = useCurrencyStore(); const { canTake } = useAssignees();
const c = ref(null); const formatCurrency = value => currencyStore.formatCurrency(value, currencyStore.codeFor(c.value?.branchId)); const loading = ref(true); const error = ref(''); const settings = ref(null);
const busy = ref(false); const downloading = ref(''); const editingVisit = ref('');
const showEdit = ref(false); const showCancel = ref(false); const cancelReason = ref('');
const eligible = ref([]); const addEngineerId = ref('');
async function loadEligible() { if (!eligible.value.length) try { eligible.value = await api.get(`/contracts/${c.value.id}/engineers/eligible`); } catch { eligible.value = []; } }
async function addEngineer() { try { c.value = await api.post(`/contracts/${c.value.id}/engineers`, { userId: addEngineerId.value }); addEngineerId.value = ''; } catch { /* toast shown */ } }
async function removeEngineer(u) { if (!confirm(`Remove ${u.name}'s access to this contract?`)) return; try { c.value = await api.del(`/contracts/${c.value.id}/engineers/${u.id}`); } catch { /* toast shown */ } }
const today = new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 10);
const leadDays = computed(() => settings.value?.amc?.ppmLeadDays ?? 7);
const pct = (n, of) => of ? Math.min(100, Math.round(n * 100 / of)) : 0;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const h = m => `${Math.round(m / 6) / 10}h`;
function slaText(p) {
  const s = c.value?.sla?.[p] || settings.value?.sla?.[p];
  if (!s) return '—';
  return `${h(s.response)} response · ${h(s.resolution)} fix${s.allHours ? ' · 24×7' : ''}${c.value?.sla?.[p] ? '' : ' (default)'}`;
}
const hoursText = computed(() => {
  const x = c.value?.coverageHours || settings.value?.businessHours;
  return x ? `${x.days.map(d => DAYS[d]).join(', ')} ${x.start}–${x.end}${c.value?.coverageHours ? '' : ' (default)'}` : '—';
});

async function load() {
  try { c.value = await api.get(`/contracts/${route.params.id}`); error.value = ''; }
  catch (err) { error.value = err.data?.message || 'Could not load the contract'; }
  finally { loading.value = false; }
}
onMounted(async () => { await load(); try { settings.value = await api.get('/tickets/settings'); } catch { settings.value = null; } });
watch(() => route.params.id, id => { if (id) { loading.value = true; load(); } });

async function activate() {
  if (!confirm(`Activate ${c.value.contractNumber}? The period, entitlement and SLA are then fixed and the preventive visits are scheduled.`)) return;
  busy.value = true;
  try { c.value = await api.post(`/contracts/${c.value.id}/activate`, { expectedRevision: c.value.revision }); toast.showSuccess('Contract activated'); }
  catch (err) { if (err.status === 409) load(); } finally { busy.value = false; }
}
async function renew() {
  busy.value = true;
  try { const next = await api.post(`/contracts/${c.value.id}/renew`); toast.showSuccess(`Renewal ${next.contractNumber} drafted`); navigateTo(`/contracts/${next.id}`); }
  catch { /* toast shown */ } finally { busy.value = false; }
}
async function cancel() {
  busy.value = true;
  try { c.value = await api.post(`/contracts/${c.value.id}/cancel`, { reason: cancelReason.value, expectedRevision: c.value.revision }); showCancel.value = false; toast.showSuccess('Contract cancelled'); }
  catch (err) { if (err.status === 409) load(); } finally { busy.value = false; }
}
async function reschedule(v, date) {
  if (!date) return;
  try { c.value = await api.patch(`/contracts/${c.value.id}/schedule/${v.id}`, { dueDate: date }); editingVisit.value = ''; toast.showSuccess(`Visit ${v.visitNo} moved`); }
  catch { /* toast shown */ }
}
async function visitTicket(v) {
  try { const r = await api.post(`/contracts/${c.value.id}/schedule/${v.id}/ticket`); navigateTo(`/tickets/${r.ticketId}`); }
  catch { /* toast shown */ }
}
async function download(kind) {
  downloading.value = kind;
  try {
    const blob = await api.getBlob(`/contracts/${c.value.id}/${kind === 'statement' ? 'statement.pdf' : 'pdf'}`);
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = `${kind === 'statement' ? 'AMC_Statement' : 'AMC_Contract'}_${c.value.contractNumber}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch { toast.showError('Could not download the PDF'); }
  finally { downloading.value = ''; }
}
</script>
