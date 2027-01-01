<template>
  <div v-if="leadsStore.currentLead" class="space-y-8">
    <!-- Top Progress/Actions -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-4">
        <NuxtLink to="/leads" class="p-2 rounded-lg hover:bg-white border border-transparent hover:border-crm-border transition-all text-crm-muted">
          <ChevronLeft class="w-5 h-5" />
        </NuxtLink>
        <div>
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="text-2xl font-bold text-crm-text">
              {{ leadsStore.currentLead.company || `${leadsStore.currentLead.firstName || ''} ${leadsStore.currentLead.lastName || ''}`.trim() }}
            </h2>
            <span
              v-if="leadsStore.currentLead.urgency === 'URGENT'"
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-rose-50 text-rose-700 border border-rose-200"
            >
              Urgent
            </span>
            <span
              v-else-if="leadsStore.currentLead.urgency === 'HIGH'"
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200"
            >
              High Priority
            </span>
            <NuxtLink
              v-if="leadsStore.currentLead.linkedCustomer || leadsStore.currentLead.customer"
              :to="`/customers/${(leadsStore.currentLead.linkedCustomer || leadsStore.currentLead.customer).id}`"
              class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
            >
              Customer: {{ (leadsStore.currentLead.linkedCustomer || leadsStore.currentLead.customer).name }}
            </NuxtLink>
            <LeadsStatusSelect :lead="leadsStore.currentLead" :busy="statusSaving" @change="chooseStage" />
            <LeadsLeadScoreBadge :score="leadsStore.currentLead.score" />

          </div>
          <p class="text-sm text-crm-text-secondary mt-1">
            <span v-if="leadsStore.currentLead.subject" class="font-semibold text-crm-accent">{{ leadsStore.currentLead.subject }}</span>
            <span v-else>{{ leadsStore.currentLead.company || 'Private Lead' }}</span>
          </p>
        </div>
      </div>
      
      <div class="flex flex-wrap items-center gap-3">
        <UiFlag type="lead" :id="leadsStore.currentLead.id" :label="leadsStore.currentLead.company" />
        <PocsCreateButton source-type="LEAD" :source-id="leadsStore.currentLead.id" />
        <TicketsCreateButton type="SITE_VISIT" field="leadId" :id="leadsStore.currentLead.id" :label="leadsStore.currentLead.company || [leadsStore.currentLead.firstName, leadsStore.currentLead.lastName].filter(Boolean).join(' ')" text="Site Visit" />
        <UiButton 
          v-if="canConvert && !leadsStore.currentLead.deals?.length && !isClosed"
          size="sm"  
          class="bg-indigo-600 hover:bg-indigo-700 text-white border-transparent"
          @click="convertToDeal"
        >
          <template #leading><CreditCard class="w-3.5 h-3.5" /></template>
          Convert to Deal
        </UiButton>
        <NuxtLink
          v-else-if="leadsStore.currentLead.convertedOrder"
          :to="`/orders/${leadsStore.currentLead.convertedOrder.id}`"
          class="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100"
          data-lead-converted-order
        >
          <Check class="w-3.5 h-3.5 text-emerald-600" />
          Converted · {{ leadsStore.currentLead.convertedOrder.orderNumber }}
        </NuxtLink>
        <div
          v-else-if="leadsStore.currentLead.deals?.length"
          class="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-xs font-bold flex items-center gap-1.5 opacity-90 cursor-default"
        >
          <Check class="w-3.5 h-3.5 text-emerald-600" />
          Converted to Deal
        </div>
        <UiButton v-if="canEdit" variant="secondary" size="sm" @click="showEditModal = true">
          <template #leading><Edit2 class="w-3.5 h-3.5" /></template>
          Edit Lead
        </UiButton>
      </div>
    </div>



    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- MAIN COLUMN (70%) -->
      <div class="lg:col-span-2 min-w-0 space-y-8">
        <!-- Info Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-8" data-lead-info-row>
        <UiCard title="Contact Information" :subtitle="`Updated ${formatDate(leadsStore.currentLead.updatedAt)}`" class="min-w-0">
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2 gap-x-5 gap-y-4">
            <div v-for="field in infoFields" :key="field.label" class="space-y-1">
              <label class="text-[10px] uppercase font-bold text-crm-muted tracking-widest">{{ field.label }}</label>
              <div class="text-sm font-medium text-crm-text flex items-center justify-between group">
                <span class="break-all">{{ field.getValue ? field.getValue(leadsStore.currentLead) : (leadsStore.currentLead[field.key] || '-') }}</span>

              </div>
            </div>
          </div>
        </UiCard>

        <UiCard title="Follow-ups" subtitle="Completed contact activities" class="min-w-0 self-start" data-follow-up-summary>
          <template #header-action>
            <span class="shrink-0 rounded-full bg-crm-accent/10 px-3 py-1 text-xs font-bold text-crm-accent" data-follow-up-total>{{ leadsStore.currentLead.followUps?.length || 0 }} total</span>
          </template>
          <div class="grid grid-cols-2 gap-3">
            <div v-for="channel in contactSummary" :key="channel.key" class="rounded-xl bg-crm-raised/60 p-4 flex flex-col items-center gap-2" :data-follow-up-channel="channel.key">
              <component :is="channel.icon" class="w-5 h-5 text-crm-accent" aria-hidden="true" />
              <span class="text-2xl font-bold text-crm-text" data-channel-count>{{ channel.count }}</span>
              <span class="text-xs text-crm-text-secondary">{{ channel.label }}</span>
            </div>
          </div>
          <div v-if="canEdit && !isClosed && !isConverted" class="flex flex-wrap items-center gap-2 mt-4">
            <UiButton variant="secondary" size="sm" @click="openFollowUp('SCHEDULE')">
              <template #leading><CalendarPlus class="w-4 h-4" /></template>
              Schedule follow-up
            </UiButton>
            <UiButton variant="ghost" size="sm" @click="openFollowUp('CONTACT')">
              <template #leading><Plus class="w-4 h-4" /></template>
              Log follow-up
            </UiButton>
          </div>
          <p v-else-if="isConverted" class="text-xs text-crm-muted mt-4">Converted to a sales order. Follow-ups are closed; continue on the customer record.</p>
          <p v-else-if="isClosed" class="text-xs text-crm-muted mt-4">Reopen this lead to add a follow-up.</p>
        </UiCard>
        </div>

    <div class="grid grid-cols-1 md:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-4 items-start" data-lead-history-row>
        <UiCard title="Follow-up History" class="min-w-0" data-follow-up-history>
          <template #header-action><span class="text-xs text-crm-muted">{{ leadsStore.currentLead.followUps?.length || 0 }} completed contacts</span></template>
          <p v-if="!history.length" class="text-xs text-crm-muted">No history yet.</p>
          <div v-for="entry in history.slice(0, historyLimit)" :key="entry.id" class="py-5 border-b border-crm-border last:border-0 first:pt-0 last:pb-0 flex items-start gap-4" data-history-entry>
            <div class="w-10 h-10 rounded-full bg-crm-accent/10 text-crm-accent shrink-0 flex items-center justify-center">
              <component :is="historyIcon(entry)" class="w-5 h-5" aria-hidden="true" />
            </div>
            <div class="flex-1 min-w-0">
            <button type="button" class="w-full text-left" :aria-expanded="expanded.includes(entry.id)" @click="toggleEntry(entry.id)">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <span class="text-sm font-semibold text-crm-text">{{ entry.contact ? contactSummary.find(channel => channel.key === entry.contact.channel)?.label : entry.title }}</span>
                <span v-if="entry.contact" class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-700"><Check class="w-3 h-3" aria-hidden="true" />Completed</span>
              </div>
              <p class="text-xs text-crm-muted mt-1">{{ formatDate(entry.date, true) }}</p>
              <p v-if="entry.notes" class="text-sm text-crm-text-secondary mt-3 whitespace-pre-wrap break-words" :class="expanded.includes(entry.id) ? '' : 'line-clamp-3'">{{ entry.notes }}</p>
              <p class="text-[10px] text-crm-muted mt-3">{{ entry.actor?.name || 'Existing record' }}<span v-if="entry.detail"> · {{ entry.detail }}</span></p>
              <span class="block text-[10px] text-crm-accent mt-2">{{ expanded.includes(entry.id) ? 'Less' : 'Details' }}</span>
            </button>
            <button v-if="expanded.includes(entry.id) && entry.contact?.attachmentName" type="button" class="text-xs text-crm-accent mt-2" @click="downloadContact(entry.contact)">{{ entry.contact.attachmentName }}</button>
            </div>
          </div>
          <UiButton v-if="history.length > historyLimit" variant="ghost" size="sm" class="mt-3" @click="historyLimit += 5">Show more</UiButton>
        </UiCard>
      <LeadsQuoteHistory :lead-id="leadsStore.currentLead.id" :revision="leadsStore.currentLead.revision" />
    </div>

      </div>

      <!-- SIDEBAR COLUMN (30%) -->
      <div class="space-y-6">
        <UiCard title="Next Follow-up">
          <p v-if="isConverted" class="text-sm font-semibold text-emerald-700">Converted {{ formatDate(leadsStore.currentLead.convertedAt) }}</p>
          <p v-else class="text-sm font-semibold" :class="isOverdue ? 'text-crm-danger' : 'text-crm-text'">{{ dueLabel(leadsStore.currentLead.nextFollowUpDate) }}</p>
          <p class="text-xs text-crm-muted mt-2">Dates use Dubai time.</p>
          <p v-if="leadsStore.currentLead.closureReason" class="text-xs text-crm-text-secondary mt-3 whitespace-pre-wrap">Reason: {{ leadsStore.currentLead.closureReason }}</p>
          <UiButton v-if="canEdit && isClosed && !isConverted" variant="secondary" size="sm" class="mt-4" @click="openStage('CONTACTED')">Reopen Lead</UiButton>
        </UiCard>
        <!-- Assigned User -->
        <UiCard :title="ownerTitle" data-lead-owner>
          <p class="text-xs text-crm-muted mb-3">Created by {{ leadsStore.currentLead.createdBy?.name || 'Unknown (existing lead)' }}</p>
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3">
              <UiAvatar :name="leadsStore.currentLead.assignedTo?.name || 'U'" size="md" />
              <div>
                <p class="text-sm font-bold text-crm-text">{{ leadsStore.currentLead.assignedTo?.name || 'Unassigned' }}</p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <UiTakeButton v-if="!leadsStore.currentLead.assignedTo && canTake" type="lead" :id="leadsStore.currentLead.id" @taken="refreshLead" />
              <UiButton v-if="isAdminOrManager && authStore.hasPermission('leads', 'assign')" variant="ghost" size="sm" @click="startAssigning">{{ leadsStore.currentLead.assignedTo ? 'Change' : 'Assign' }}</UiButton>
            </div>
          </div>
          <UiTransfer type="lead" :id="leadsStore.currentLead.id" :owner-id="leadsStore.currentLead.assignedTo?.id" class="mt-3" @changed="refreshLead" />
          <div v-if="isAssigning" class="mt-4 space-y-3 pt-4 border-t border-crm-border">
            <p v-if="managesAccount" class="text-xs text-crm-muted">Choosing someone makes them the account manager of {{ account.name }} and moves its open leads. Unassigned affects only this lead.</p>
            <UiSelect v-model="newAssigneeId" :options="userOptions" placeholder="Select person" />
            <div class="flex justify-end gap-2">
              <UiButton variant="ghost" size="xs" @click="isAssigning = false">Cancel</UiButton>
              <UiButton size="xs" @click="saveAssignee" :loading="assigning">Save</UiButton>
            </div>
          </div>
        </UiCard>

        <!-- Other Company Inquiries -->
        <UiCard v-if="leadsStore.currentLead.relatedLeads?.length" title="Other Company Inquiries">
          <div class="space-y-2.5">
            <div
              v-for="rel in leadsStore.currentLead.relatedLeads"
              :key="rel.id"
              @click="navigateTo(`/leads/${rel.id}`)"
              class="p-3 rounded-xl border border-crm-border hover:border-crm-accent/50 hover:bg-crm-raised/40 transition-all cursor-pointer group"
            >
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-bold text-crm-text group-hover:text-crm-accent truncate">{{ rel.subject || rel.company }}</p>
                <span
                  v-if="rel.urgency === 'URGENT'"
                  class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200 shrink-0"
                >
                  Urgent
                </span>
              </div>
              <div class="flex items-center justify-between mt-1.5 text-[10px] text-crm-muted">
                <span class="font-bold uppercase">{{ rel.convertedAt ? 'CONVERTED' : rel.status }}</span>
                <span>{{ formatDate(rel.createdAt) }}</span>
              </div>
            </div>
          </div>
        </UiCard>

        <!-- Related Deals -->
        <UiCard title="Associated Deals">
          <div v-if="leadsStore.currentLead.deals?.length === 0" class="py-4 text-center">
            <p class="text-xs text-crm-muted italic">No deals created yet</p>
          </div>
          <div v-else class="space-y-3">
            <div 
              v-for="deal in leadsStore.currentLead.deals" 
              :key="deal.id" 
              @click="navigateTo(`/deals/${deal.id}`)"
              class="p-3.5 rounded-xl border border-crm-border hover:border-crm-accent/50 hover:bg-crm-raised/40 transition-all cursor-pointer group shadow-xs"
            >
              <div class="flex items-center justify-between">
                <p class="text-xs font-bold text-crm-text group-hover:text-crm-accent transition-colors">{{ deal.title }}</p>
                <ChevronRight class="w-3.5 h-3.5 text-crm-muted group-hover:text-crm-accent transition-colors shrink-0" />
              </div>
              <div class="flex items-center justify-between mt-1.5">
                <span class="text-[10px] text-crm-muted font-bold uppercase tracking-tight">{{ deal.stage?.name }}</span>
                <span class="text-xs font-black text-crm-accent">{{ currencyStore.formatCurrency(deal.value, currencyStore.codeFor(deal.branchId)) }}</span>
              </div>
              <div v-if="deal.expectedCloseDate" class="flex items-center gap-1 mt-2.5 pt-2 border-t border-crm-border/50">
                <Clock class="w-3 h-3 text-crm-muted" />
                <span class="text-[9px] font-bold text-crm-muted uppercase tracking-wider">Close: {{ formatDate(deal.expectedCloseDate) }}</span>
              </div>
            </div>
          </div>
        </UiCard>


      </div>
    </div>


    <!-- Modals -->
    <LeadsLeadFormModal
      v-model="showEditModal"
      :lead="leadsStore.currentLead"
      @saved="leadsStore.fetchLeadById($route.params.id)"
    />

