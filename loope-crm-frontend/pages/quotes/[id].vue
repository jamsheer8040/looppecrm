<template>
  <div class="py-6 min-h-screen pb-20 max-w-full">

    <!-- Loading State -->
    <div v-if="loading" class="flex flex-col items-center justify-center py-20 gap-4">
      <div class="w-10 h-10 border-4 border-crm-accent border-t-transparent rounded-full animate-spin"></div>
      <p class="text-sm text-crm-muted">Loading quote...</p>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="flex flex-col items-center justify-center py-20">
      <p class="text-crm-danger font-bold">{{ error }}</p>
      <UiButton class="mt-4" @click="load">Retry</UiButton>
    </div>

    <!-- Quote Loaded -->
    <div v-else-if="quote">

      <!-- Top Action Bar -->
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3 mb-6 no-print">
        <div class="flex items-center gap-3 min-w-0">
          <NuxtLink to="/quotes" class="p-2 shrink-0 rounded-lg hover:bg-white border border-transparent hover:border-crm-border transition-all text-crm-muted">
            <ChevronLeft class="w-5 h-5" />
          </NuxtLink>
          <div class="min-w-0">
            <div class="flex items-center gap-2.5 flex-wrap">
              <h1 class="text-xl sm:text-2xl font-bold text-crm-text whitespace-nowrap">Quote #{{ quote.quoteNumber }}</h1>
              <QuotesQuoteStatusPill :quote="quote" size="md" class="no-print" />
            </div>
            <p class="text-xs text-crm-text-secondary mt-1 truncate">
              Created by {{ quote.createdBy?.name }} • Valid until {{ formatDate(quote.validUntil) }}
            </p>
          </div>
        </div>

        <!-- Action Buttons -->
        <div class="flex items-center gap-2 flex-wrap xl:justify-end no-print">
          <UiFlag type="quote" :id="quote.id" :label="quote.quoteNumber" />
          <PocsCreateButton source-type="QUOTE" :source-id="quote.id" />

          <!-- DRAFT actions -->
          <template v-if="quote.status === 'DRAFT'">
            <UiButton variant="secondary" size="sm" class="whitespace-nowrap" @click="showEditModal = true">
              <template #leading><Edit2 class="w-3.5 h-3.5" /></template>
              Edit Quote
            </UiButton>
            <UiButton
              size="sm"
              class="bg-indigo-600 hover:bg-indigo-700 text-white border-transparent whitespace-nowrap"
              :disabled="saving"
              @click="markAccepted"
            >
              <template #leading><CheckCircle2 class="w-3.5 h-3.5" /></template>
              Mark as Accepted
            </UiButton>
          </template>

          <!-- PENDING_APPROVAL actions -->
          <template v-if="quote.status === 'PENDING_APPROVAL'">
            <UiButton
              variant="secondary"
              size="sm"
              class="border-rose-200 text-rose-600 hover:bg-rose-50 whitespace-nowrap"
              :disabled="saving"
              @click="showRejectModal = true"
            >
              <template #leading><XCircle class="w-3.5 h-3.5" /></template>
              Reject
            </UiButton>
            <UiButton
              size="sm"
              class="bg-green-600 hover:bg-green-700 text-white border-transparent whitespace-nowrap"
              :disabled="saving"
              @click="handleApprove"
            >
              <template #leading><CheckCircle2 class="w-3.5 h-3.5" /></template>
              Approve Quote
            </UiButton>
          </template>

          <!-- APPROVED actions -->
          <UiButton
            v-if="quote.status === 'APPROVED'"
            size="sm"
            class="bg-indigo-600 hover:bg-indigo-700 text-white border-transparent whitespace-nowrap"
            :disabled="saving"
            @click="markAccepted"
          >
            <template #leading><CheckCircle2 class="w-3.5 h-3.5" /></template>
            Mark as Accepted
          </UiButton>

          <!-- Convert to Sales Order: enabled once Marked as Sent (or already ACCEPTED) -->
          <UiButton
            v-if="!hasOrder && (quote.status === 'ACCEPTED' || canMarkSent)"
            size="sm"
            :class="canConvertToOrder ? 'bg-green-600 hover:bg-green-700 text-white border-transparent whitespace-nowrap' : 'bg-slate-200 text-slate-500 border-transparent whitespace-nowrap cursor-not-allowed opacity-70'"
            :disabled="saving || !canConvertToOrder"
            :title="canConvertToOrder ? 'Convert quotation to Sales Order' : 'Click Mark as Sent first to enable Convert to Order'"
            data-convert-order-btn
            @click="canConvertToOrder && handleConvertToOrder()"
          >
            <template #leading><ShoppingCart class="w-3.5 h-3.5" /></template>
            Convert to Order
          </UiButton>

          <!-- View Order (if converted) -->
          <UiButton
            v-if="hasOrder"
            variant="secondary"
            size="sm"
            class="bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 whitespace-nowrap"
            @click="quote.salesorder?.[0]?.id && router.push(`/orders/${quote.salesorder[0].id}`)"
          >
            <template #leading><Briefcase class="w-3.5 h-3.5" /></template>
            View Sales Order
          </UiButton>

          <!-- Sent marker: staff confirm they shared the current version -->
          <UiButton
            v-if="canMarkSent && !hasOrder"
            variant="secondary"
            size="sm"
            class="whitespace-nowrap"
            :class="quote.sentAt ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-50 cursor-default' : ''"
            :disabled="saving || Boolean(quote.sentAt)"
            :title="quote.sentAt ? `Marked Sent by ${quote.sentBy?.name || 'staff'} on ${formatDateTime(quote.sentAt)}` : 'Confirm you shared this quotation'"
            data-mark-sent
            @click="!quote.sentAt && openSentModal()"
          >
            <template #leading>
              <CheckCircle2 v-if="quote.sentAt" class="w-3.5 h-3.5 text-sky-600" />
              <Send v-else class="w-3.5 h-3.5" />
            </template>
            {{ quote.sentAt ? 'Marked as Sent' : 'Mark as Sent' }}
          </UiButton>

          <!-- Templates panel toggle -->
          <UiButton variant="secondary" size="sm" class="whitespace-nowrap" :class="showTemplates ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : ''" :aria-pressed="showTemplates" data-templates-toggle @click="showTemplates = !showTemplates">
            <template #leading><LayoutTemplate class="w-3.5 h-3.5" /></template>
            Templates
          </UiButton>

          <!-- Always: PDF -->
          <UiButton variant="secondary" size="sm" class="whitespace-nowrap" :loading="downloadingPdf" @click="handlePrint">
            <template #leading><Printer class="w-3.5 h-3.5" /></template>
            PDF
          </UiButton>

          <!-- Admin Recall (Only if not converted) -->
          <UiButton 
            v-if="['ACCEPTED', 'APPROVED', 'REJECTED'].includes(quote.status) && (auth.isAdmin || auth.user?.role === 'MANAGER') && !hasOrder"
            variant="secondary" 
            size="sm"
            class="text-crm-muted hover:text-crm-accent whitespace-nowrap no-print"
            @click="handleRecall"
          >
            <template #leading><RefreshCw class="w-3.5 h-3.5" /></template>
            Recall to Draft
          </UiButton>

          <!-- DELETE (only DRAFT/REJECTED) -->
          <UiButton 
            v-if="quote.status === 'DRAFT' || quote.status === 'REJECTED'"
            variant="ghost" 
            size="sm"
            class="text-rose-500 hover:bg-rose-50 whitespace-nowrap"
            @click="handleDelete"
          >
            <template #leading><Trash2 class="w-3.5 h-3.5" /></template>
            Delete
          </UiButton>
        </div>
      </div>

      <!-- Assigned person: staff only -->
      <div class="mb-6 bg-white rounded-2xl border border-crm-border p-4 max-w-sm no-print" data-quote-assignee>
        <p class="text-xs text-crm-muted mb-2">Assigned to</p>
        <UiAssigneePicker :person="quote.assignedTo" :can-change="['SUPER', 'ADMIN', 'MANAGER'].includes(auth.user?.role) && auth.hasPermission('quotes', 'edit')" take-type="quote" :take-id="quote.id" :save="saveAssignee" @taken="load" />
        <UiTransfer type="quote" :id="quote.id" :owner-id="quote.assignedTo?.id" class="mt-3" @changed="load" />
      </div>

      <!-- Status Timeline -->
      <div class="mb-8 no-print">
        <QuotesQuoteStatusTimeline :status="quote.status" :requiresApproval="quote.requiresApproval" />
      </div>

      <!-- REJECTED Banner -->
      <div v-if="quote.status === 'REJECTED'" class="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 no-print">
        <XCircle class="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
        <div>
          <p class="text-sm font-bold text-rose-800">Quote Rejected</p>
          <p class="text-xs text-rose-600 mt-1">{{ quote.notes || 'No rejection reason provided.' }}</p>
        </div>
      </div>

      <!-- CONVERTED Banner -->
      <div v-if="hasOrder" class="mb-6 p-4 bg-indigo-50 border border-indigo-100 rounded-xl flex items-center justify-between no-print">
        <div class="flex items-center gap-3">
          <CheckCircle2 class="w-5 h-5 text-indigo-500" />
          <div>
            <p class="text-sm font-bold text-indigo-800">Converted to Sales Order</p>
            <p class="text-xs text-indigo-600">This quote is locked and linked to order #{{ quote.salesorder[0].orderNumber }}.</p>
          </div>
        </div>
        <UiButton variant="ghost" size="sm" class="text-indigo-600 hover:bg-indigo-100" @click="router.push(`/orders/${quote.salesorder[0].id}`)">
          Open Order
        </UiButton>
      </div>

      <!-- Printable Quote Body -->
      <div class="flex flex-col xl:flex-row gap-6 items-start">
      <div class="flex-1 min-w-0 w-full">
      <!-- The quotation as the customer receives it (same content and layout as the PDF) -->
      <div v-if="!doc" class="bg-white rounded-2xl border border-crm-border p-8"><UiSkeleton class="h-96 w-full" /></div>
      <QuotesQuoteDocumentPreview v-else :doc="doc" :template="selectedTemplate" :logo-url="logoUrl" :deal-id="quote.dealId || ''" printable />

      <p v-if="quote.currency" class="mt-4 bg-indigo-50/60 border border-indigo-100 rounded-2xl px-4 py-3 text-sm text-crm-text no-print max-w-[900px] mx-auto" data-quote-conversion>
        The customer is quoted <strong>{{ currencyStore.formatIn(quote.currency, quote.currencyTotal) }}</strong>. The sales order {{ hasOrder ? 'is' : 'will be' }} <strong>{{ fmtCurrency(quote.totalAmount) }}</strong>.
        <span class="block text-xs text-crm-muted mt-0.5">Before VAT, at {{ currencyStore.rateText(quote.currency, baseCurrency, quote.exchangeRate) }}. This note is for staff only.</span>
      </p>

      <!-- Internal pricing: staff only, never on the customer document -->
      <details v-if="quote && internalItems.length" class="mt-4 bg-white rounded-2xl border border-crm-border p-4 no-print max-w-[900px] mx-auto" data-internal-pricing>
        <summary class="cursor-pointer text-sm font-semibold text-crm-text">Internal pricing <span class="text-xs font-normal text-crm-muted">(cost, discount and margin{{ quote.currency ? ` in ${baseCurrency}` : '' }}, not shown to the customer)</span></summary>
        <div class="overflow-x-auto mt-3">
          <table class="w-full text-sm">
            <thead><tr class="text-xs text-crm-muted text-left border-b border-crm-border"><th class="p-2">Product</th><th class="p-2 text-right">Qty</th><th class="p-2 text-right">Cost</th><th class="p-2">Cost Source</th><th class="p-2 text-right">Unit Price</th><th class="p-2 text-right">Disc %</th><th class="p-2 text-right">Total</th><th class="p-2 text-right">Margin</th></tr></thead>
            <tbody>
              <tr v-for="item in internalItems" :key="item.id" class="border-b border-crm-border/60">
                <td class="p-2"><span class="font-medium">{{ item.productName }}</span><span v-if="item.sectionTitle" class="text-xs text-crm-muted"> · {{ item.sectionTitle }}</span></td>
                <td class="p-2 text-right">{{ item.quantity }}</td>
                <td class="p-2 text-right">{{ fmtCurrency(item.unitCost) }}</td>
                <td class="p-2 text-xs">
                  <template v-if="item.costSource === 'MANAGER'">
                    <span class="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">Manager</span>
                    <span v-if="item.supplierQuoteDate" class="text-crm-muted ml-1">· {{ formatDate(item.supplierQuoteDate) }}</span>
                  </template>
                  <template v-else-if="item.costSource === 'SUPPLIER'">
                    <span class="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">{{ item.supplier?.name || 'Supplier' }}</span>
                    <span v-if="item.supplierQuoteDate" class="text-crm-muted ml-1">· {{ formatDate(item.supplierQuoteDate) }}</span>
                  </template>
                  <span v-else class="text-crm-muted">—</span>
                </td>
                <td class="p-2 text-right">{{ fmtCurrency(item.unitPrice) }}</td>
                <td class="p-2 text-right">{{ Number(item.discountPercent) }}%</td>
                <td class="p-2 text-right">{{ fmtCurrency(item.totalPrice) }}</td>
                <td class="p-2 text-right"><span class="font-bold border px-2 py-0.5 rounded text-xs" :class="marginBadge(item.margin)">{{ Number(item.margin).toFixed(1) }}%</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="Number(quote.discountPercent)" class="text-xs text-crm-muted mt-2">Total discount: {{ Number(quote.discountPercent).toFixed(1) }}%{{ Number(quote.globalDiscount) ? ` (including ${Number(quote.globalDiscount)}% global discount)` : '' }}</p>
      </details>
      </div>

      <!-- Quotation templates (choose the PDF layout) -->
      <aside v-if="showTemplates" class="w-full xl:w-72 shrink-0 bg-white rounded-2xl shadow-sm border border-crm-border p-5 no-print xl:sticky xl:top-6" data-templates-panel>
        <div class="flex items-center justify-between mb-1">
          <h3 class="text-sm font-bold text-crm-text">Templates</h3>
          <button type="button" class="p-1 rounded text-crm-muted hover:text-crm-text" aria-label="Close templates" @click="showTemplates = false"><XCircle class="w-4 h-4" /></button>
        </div>
        <p class="text-xs text-crm-muted mb-4">Choose your preferred quotation layout. It stays active across your quotes until you switch it.</p>
        <div class="space-y-3">
          <button v-for="t in quoteTemplates" :key="t.id" type="button"
            class="w-full text-left rounded-xl border p-3 transition-colors"
            :class="selectedTemplate === t.id ? 'border-crm-accent bg-indigo-50/60 ring-2 ring-crm-accent/20' : 'border-crm-border hover:border-crm-accent/50'"
            :aria-pressed="selectedTemplate === t.id" :data-template="t.id" @click="chooseTemplate(t.id)">
            <DocumentsTemplatePreview :variant="t.id" document-type="quotation" :doc="doc" :logo-url="logoUrl" :size-scale="0.55" class="mb-2.5" />
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-semibold text-crm-text">{{ t.name }}</span>
              <span class="flex items-center gap-1.5 shrink-0">
                <span v-if="defaultTemplate === t.id" class="text-[10px] font-bold text-crm-muted uppercase">Default</span>
                <CheckCircle2 v-if="selectedTemplate === t.id" class="w-4 h-4 text-crm-accent" />
              </span>
            </div>
            <p class="text-xs text-crm-muted mt-1">{{ t.description }}</p>
          </button>
        </div>
        <UiButton class="w-full mt-4" :loading="downloadingPdf" @click="handlePrint">
          <template #leading><Printer class="w-4 h-4" /></template>
          Download PDF
        </UiButton>
      </aside>
      </div>

      <!-- Sharing history (not printed) -->
      <div v-if="quote.events?.length" class="mt-6 bg-white rounded-2xl shadow-sm border border-crm-border p-6 no-print" data-quote-sharing-history>
        <h3 class="text-sm font-bold text-crm-text mb-4">Sharing History</h3>
        <div v-for="event in quote.events" :key="event.id" class="py-3 border-b border-crm-border last:border-0 first:pt-0 last:pb-0 flex items-start gap-3">
          <component :is="event.type === 'SENT' ? Send : RefreshCw" class="w-4 h-4 mt-0.5 shrink-0" :class="event.type === 'SENT' ? 'text-sky-600' : 'text-crm-muted'" aria-hidden="true" />
          <div class="min-w-0">
            <p class="text-sm font-semibold text-crm-text">
              {{ event.type === 'SENT' ? `Marked Sent · ${channelLabel(event.channel)}` : 'Sent marker cleared' }}
            </p>
            <p class="text-xs text-crm-muted mt-0.5">{{ event.actor?.name || 'Staff' }} · {{ formatDateTime(event.createdAt) }}</p>
            <p v-if="event.note" class="text-xs text-crm-text-secondary mt-1 whitespace-pre-wrap break-words">{{ event.note }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Mark Sent Modal -->
    <UiModal v-model="showSentModal" title="Mark Quotation as Sent" size="md">
      <div class="space-y-4">
        <p class="text-sm text-crm-text-secondary">Confirm that you shared this quotation with the customer. This records sharing only; it does not confirm delivery or acceptance.</p>
        <UiSelect v-model="sentForm.channel" label="Shared via" :options="sentChannels" />
        <textarea
          v-model="sentForm.note"
          rows="3"
          maxlength="1000"
          placeholder="Optional note (e.g. sent to purchasing@customer)"
          class="w-full bg-white border border-crm-border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
        ></textarea>
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="showSentModal = false">Cancel</UiButton>
        <UiButton :disabled="!sentForm.channel || saving" :loading="saving" @click="confirmSent">Mark as Sent</UiButton>
      </template>
    </UiModal>

    <!-- Edit Modal -->
    <QuotesQuoteBuilderModal
      v-if="quote"
      v-model="showEditModal"
      :deal-id="quote.dealId"
      :quote-id="quote.id"
      :deal="quote.deal"
      :target-label="quote.lead?.customer?.name || quote.lead?.company || [quote.lead?.firstName, quote.lead?.lastName].filter(Boolean).join(' ')"
      @saved="load"
    />

    <!-- Delete Confirmation Modal -->
    <UiConfirmModal
      v-model="showDeleteModal"
      title="Delete Quote"
      message="Are you sure you want to delete this quote? This action cannot be undone."
      confirmLabel="Delete Quote"
      variant="danger"
      :loading="saving"
      @confirm="confirmDelete"
    />

    <!-- Recall Confirmation Modal -->
    <UiConfirmModal
      v-model="showRecallModal"
      title="Recall Quote to Draft"
      message="Are you sure you want to recall this quote to Draft? This will allow you to edit the quote again."
      confirmLabel="Recall to Draft"
      variant="warning"
      :loading="saving"
      @confirm="confirmRecall"
    />

    <!-- Reject Modal -->
    <UiModal v-model="showRejectModal" title="Reject Quote" size="md">
      <div class="space-y-4">
        <p class="text-sm text-crm-text-secondary">Provide a reason for rejecting this quote. This will be visible to the agent.</p>
        <textarea
          v-model="rejectReason"
          rows="3"
          placeholder="Reason for rejection..."
          class="w-full bg-white border border-crm-border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-200 focus:border-rose-400"
        ></textarea>
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="showRejectModal = false">Cancel</UiButton>
        <UiButton
          class="bg-rose-600 hover:bg-rose-700 text-white border-transparent"
          :disabled="!rejectReason.trim() || saving"
          @click="handleReject"
        >
          Confirm Rejection
        </UiButton>
      </template>
    </UiModal>

  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { 
  ChevronLeft, Printer, Edit2, Trash2, 
  ShoppingCart, CheckCircle2, XCircle, RefreshCw,
  Briefcase, Send, LayoutTemplate
} from 'lucide-vue-next';

definePageMeta({ middleware: 'auth' });

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const quotesStore = useQuotesStore();
const currencyStore = useCurrencyStore();
const toast = useToast();

// ─── Local state ────────────────────────────────────────────────────────────
const loading = ref(true);
const error = ref(null);
const saving = ref(false);
const showEditModal = ref(false);
const showDeleteModal = ref(false);
const showRecallModal = ref(false);
const showRejectModal = ref(false);
const rejectReason = ref('');
const showSentModal = ref(false);
const sentForm = reactive({ channel: 'EMAIL', note: '', requestKey: '' });
const sentChannels = [
  { label: 'Email', value: 'EMAIL' },
  { label: 'WhatsApp', value: 'WHATSAPP' },
  { label: 'In person', value: 'IN_PERSON' },
  { label: 'Other', value: 'OTHER' }
];
const channelLabel = value => sentChannels.find(c => c.value === value)?.label || value || 'Unspecified';
const newRequestKey = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`);

// ─── Quote data from store ───────────────────────────────────────────────────
const quote = computed(() => quotesStore.currentQuote);
const hasOrder = computed(() => Boolean(quote.value?.orderedAt) || (quote.value?.salesorder && quote.value.salesorder.length > 0));
// Mirrors the server rule: shareable once approval is not pending or refused.
const canMarkSent = computed(() => !!quote.value && auth.hasPermission('quotes', 'edit') &&
  (['APPROVED', 'ACCEPTED'].includes(quote.value.status) || (quote.value.status === 'DRAFT' && !quote.value.requiresApproval)));
const canConvertToOrder = computed(() => !!quote.value && !hasOrder.value &&
  (quote.value.status === 'ACCEPTED' || (Boolean(quote.value.sentAt) && canMarkSent.value)));

// ─── Load ────────────────────────────────────────────────────────────────────
const saveAssignee = async assignedToId => {
  const saved = await useApi().patch(`/quotes/${quote.value.id}/assignee`, { assignedToId });
  quote.value.assignedTo = saved.assignedTo;
};

const load = async () => {
  loading.value = true;
  error.value = null;
  try {
    await quotesStore.fetchQuoteById(route.params.id);
  } catch (e) {
    error.value = e.message || 'Failed to load quote.';
  } finally {
    loading.value = false;
  }
};

onMounted(load);

// ─── Computed helpers ────────────────────────────────────────────────────────
const subTotal = computed(() => {
  if (!quote.value) return 0;
  if (quote.value.mode === 'SECTIONED') {
    return (quote.value.sections || []).reduce((sum, section) => {
      return sum + Number(section.sectionTotal || 0);
    }, 0);
  }
  return (quote.value.items || []).reduce((s, i) => s + Number(i.quantity) * Number(i.unitPrice), 0);
});

const statusClass = computed(() => {
  const s = quote.value?.status;
  if (s === 'DRAFT') return 'bg-slate-100 text-slate-600';
  if (s === 'PENDING_APPROVAL') return 'bg-amber-100 text-amber-700';
  if (s === 'APPROVED') return 'bg-green-100 text-green-700';
  if (s === 'ACCEPTED') return 'bg-indigo-100 text-indigo-700';
  if (s === 'REJECTED') return 'bg-rose-100 text-rose-700';
  return 'bg-slate-100 text-slate-600';
});

// ─── Formatting ──────────────────────────────────────────────────────────────
const baseCurrency = computed(() => currencyStore.codeFor(quote.value?.branchId)); // costs and the sales order are in it
const fmtCurrency = (val) => {
  return currencyStore.formatCurrency(val, baseCurrency.value, 2);
};

const formatDate = (d) => {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};

const marginBadge = (m) => {
  const v = Number(m);
  if (v < 10) return 'bg-rose-50 border-rose-200 text-rose-600';
  if (v < 25) return 'bg-amber-50 border-amber-200 text-amber-600';
  return 'bg-green-50 border-green-200 text-green-600';
};

// ─── Actions ─────────────────────────────────────────────────────────────────
const handleApprove = async () => {
  saving.value = true;
  try {
    await quotesStore.approveQuote(quote.value.id);
    await load();
    toast.showSuccess('Quote approved successfully!');
  } catch (e) {
    toast.showError(e.message || 'Approval failed');
  } finally {
    saving.value = false;
  }
};

const handleReject = async () => {
  saving.value = true;
  try {
    await quotesStore.rejectQuote(quote.value.id, rejectReason.value);
    showRejectModal.value = false;
    rejectReason.value = '';
    await load();
    toast.showSuccess('Quote rejected.');
  } catch (e) {
    toast.showError(e.message || 'Rejection failed');
  } finally {
    saving.value = false;
  }
};

const markAccepted = async () => {
  saving.value = true;
  try {
    await quotesStore.acceptQuote(quote.value.id);
    await load();
    toast.showSuccess('Quote marked as Accepted!');
  } catch (e) {
    toast.showError(e.message || 'Failed to accept quote');
  } finally {
    saving.value = false;
  }
};

const handleConvertToOrder = async () => {
  saving.value = true;
  try {
    const order = await quotesStore.convertToOrder(quote.value.id);
    toast.showSuccess('Converted to Sales Order!');
    router.push(`/orders/${order.id}`);
  } catch (e) {
    toast.showError(e.message || 'Conversion failed');
  } finally {
    saving.value = false;
  }
};

const openSentModal = () => {
  sentForm.channel = 'EMAIL';
  sentForm.note = '';
  // One key per dialog opening, so a retried submit cannot record the share twice.
  sentForm.requestKey = newRequestKey();
  showSentModal.value = true;
};

const confirmSent = async () => {
  saving.value = true;
  try {
    await quotesStore.markSent(quote.value.id, { channel: sentForm.channel, note: sentForm.note.trim() || undefined, requestKey: sentForm.requestKey });
    showSentModal.value = false;
  } catch (e) {
    toast.showError(e.data?.message || e.message || 'Could not mark the quotation as Sent');
    if (e.status === 409 || e.statusCode === 409) await load();
  } finally {
    saving.value = false;
  }
};

const formatDateTime = d => d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

// Downloads the customer-facing quotation PDF generated by the server.
const api = useApi();

// The customer-facing quotation, built by the server exactly as in the PDF.
const doc = ref(null);
const logoUrl = ref('/api/company-logo');
const money = v => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const loadDocument = async () => {
  if (!quote.value?.id) return;
  try { doc.value = await api.get(`/quotes/${quote.value.id}/document`); logoUrl.value = `/api/company-logo?v=${Date.now()}`; }
  catch { doc.value = null; }
};
watch(() => quote.value && [quote.value.id, quote.value.updatedAt, quote.value.status, quote.value.notes], loadDocument, { immediate: true });
const internalItems = computed(() => {
  const q = quote.value; if (!q) return [];
  return q.mode === 'SECTIONED' ? (q.sections || []).flatMap(s => (s.items || []).map(i => ({ ...i, sectionTitle: s.title }))) : (q.items || []);
});
const downloadingPdf = ref(false);
// Templates come from Settings → Document Templates; each user can pick and keep their own style.
const showTemplates = ref(true);
const quoteTemplates = ref([]);
const defaultTemplate = ref('');
const selectedTemplate = ref('standard');
onMounted(async () => {
  try {
    const types = await api.get('/document-templates');
    const quotation = (types || []).find(t => t.id === 'quotation');
    quoteTemplates.value = quotation?.templates || [];
    defaultTemplate.value = quotation?.defaultTemplate || 'standard';
    selectedTemplate.value = quotation?.userTemplate || defaultTemplate.value;
  } catch { /* the server default is used when no template is sent */ }
});
const chooseTemplate = async id => {
  if (selectedTemplate.value === id) return;
  selectedTemplate.value = id;
  try {
    await api.put('/document-templates/quotation/preference', { templateId: id });
  } catch {
    toast.showError('Could not save your template preference');
  }
};
const handlePrint = async () => {
  if (downloadingPdf.value || !quote.value) return;
  downloadingPdf.value = true;
  let url;
  try {
    const blob = await api.getBlob(`/quotes/${quote.value.id}/pdf${selectedTemplate.value ? `?template=${encodeURIComponent(selectedTemplate.value)}` : ''}`);
    url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Quotation_${quote.value.quoteNumber}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (e) {
    toast.showError(e.data?.message || 'Could not download the quotation PDF');
  } finally {
    downloadingPdf.value = false;
    if (url) setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
};

const handleRecall = () => {
  showRecallModal.value = true;
};

const confirmRecall = async () => {
  saving.value = true;
  try {
    await quotesStore.recallQuote(quote.value.id);
    showRecallModal.value = false;
    await load();
  } catch (e) {
    toast.showError(e.message || 'Recall failed');
  } finally {
    saving.value = false;
  }
};

const handleDelete = () => {
  showDeleteModal.value = true;
};

const confirmDelete = async () => {
  saving.value = true;
  try {
    await quotesStore.deleteQuote(quote.value.id);
    showDeleteModal.value = false;
    router.push(quote.value.dealId ? `/deals/${quote.value.dealId}` : '/quotes');
  } catch (e) {
    toast.showError(e.message || 'Delete failed');
  } finally {
    saving.value = false;
  }
};
</script>

<style>
@media print {
  .no-print { display: none !important; }
  body { background: white !important; padding: 0 !important; margin: 0 !important; }
  main { padding: 0 !important; margin: 0 !important; }
  #printable-quote { 
    box-shadow: none !important; 
    border: none !important; 
    padding: 0 !important;
    margin: 0 !important;
    width: 100% !important;
  }
  .px-6, .md:px-10, .lg:px-16 { padding: 0 !important; }
  .max-w-7xl { max-width: none !important; }
}
</style>
