<template>
  <div class="space-y-5 pb-10" data-ticket-detail>
    <div v-if="loading && !t" class="space-y-3"><UiSkeleton class="h-24 w-full" /><UiSkeleton class="h-64 w-full" /></div>
    <UiCard v-else-if="error && !t"><p class="py-8 text-center text-sm text-crm-danger">{{ error }} <NuxtLink to="/tickets" class="underline">Back to tickets</NuxtLink></p></UiCard>

    <template v-else-if="t">
      <!-- Header -->
      <div class="bg-white border border-crm-border rounded-2xl p-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="min-w-0">
            <NuxtLink to="/tickets" class="text-xs text-crm-muted hover:underline">← Tickets</NuxtLink>
            <div class="flex flex-wrap items-center gap-2 mt-1">
              <h1 class="text-xl font-bold text-crm-text">{{ t.ticketNumber }}</h1>
              <span class="text-xs font-semibold px-2 py-1 rounded-full" :class="statusMeta(t.status).cls" data-ticket-status>{{ statusMeta(t.status).label }}</span>
              <span class="text-xs font-bold" :class="priorityMeta(t.priority).cls">{{ priorityMeta(t.priority).label }} priority</span>
              <TicketsSlaBadge :ticket="t" />
              <span v-if="t.warrantyStatus" class="text-[11px] font-semibold px-2 py-0.5 rounded-full" :class="WARRANTY[t.warrantyStatus].cls" data-warranty>{{ WARRANTY[t.warrantyStatus].label }}<span v-if="t.warrantyUntil && t.warrantyStatus !== 'AMC'"> · until {{ day(t.warrantyUntil) }}</span></span>
            </div>
            <p class="text-base text-crm-text mt-1 break-words">{{ t.title }}</p>
            <p class="text-xs text-crm-muted mt-1">{{ typeLabel(t.type) }}<span v-if="t.type === 'AMC_CALL'"> · {{ t.callMode === 'ONSITE' ? 'Onsite Call' : 'Remote Call' }}<span v-if="t.hoursSpent != null"> ({{ Number(t.hoursSpent) }}h)</span></span><span v-if="t.category"> · {{ t.category }}</span> · {{ t.branch?.name }} · raised {{ dateTime(t.createdAt) }} by {{ t.createdBy?.name }}</p>
            <p v-if="t.status === 'ON_HOLD' && t.holdReason" class="text-xs text-orange-700 mt-1">On hold: {{ t.holdReason }}</p>
            <p v-if="t.portalContact" class="text-xs text-indigo-700 mt-1" data-portal-raised>Raised in the customer portal by {{ t.portalContact.name }} ({{ t.portalContact.email }})</p>
            <p v-if="t.customerConfirmedAt || t.csatRating" class="text-xs text-emerald-700 mt-1" data-csat><span v-if="t.customerConfirmedAt">Customer confirmed the fix {{ dateTime(t.customerConfirmedAt) }}</span><span v-if="t.csatRating"> · rated {{ '★'.repeat(t.csatRating) }}{{ '☆'.repeat(5 - t.csatRating) }}<span v-if="t.csatComment"> “{{ t.csatComment }}”</span></span></p>
            <p v-if="t.parent" class="text-xs text-crm-muted mt-1">Merged into <NuxtLink :to="`/tickets/${t.parent.id}`" class="underline">{{ t.parent.ticketNumber }}</NuxtLink></p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UiButton v-if="t.can.edit && !locked && !['RESOLVED'].includes(t.status)" size="sm" variant="secondary" data-schedule-visit-btn @click="openSchedule()">Schedule visit</UiButton>
            <UiButton v-for="s in actions" :key="s" size="sm" :variant="primaryNext === s ? 'primary' : 'secondary'" :data-move="s" @click="openMove(s)">{{ moveLabel(s) }}</UiButton>
            <UiButton v-if="t.can.edit && !locked && !t.external" size="sm" variant="ghost" @click="openEdit">Edit</UiButton>
            <UiButton v-if="t.can.close && !locked" size="sm" variant="ghost" @click="showMerge = true">Merge</UiButton>
          </div>
        </div>

        <!-- SLA strip -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-xs">
          <div class="rounded-lg bg-crm-raised/60 p-2.5"><p class="text-crm-muted">First response due</p><p class="font-semibold text-crm-text">{{ dateTime(t.responseDueAt) }}</p><p :class="t.responseBreached ? 'text-rose-600' : 'text-crm-muted'">{{ t.firstRespondedAt ? `Responded ${dateTime(t.firstRespondedAt)}` : t.responseBreached ? 'Missed' : dueText(t.responseDueAt) }}</p></div>
          <div class="rounded-lg bg-crm-raised/60 p-2.5"><p class="text-crm-muted">Resolution due</p><p class="font-semibold text-crm-text">{{ dateTime(t.resolutionDueAt) }}</p><p :class="t.resolutionBreached ? 'text-rose-600' : 'text-crm-muted'">{{ t.resolvedAt ? `Resolved ${dateTime(t.resolvedAt)}` : t.status === 'ON_HOLD' ? 'Paused while on hold' : dueText(t.resolutionDueAt) }}</p></div>
          <div class="rounded-lg bg-crm-raised/60 p-2.5"><p class="text-crm-muted">Scheduled visit</p><p class="font-semibold text-crm-text">{{ dateTime(t.scheduledAt) }}</p></div>
          <div class="rounded-lg bg-crm-raised/60 p-2.5">
            <p class="text-crm-muted">Assigned to</p>
            <p class="font-semibold text-crm-text" data-ticket-assignee>{{ t.assignedTo?.name || 'Unassigned' }}</p>
            <div v-if="t.can.edit && !locked" class="flex gap-2 mt-1">
              <button v-if="t.assignedTo?.id !== auth.user?.id" type="button" class="text-crm-accent hover:underline" data-take @click="assign(auth.user.id)">Take it</button>
              <button v-if="t.can.assign" type="button" class="text-crm-accent hover:underline" @click="showAssign = true">Reassign</button>
            </div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
        <!-- Conversation -->
        <div class="xl:col-span-2 space-y-4">
          <UiCard title="Visits" data-visits>
            <p v-if="!t.visits?.length" class="text-sm text-crm-muted">No visits yet.</p>
            <div v-for="v in t.visits" :key="v.id" class="border-b border-crm-border/60 py-3 first:pt-0 last:border-0">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-sm">
                  <span class="font-semibold text-crm-text">{{ dateTime(v.scheduledAt) }}</span>
                  <span class="text-crm-text-secondary"> · {{ v.engineer?.name }}<span v-if="v.engineer?.companyName"> ({{ v.engineer.companyName }})</span></span>
                  <span class="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full" :class="VISIT[v.status].cls">{{ VISIT[v.status].label }}</span>
                </div>
                <div class="flex flex-wrap gap-2 text-xs">
                  <NuxtLink v-if="v.engineer?.id === auth.user?.id && ['SCHEDULED', 'CHECKED_IN'].includes(v.status)" :to="`/engineer/${v.id}`" class="text-crm-accent hover:underline font-semibold">Open job</NuxtLink>
                  <button v-if="v.status === 'SCHEDULED' && t.can.edit" type="button" class="text-crm-accent hover:underline" @click="openSchedule(v)">Reschedule</button>
                  <button v-if="v.status === 'SCHEDULED' && t.can.edit" type="button" class="text-crm-muted hover:text-crm-danger" @click="cancelVisit(v)">Cancel</button>
                  <button v-if="v.status === 'COMPLETED'" type="button" class="text-crm-accent hover:underline" @click="visitReport(v)">Service report</button>
                </div>
              </div>
              <p v-if="v.status === 'COMPLETED'" class="text-xs text-crm-text-secondary mt-1 whitespace-pre-line">{{ v.outcome === 'RESOLVED' ? 'Resolved' : 'Another visit needed' }} · {{ v.workDone }}<span v-if="v.signedByName"> · signed by {{ v.signedByName }}</span></p>
              <p v-if="v.status === 'CHECKED_IN'" class="text-xs text-amber-700 mt-1">On site since {{ dateTime(v.checkInAt) }}</p>
            </div>
            <div v-if="t.parts?.length" class="mt-3 pt-3 border-t border-crm-border">
              <p class="text-xs font-bold uppercase tracking-wider text-crm-muted mb-1">Parts used</p>
              <p v-for="p in t.parts" :key="p.id" class="text-sm text-crm-text-secondary">{{ p.description }} × {{ Number(p.quantity) }}<span v-if="p.billable" class="text-xs text-amber-700"> · billable</span></p>
            </div>
            <div v-if="t.attachments?.length" class="mt-3 pt-3 border-t border-crm-border">
              <p class="text-xs font-bold uppercase tracking-wider text-crm-muted mb-2">Photos</p>
              <div class="grid grid-cols-3 sm:grid-cols-4 gap-2"><VisitsPhotoThumb v-for="p in t.attachments" :key="p.id" :photo="p" /></div>
            </div>
          </UiCard>

          <UiCard title="Description"><p class="text-sm text-crm-text-secondary whitespace-pre-line">{{ t.description || 'No description.' }}</p></UiCard>

          <UiCard title="Conversation">
            <div class="space-y-3" data-comments>
              <p v-if="!t.comments.length" class="text-sm text-crm-muted">No replies yet.</p>
              <div v-for="c in t.comments" :key="c.id" class="rounded-lg p-3 border" :class="c.isInternal ? 'bg-amber-50/60 border-amber-200' : 'bg-white border-crm-border'">
                <div class="flex justify-between gap-2 text-xs"><span class="font-semibold text-crm-text">{{ c.author?.name || c.portalContact?.name || c.senderName }}<span v-if="c.portalContact" class="ml-2 text-indigo-700">Customer</span><span v-if="c.channel" class="ml-2 text-emerald-700">{{ c.channel === 'EMAIL' ? 'Email' : 'WhatsApp' }}</span><span v-if="c.isInternal" class="ml-2 text-amber-700">Internal note</span></span><span class="text-crm-muted">{{ dateTime(c.createdAt) }}</span></div>
                <p class="text-sm text-crm-text-secondary mt-1 whitespace-pre-line break-words">{{ c.body }}</p>
              </div>
            </div>
            <form v-if="t.can.edit" class="mt-4 space-y-2 border-t border-crm-border pt-4" @submit.prevent>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex rounded-lg bg-crm-raised/60 p-0.5 text-xs">
                  <button type="button" class="px-3 py-1 rounded-md" :class="!internal ? 'bg-white shadow-sm text-crm-text' : 'text-crm-muted'" @click="internal = false">Reply</button>
                  <button type="button" class="px-3 py-1 rounded-md" :class="internal ? 'bg-white shadow-sm text-amber-700' : 'text-crm-muted'" data-internal @click="internal = true">Internal note</button>
                </div>
                <select v-if="canned.length" class="text-xs border border-crm-border rounded-lg px-2 py-1" @change="useCanned($event)">
                  <option value="">Insert saved reply…</option>
                  <option v-for="r in canned" :key="r.id" :value="r.id">{{ r.title }}</option>
                </select>
              </div>
              <textarea v-model="body" rows="3" maxlength="10000" class="w-full border rounded-lg p-3 text-sm" :class="internal ? 'border-amber-300 bg-amber-50/40' : 'border-crm-border'" :placeholder="internal ? 'Visible to staff only' : 'Reply recorded on the ticket'" data-comment-body />
              <label v-if="t.chatThread && !internal" class="flex items-center gap-2 text-xs text-crm-text-secondary" data-send-whatsapp><input v-model="viaWhatsApp" type="checkbox" /> Also send to the customer on WhatsApp ({{ t.chatThread.phone }})</label>
              <div class="flex justify-end"><UiButton size="sm" :loading="sending" :disabled="!body.trim()" data-send @click="sendComment">{{ internal ? 'Add note' : 'Send reply' }}</UiButton></div>
            </form>
          </UiCard>
        </div>

        <!-- Side -->
        <div class="space-y-4">
          <UiCard title="Linked records">
            <dl class="text-sm space-y-2">
              <div v-if="t.customer"><dt class="text-xs text-crm-muted">Customer</dt><dd><span v-if="t.external">{{ t.customer.name }}</span><NuxtLink v-else :to="`/customers/${t.customer.id}`" class="text-crm-accent hover:underline">{{ t.customer.name }}</NuxtLink></dd></div>
              <div v-if="t.lead && !t.customer"><dt class="text-xs text-crm-muted">Lead</dt><dd><NuxtLink :to="`/leads/${t.lead.id}`" class="text-crm-accent hover:underline">{{ t.lead.company || `${t.lead.firstName || ''} ${t.lead.lastName || ''}` }}</NuxtLink></dd></div>
              <div v-if="t.deal"><dt class="text-xs text-crm-muted">Deal</dt><dd><NuxtLink :to="`/deals/${t.deal.id}`" class="text-crm-accent hover:underline">{{ t.deal.title }}</NuxtLink></dd></div>
              <div v-if="t.salesOrder"><dt class="text-xs text-crm-muted">Sales order</dt><dd><NuxtLink :to="`/orders/${t.salesOrder.id}`" class="text-crm-accent hover:underline">{{ t.salesOrder.orderNumber }}</NuxtLink></dd></div>
              <div v-if="t.contract"><dt class="text-xs text-crm-muted">AMC contract</dt><dd><NuxtLink :to="`/contracts/${t.contract.id}`" class="text-crm-accent hover:underline">{{ t.contract.contractNumber }}</NuxtLink> <span class="text-xs text-crm-muted">{{ t.contract.title }}</span></dd></div>
              <div v-if="t.contractAsset"><dt class="text-xs text-crm-muted">Covered equipment</dt><dd class="text-crm-text">{{ [t.contractAsset.description, t.contractAsset.serialNumber, t.contractAsset.location].filter(Boolean).join(' · ') }}</dd></div>
              <div v-if="t.poc"><dt class="text-xs text-crm-muted">POC</dt><dd><NuxtLink :to="`/pocs/${t.poc.id}`" class="text-crm-accent hover:underline">{{ t.poc.title }}</NuxtLink> <span class="text-xs text-crm-muted">({{ t.poc.status.replace('_', ' ').toLowerCase() }})</span></dd></div>
              <div v-if="t.chatThread"><dt class="text-xs text-crm-muted">WhatsApp chat</dt><dd><NuxtLink to="/chat" class="text-crm-accent hover:underline">{{ t.chatThread.phone }}</NuxtLink> <span class="text-xs text-crm-muted">customer messages are added here</span></dd></div>
              <div v-if="t.children?.length"><dt class="text-xs text-crm-muted">Merged tickets</dt><dd><NuxtLink v-for="c in t.children" :key="c.id" :to="`/tickets/${c.id}`" class="block text-crm-accent hover:underline">{{ c.ticketNumber }}</NuxtLink></dd></div>
            </dl>
          </UiCard>
          <UiCard title="Contact & site">
            <dl class="text-sm space-y-2">
              <div><dt class="text-xs text-crm-muted">Contact</dt><dd class="text-crm-text">{{ t.contactName || '—' }}</dd></div>
              <div><dt class="text-xs text-crm-muted">Phone / email</dt><dd class="text-crm-text break-words">{{ [t.contactPhone, t.contactEmail].filter(Boolean).join(' · ') || '—' }}</dd></div>
              <div><dt class="text-xs text-crm-muted">Site address</dt><dd class="text-crm-text whitespace-pre-line">{{ t.siteAddress || '—' }}</dd></div>
              <div><dt class="text-xs text-crm-muted">Product / serial</dt><dd class="text-crm-text">{{ [t.product?.name, t.serialNumber].filter(Boolean).join(' · ') || '—' }}</dd></div>
              <div><dt class="text-xs text-crm-muted">Source · billing</dt><dd class="text-crm-text">{{ sourceLabel }} · {{ t.isBillable ? 'Billable' : 'Not billable' }}</dd></div>
            </dl>
          </UiCard>
          <UiCard title="History">
            <ol class="space-y-2 text-xs" data-events>
              <li v-for="e in t.events" :key="e.id" class="border-l-2 border-crm-border pl-3">
                <p class="text-crm-text">{{ e.message }}</p>
                <p class="text-crm-muted">{{ e.actor?.name || 'System' }} · {{ dateTime(e.createdAt) }}</p>
              </li>
            </ol>
          </UiCard>
        </div>
      </div>
    </template>

    <VisitsScheduleModal v-model="showSchedule" :ticket="t" :visit="editingVisit" @saved="load" />

    <!-- Status change -->
    <UiModal v-model="showMove" :title="moveLabel(moveTo)" size="md">
      <div class="space-y-3">
        <UiInput v-if="moveTo === 'SCHEDULED'" v-model="scheduledAt" type="datetime-local" label="Visit date and time" />
        <UiInput
          v-if="moveTo === 'RESOLVED' && t?.type === 'AMC_CALL'"
          v-model="hoursSpentInput"
          type="number"
          min="0"
          step="0.25"
          :label="`${t.callMode === 'ONSITE' ? 'Onsite' : 'Remote'} hours spent (optional)`"
          placeholder="Leave blank to calculate from completed visits"
        />
        <div v-if="needsReason">
          <label class="text-sm text-crm-text-secondary">{{ reasonLabel }}</label>
          <textarea v-model="reason" rows="3" maxlength="2000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" data-reason />
          <p v-if="moveTo === 'RESOLVED'" class="text-xs text-crm-muted mt-1">Also saved as a reply on the ticket.</p>
        </div>
        <p v-if="!needsReason && moveTo !== 'SCHEDULED'" class="text-sm text-crm-text-secondary">Move this ticket to {{ statusMeta(moveTo).label.toLowerCase() }}?</p>
        <p v-if="actionError" role="alert" class="text-sm text-crm-danger">{{ actionError }}</p>
      </div>
      <template #footer><UiButton variant="secondary" :disabled="busy" @click="showMove = false">Cancel</UiButton><UiButton :loading="busy" data-confirm-move @click="move">Confirm</UiButton></template>
    </UiModal>

    <!-- Reassign -->
    <UiModal v-model="showAssign" title="Assign ticket" size="sm">
      <UiSelect v-model="assignTo" label="Assign to" placeholder="Choose a person" :options="assigneeOptions" />
      <p v-if="actionError" role="alert" class="text-sm text-crm-danger mt-2">{{ actionError }}</p>
      <template #footer><UiButton variant="secondary" :disabled="busy" @click="showAssign = false">Cancel</UiButton><UiButton :loading="busy" :disabled="!assignTo" @click="assign(assignTo)">Assign</UiButton></template>
    </UiModal>

    <!-- Edit -->
    <UiModal v-model="showEdit" title="Edit ticket" size="lg">
      <div v-if="edit" class="space-y-4">
        <UiInput v-model="edit.title" label="Title" maxlength="200" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UiSelect v-model="edit.priority" label="Priority" :options="PRIORITIES" />
          <UiSelect v-model="edit.category" label="Category" placeholder="None" :options="(t?.categories || []).map(c => ({ label: c, value: c }))" />
        </div>
        <p v-if="t && edit.priority !== t.priority" class="text-xs text-amber-700">Changing priority recalculates the SLA targets from when the ticket was raised.</p>
        <div><label class="text-sm text-crm-text-secondary">Description</label><textarea v-model="edit.description" rows="4" maxlength="10000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" /></div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <UiInput v-model="edit.contactName" label="Contact name" /><UiInput v-model="edit.contactPhone" label="Contact phone" /><UiInput v-model="edit.contactEmail" label="Contact email" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><UiInput v-model="edit.siteAddress" label="Site address" /><UiInput v-model="edit.serialNumber" label="Serial / asset no." /></div>
        <div v-if="t?.type === 'AMC_CALL'" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UiSelect v-model="edit.callMode" label="Support mode" :options="[{ label: 'Remote Call', value: 'REMOTE' }, { label: 'Onsite Call', value: 'ONSITE' }]" />
          <UiInput v-model="edit.hoursSpent" type="number" min="0" step="0.25" label="Hours spent" />
        </div>
        <label class="flex items-center gap-2 text-sm text-crm-text-secondary"><input v-model="edit.isBillable" type="checkbox" /> Billable work</label>
        <p v-if="actionError" role="alert" class="text-sm text-crm-danger">{{ actionError }}</p>
      </div>
      <template #footer><UiButton variant="secondary" :disabled="busy" @click="showEdit = false">Cancel</UiButton><UiButton :loading="busy" @click="saveEdit">Save</UiButton></template>
    </UiModal>

    <!-- Merge -->
    <UiModal v-model="showMerge" title="Merge into another ticket" size="md">
      <div class="space-y-3">
        <p class="text-sm text-crm-text-secondary">This ticket will be cancelled and linked to the ticket you choose.</p>
        <UiInput v-model="mergeSearch" label="Find ticket" placeholder="Ticket number or title" @update:model-value="findMerge" />
        <UiSelect v-model="mergeTarget" label="Merge into" placeholder="Choose a ticket" :options="mergeOptions" />
        <UiInput v-model="mergeReason" label="Reason (optional)" />
        <p v-if="actionError" role="alert" class="text-sm text-crm-danger">{{ actionError }}</p>
      </div>
      <template #footer><UiButton variant="secondary" :disabled="busy" @click="showMerge = false">Cancel</UiButton><UiButton :loading="busy" :disabled="!mergeTarget" @click="merge">Merge</UiButton></template>
    </UiModal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { PRIORITIES, SOURCES, typeLabel, statusMeta, priorityMeta, dateTime, dueText, requestKey } from '~/utils/tickets';