<LeadsStageModal v-model="showStageModal" :lead="leadsStore.currentLead" :initial-status="stageTarget" @saved="refreshLead" />
    <LeadsFollowUpModal v-model="showFollowUpModal" :lead="leadsStore.currentLead" :initial-mode="followUpMode" @saved="refreshLead" />
    <DealsDealFormModal
      v-model="showConvertModal"
      :lead="leadsStore.currentLead"
      @saved="handleDealCreated"
    />



  </div>
  <div v-else-if="leadsStore.leadError" class="py-20 text-center space-y-4" role="alert" data-lead-error>
    <p class="text-sm text-crm-danger">{{ leadsStore.leadError }}</p>
    <div class="flex justify-center gap-2">
      <UiButton variant="secondary" size="sm" @click="refreshLead">Try again</UiButton>
      <UiButton variant="ghost" size="sm" @click="navigateTo('/leads')">Back to leads</UiButton>
    </div>
  </div>
  <div v-else class="flex flex-col items-center justify-center py-20">
    <UiSkeleton width="60px" height="60px" rounded="full" class="mb-4" />
    <UiSkeleton width="200px" height="24px" class="mb-2" />
    <UiSkeleton width="140px" height="16px" />
  </div>
</template>

<script setup>
import { dubaiToday, leadDate, dueLabel } from '~/utils/leadDates';
import { ChevronLeft, ChevronRight, Edit2, Plus, Clock, CreditCard, Check, Phone, MessageCircle, Users, Mail, CalendarPlus, ArrowRightLeft, StickyNote } from 'lucide-vue-next';
import { leadHistory } from '~/utils/leadHistory.mjs';


definePageMeta({
  middleware: 'auth'
});

const route = useRoute();
const leadsStore = useLeadsStore();
const authStore = useAuthStore();
const currencyStore = useCurrencyStore();
const toast = useToast();

const showEditModal = ref(false);
const historyLimit = ref(5);
const expanded = ref([]);
const history = computed(() => leadHistory(leadsStore.currentLead || {}));
const toggleEntry = id => { expanded.value = expanded.value.includes(id) ? expanded.value.filter(value => value !== id) : [...expanded.value, id]; };
const showConvertModal = ref(false);
const showStageModal = ref(false); const showFollowUpModal = ref(false); const stageTarget = ref('');
const followUpMode = ref('CONTACT');
const openFollowUp = mode => { followUpMode.value = mode; showFollowUpModal.value = true; };
const contactSummary = computed(() => [
  { key: 'CALL', label: 'Call', icon: Phone },
  { key: 'WHATSAPP', label: 'WhatsApp', icon: MessageCircle },
  { key: 'MEETING', label: 'Meeting', icon: Users },
  { key: 'EMAIL', label: 'Email', icon: Mail }
].map(channel => ({ ...channel, count: (leadsStore.currentLead?.followUps || []).filter(contact => contact.channel === channel.key).length })));
const historyIcon = entry => entry.contact ? contactSummary.value.find(channel => channel.key === entry.contact.channel)?.icon || MessageCircle : entry.id.startsWith('stage:') ? ArrowRightLeft : StickyNote;
const { canTake, isManager } = useAssignees();
// Agents take an unassigned lead before working on it.
const mayWork = computed(() => isManager.value || Boolean(leadsStore.currentLead?.assignedToId || leadsStore.currentLead?.assignedTo));
const canEdit = computed(() => mayWork.value && authStore.hasPermission('leads', 'edit'));
const canConvert = computed(() => mayWork.value && authStore.hasPermission('leads', 'convert_deal') && authStore.hasPermission('deals', 'create'));
const isClosed = computed(() => ['LOST', 'ARCHIVED'].includes(leadsStore.currentLead?.status));
const isConverted = computed(() => !!leadsStore.currentLead?.convertedAt);
const isOverdue = computed(() => leadsStore.currentLead?.nextFollowUpDate && leadDate(leadsStore.currentLead.nextFollowUpDate) < dubaiToday());
const openStage = (status) => { stageTarget.value = status || leadsStore.currentLead.status; showStageModal.value = true; };
const refreshLead = () => leadsStore.fetchLeadById(route.params.id);
const statusSaving = ref(false);
async function chooseStage(status) {
  if (!canEdit.value || statusSaving.value || isConverted.value) return;
  if (['FOLLOW_UP', 'LOST', 'ARCHIVED'].includes(status)) { openStage(status); return; }
  statusSaving.value = true;
  try {
    await leadsStore.changeStatus(leadsStore.currentLead.id, status, { expectedRevision: leadsStore.currentLead.revision });
    await refreshLead();
  } catch (err) { toast.showError(err.data?.message || 'Could not change the lead status. Refresh and try again.'); }
  finally { statusSaving.value = false; }
}
async function downloadContact(contact) {
  try {
    const config = useRuntimeConfig();
    const blob = await $fetch(`${config.public.apiBase}/leads/${route.params.id}/follow-ups/${contact.id}/attachment`, { headers: { Authorization: `Bearer ${authStore.token}` }, responseType: 'blob' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = contact.attachmentName; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) { toast.showError(err.data?.message || 'Attachment could not be downloaded'); }
}


const isAdminOrManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role));