definePageMeta({ middleware: 'auth' });
const api = useApi(); const auth = useAuthStore(); const route = useRoute(); const toast = useToast();
const t = ref(null); const loading = ref(true); const error = ref('');
const showSchedule = ref(false); const editingVisit = ref(null);
const VISIT = { SCHEDULED: { label: 'Scheduled', cls: 'bg-sky-50 text-sky-700' }, CHECKED_IN: { label: 'On site', cls: 'bg-amber-50 text-amber-700' }, COMPLETED: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700' }, CANCELLED: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500' } };
const WARRANTY = { IN_WARRANTY: { label: 'In warranty', cls: 'bg-emerald-50 text-emerald-700' }, OUT_OF_WARRANTY: { label: 'Out of warranty', cls: 'bg-rose-50 text-rose-700' }, AMC: { label: 'AMC', cls: 'bg-indigo-50 text-indigo-700' } };
const day = v => v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }) : '';
function openSchedule(v = null) { editingVisit.value = v; showSchedule.value = true; }
async function cancelVisit(v) {
  const reason = prompt('Reason for cancelling this visit?');
  if (!reason?.trim()) return;
  try { await api.post(`/visits/${v.id}/cancel`, { reason: reason.trim() }); await load(); } catch { /* toast shown */ }
}
async function visitReport(v) {
  try {
    const blob = await api.getBlob(`/visits/${v.id}/report.pdf`);
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `Service_Report_${t.value.ticketNumber}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch { toast.showError('Could not download the report'); }
}
const canned = ref([]); const assignees = ref([]);
const body = ref(''); const internal = ref(false); const viaWhatsApp = ref(false); const sending = ref(false); let commentKey = requestKey();
const busy = ref(false); const actionError = ref('');
const showMove = ref(false); const moveTo = ref(''); const reason = ref(''); const scheduledAt = ref(''); const hoursSpentInput = ref('');
const showAssign = ref(false); const assignTo = ref('');
const showEdit = ref(false); const edit = ref(null);
const showMerge = ref(false); const mergeSearch = ref(''); const mergeOptions = ref([]); const mergeTarget = ref(''); const mergeReason = ref('');

const locked = computed(() => ['CLOSED', 'CANCELLED'].includes(t.value?.status));
// Scheduling goes through "Schedule visit", which books the engineer.
const actions = computed(() => t.value?.can?.edit ? t.value.can.next.filter(s => s !== 'SCHEDULED') : []);
const primaryNext = computed(() => ['IN_PROGRESS', 'RESOLVED', 'CLOSED'].find(s => actions.value.includes(s)));
const MOVE_LABELS = { SCHEDULED: 'Schedule visit', IN_PROGRESS: 'Start work', ON_HOLD: 'Put on hold', RESOLVED: 'Resolve', CLOSED: 'Close', REOPENED: 'Reopen', CANCELLED: 'Cancel ticket' };
const moveLabel = s => (t.value?.status === 'ON_HOLD' && s === 'IN_PROGRESS') ? 'Resume work' : (t.value?.status === 'SCHEDULED' && s === 'SCHEDULED') ? 'Reschedule' : MOVE_LABELS[s] || s;
const needsReason = computed(() => ['ON_HOLD', 'CANCELLED', 'REOPENED', 'RESOLVED'].includes(moveTo.value));
const reasonLabel = computed(() => ({ ON_HOLD: 'Why is it on hold? (waiting for customer, parts, third party…)', CANCELLED: 'Reason for cancelling', REOPENED: 'Why is it reopened?', RESOLVED: 'Resolution — what was done' }[moveTo.value]));
const sourceLabel = computed(() => SOURCES.find(s => s.value === t.value?.source)?.label || ({ PORTAL: 'Customer portal', AUTO: 'Automatic' })[t.value?.source] || t.value?.source);
const assigneeOptions = computed(() => assignees.value.map(u => ({ label: `${u.name} · ${u.role.toLowerCase()}`, value: u.id })));

async function load() {
  try { t.value = await api.get(`/tickets/${route.params.id}`); error.value = ''; }
  catch (err) { error.value = err.data?.message || 'Could not load the ticket'; }
  finally { loading.value = false; }
}
onMounted(async () => {
  await load();
  try { canned.value = await api.get('/tickets/canned-replies'); } catch { canned.value = []; }
  if (t.value?.can?.assign) try { assignees.value = await api.get('/tickets/assignees', { branchId: t.value.branchId }); } catch { assignees.value = []; }
});
watch(() => route.params.id, id => { if (id) { loading.value = true; load(); } });

function openMove(s) { moveTo.value = s; reason.value = ''; scheduledAt.value = ''; hoursSpentInput.value = t.value?.hoursSpent != null ? String(t.value.hoursSpent) : ''; actionError.value = ''; showMove.value = true; }
async function move() {
  actionError.value = ''; busy.value = true;
  try {
    const payload = { status: moveTo.value, expectedRevision: t.value.revision };
    if (reason.value.trim()) payload.reason = reason.value.trim();
    if (moveTo.value === 'SCHEDULED') payload.scheduledAt = scheduledAt.value ? new Date(scheduledAt.value).toISOString() : '';
    if (moveTo.value === 'RESOLVED' && t.value?.type === 'AMC_CALL' && String(hoursSpentInput.value).trim() !== '') {
      payload.hoursSpent = Number(hoursSpentInput.value);
    }
    t.value = await api.post(`/tickets/${t.value.id}/status`, payload);
    showMove.value = false; toast.showSuccess(`Ticket ${statusMeta(t.value.status).label.toLowerCase()}`);
  } catch (err) { actionError.value = err.data?.message || 'Could not update the ticket'; if (err.status === 409) load(); }
  finally { busy.value = false; }
}
async function assign(userId) {
  actionError.value = ''; busy.value = true;
  try { t.value = await api.post(`/tickets/${t.value.id}/assign`, { assignedToId: userId, expectedRevision: t.value.revision }); showAssign.value = false; toast.showSuccess(`Assigned to ${t.value.assignedTo?.name}`); }
  catch (err) { actionError.value = err.data?.message || 'Could not assign'; if (err.status === 409) load(); }
  finally { busy.value = false; }
}
async function sendComment() {
  if (!body.value.trim()) return;
  sending.value = true;
  try {
    const saved = await api.post(`/tickets/${t.value.id}/comments`, { body: body.value.trim(), isInternal: internal.value, requestKey: commentKey, ...(viaWhatsApp.value && !internal.value && t.value.chatThread ? { sendWhatsApp: true } : {}) });
    if (saved?.whatsappError) toast.showError(saved.whatsappError);
    body.value = ''; viaWhatsApp.value = false; commentKey = requestKey(); await load();
  } catch { /* toast shown by useApi; the same key makes a retry safe */ }
  finally { sending.value = false; }
}
function useCanned(e) { const r = canned.value.find(x => x.id === e.target.value); if (r) body.value = body.value ? `${body.value}\n${r.body}` : r.body; e.target.value = ''; }

function openEdit() {
  const x = t.value;
  edit.value = { title: x.title, priority: x.priority, category: x.category || '', description: x.description || '', contactName: x.contactName || '', contactPhone: x.contactPhone || '', contactEmail: x.contactEmail || '', siteAddress: x.siteAddress || '', serialNumber: x.serialNumber || '', isBillable: x.isBillable, callMode: x.callMode || 'REMOTE', hoursSpent: x.hoursSpent != null ? String(x.hoursSpent) : '' };
  actionError.value = ''; showEdit.value = true;
}
async function saveEdit() {
  actionError.value = ''; busy.value = true;
  try {
    const e = edit.value; const payload = { expectedRevision: t.value.revision, title: e.title, priority: e.priority, category: e.category || null, description: e.description || null,
      contactName: e.contactName || null, contactPhone: e.contactPhone || null, contactEmail: e.contactEmail || null, siteAddress: e.siteAddress || null, serialNumber: e.serialNumber || null, isBillable: e.isBillable,
      ...(t.value?.type === 'AMC_CALL' ? { callMode: e.callMode, hoursSpent: String(e.hoursSpent).trim() === '' ? null : Number(e.hoursSpent) } : {}) };
    t.value = await api.patch(`/tickets/${t.value.id}`, payload); showEdit.value = false; toast.showSuccess('Ticket updated');
  } catch (err) { actionError.value = err.data?.message || 'Could not save'; if (err.status === 409) load(); }
  finally { busy.value = false; }
}

let mergeTimer;
function findMerge() {
  clearTimeout(mergeTimer);
  mergeTimer = setTimeout(async () => {
    try { const r = await api.get('/tickets', { search: mergeSearch.value || undefined, limit: 20 }); mergeOptions.value = r.items.filter(x => x.id !== t.value.id && x.status !== 'CANCELLED').map(x => ({ label: `${x.ticketNumber} · ${x.title}`, value: x.id })); }
    catch { mergeOptions.value = []; }
  }, 250);
}
watch(showMerge, open => { if (open) { mergeSearch.value = ''; mergeTarget.value = ''; mergeReason.value = ''; actionError.value = ''; findMerge(); } });
async function merge() {
  actionError.value = ''; busy.value = true;
  try { const target = await api.post(`/tickets/${t.value.id}/merge`, { targetId: mergeTarget.value, reason: mergeReason.value || undefined, expectedRevision: t.value.revision }); showMerge.value = false; toast.showSuccess('Tickets merged'); navigateTo(`/tickets/${target.id}`); }
  catch (err) { actionError.value = err.data?.message || 'Could not merge'; }
  finally { busy.value = false; }
}
</script>