// A customer's account manager owns its open leads; a closed lead keeps the owner it had.
const account = computed(() => leadsStore.currentLead?.linkedCustomer || leadsStore.currentLead?.customer || null);
const managesAccount = computed(() => Boolean(account.value && !isClosed.value && !isConverted.value));
const ownerTitle = computed(() => managesAccount.value && leadsStore.currentLead?.assignedTo ? 'Account Manager' : 'Lead Owner');
const isAssigning = ref(false);
const newAssigneeId = ref('');
const assigning = ref(false);
const users = ref([]);

const userOptions = computed(() => {
  return [{ label: 'Unassigned', value: UNASSIGNED }, ...users.value.map(u => ({ label: u.name, value: u.id }))];
});

const startAssigning = async () => {
  isAssigning.value = true;
  newAssigneeId.value = leadsStore.currentLead?.assignedToId || UNASSIGNED;
  if (users.value.length === 0) {
    try {
      const api = useApi();
      const res = await api.get('/users', { limit: 200, status: 'ACTIVE' });
      users.value = (res.data || res).filter(u => u.role !== 'EXTERNAL_ENGINEER');
    } catch (err) {
      console.error('Failed to load users', err);
    }
  }
};

const saveAssignee = async () => {
  assigning.value = true;
  try {
    await leadsStore.updateLead(route.params.id, { assignedToId: assigneeValue(newAssigneeId.value) ?? null });
    toast.showSuccess(newAssigneeId.value === UNASSIGNED ? 'Lead left unassigned' : managesAccount.value ? 'Account manager changed' : 'Lead owner changed');
    isAssigning.value = false;
    await leadsStore.fetchLeadById(route.params.id);
  } catch(err) {
    toast.showError(err.data?.message || err.response?._data?.message || 'Could not change the owner');
  } finally {
    assigning.value = false;
  }
};

const sourceLabelMap = ref({ MANUAL: 'Manual Entry', WHATSAPP: 'WhatsApp', IMPORT: 'External Import', WEB: 'Web Form' });
const infoFields = [
  { label: 'Email', key: 'email' },
  { label: 'Phone', key: 'phone' },
  { label: 'Brand Master', key: 'brand', getValue: (lead) => lead.brand?.name || '-' },
  { label: 'Industry', key: 'industry' },
  { label: 'City', key: 'city' },
  { label: 'Country', key: 'country' },
  { label: 'Lead Source', key: 'source', getValue: (lead) => sourceLabelMap.value[lead.source] || lead.source || '-' }
];


onMounted(async () => {
  const id = route.params.id;
  useApi().get('/lead-sources').then(list => {
    if (Array.isArray(list)) {
      const next = { ...sourceLabelMap.value };
      list.forEach(s => { if (s?.value && s?.label) next[s.value] = s.label; });
      sourceLabelMap.value = next;
    }
  }).catch(() => {});
  await leadsStore.fetchLeadById(id);

});

const formatDate = (date, includeTime = false) => {
  if (!date) return '-';
  const options = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Dubai' };
  if (includeTime) {
    options.hour = 'numeric';
    options.minute = 'numeric';
  }
  return new Date(date).toLocaleDateString('en-US', options);
};

const convertToDeal = () => {
  showConvertModal.value = true;
};

const handleDealCreated = async () => {
  try {
    await leadsStore.fetchLeadById(route.params.id);
  } catch (err) {
    console.error('Lead refresh failed:', err);
  }
};




</script>
