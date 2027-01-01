<template>
  <div class="py-6 min-h-screen pb-20 max-w-full">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
      <div>
        <h1 class="text-3xl font-bold text-crm-text tracking-tight">Quotes Dashboard</h1>
        <p class="text-crm-text-secondary mt-1">Manage deal proposals, discounts, and customer approvals.</p>
      </div>

      <div class="flex flex-col sm:flex-row items-center gap-3">
         <div class="relative w-full sm:w-64">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted" />
          <input 
            v-model="search"
            type="text" 
            placeholder="Search Quote # or Deal..." 
            class="w-full bg-white border border-crm-border rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all"
            @input="handleSearch"
          />
        </div>
        <UiButton v-if="isAdminOrManager" variant="secondary" :class="requiresApprovalFilter ? 'bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100' : ''" @click="toggleApprovalFilter">
          <template #leading><AlertTriangle class="w-4 h-4" /></template>
          Pending Initial Approvals
        </UiButton>

        <UiButton variant="secondary" data-quote-settings-btn @click="showColumnSettings = true">
          <template #leading><Settings class="w-4 h-4" /></template>
          Settings
        </UiButton>

        <UiButton @click="handleCreateQuote" :disabled="isAllBranchesView">
          <template #leading><Plus class="w-4 h-4" /></template>
          Create Quote
        </UiButton>
        <p v-if="isAllBranchesView" class="text-[10px] text-amber-600 font-semibold mt-1">Switch to a specific branch to create quotes</p>
      </div>
    </div>




    <!-- Data Table -->
    <UiTable
      :columns="columns"
      :items="quotesStore.quotes"
      :loading="quotesStore.loading"
      :total="quotesStore.totalQuotes"
      :page="page"
      :limit="limit"
      @update:page="handlePageChange"
      @row-click="navigateToQuote"
    >
      <template #cell-createdAt="{ item }">
        <span class="text-xs text-crm-muted font-medium">{{ formatDate(item.createdAt) }}</span>
      </template>

      <template #cell-quoteNumber="{ item }">
        <span class="font-bold text-crm-text">{{ item.quoteNumber }}</span>
      </template>


      <template #cell-deal="{ item }">
        <div v-if="item.dealId" class="inline-flex items-center gap-1.5">
          <span class="text-sm text-crm-text">{{ item.deal?.title }}</span>
          <button
            type="button"
            class="inline-flex items-center justify-center w-5 h-5 rounded-md text-crm-muted hover:text-crm-accent hover:bg-crm-accent/10 transition-colors cursor-pointer shrink-0"
            :title="`Open deal: ${item.deal?.title || 'Deal'}`"
            aria-label="Open associated deal"
            @click.stop="navigateTo(`/deals/${item.dealId}`)"
          >
            <ArrowUpRight class="w-3.5 h-3.5" />
          </button>
        </div>
        <span v-else class="text-sm text-crm-text-secondary" data-quote-no-deal>{{ item.lead?.customer?.name || item.lead?.company || [item.lead?.firstName, item.lead?.lastName].filter(Boolean).join(' ') }} <span class="text-[10px] text-crm-muted">(no deal)</span></span>
      </template>

      <template #cell-status="{ item }">
        <QuotesQuoteStatusPill :quote="item" size="sm" />
      </template>

      <template #cell-totalAmount="{ item }">
        <UiVatAmount :amount="item.totalAmount" :quote="item" align="right" class="font-bold" />
      </template>



      <template #cell-validUntil="{ item }">
        <span class="text-xs text-crm-muted">{{ formatDate(item.validUntil) }}</span>
      </template>

      <template #cell-createdBy="{ item }">
        <div class="flex items-center gap-2">
          <UiAvatar :name="item.createdBy?.name" size="xs" />
          <span class="text-sm font-medium">{{ item.createdBy?.name }}</span>
        </div>
      </template>

      <template #cell-assignedTo="{ item }">
        <span class="text-sm" :class="item.assignedTo ? '' : 'text-crm-muted'">{{ item.assignedTo?.name || 'Unassigned' }}</span>
      </template>
    </UiTable>

    <QuotesQuoteBuilderModal
      v-if="showCreateModal"
      v-model="showCreateModal"
      :customer-id="prefillCustomer?.id || null"
      :target-label="prefillCustomer?.label || ''"
      @saved="loadQuotes"
    />

    <QuotesQuoteColumnSettingsModal v-model="showColumnSettings" />

  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import { Search, AlertTriangle, ArrowUpRight, Plus, Settings } from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const quotesStore = useQuotesStore();
const authStore = useAuthStore();
const currencyStore = useCurrencyStore();
const router = useRouter();

const isAdminOrManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role));

const page = ref(1);
const limit = ref(20);
const search = ref('');
const searchTimeout = ref(null);
const requiresApprovalFilter = ref(false);
const showCreateModal = ref(false);
const showColumnSettings = ref(false);
const { isAllBranchesView, guardCreate } = useBranchGuard();

const handleCreateQuote = () => {
  if (!guardCreate()) return;
  showCreateModal.value = true;
};


const columns = [
  { key: 'createdAt', label: 'Created' },
  { key: 'quoteNumber', label: 'Quote #' },
  { key: 'deal', label: 'Deal' },
  { key: 'totalAmount', label: 'Amount', align: 'right' },

  { key: 'status', label: 'Status' },
  { key: 'validUntil', label: 'Valid Until' },
  { key: 'createdBy', label: 'Author' },
  { key: 'assignedTo', label: 'Assigned To' }
];

const loadQuotes = async () => {
  await quotesStore.fetchQuotes({
    page: page.value,
    limit: limit.value,
    search: search.value,
    requiresApproval: requiresApprovalFilter.value ? 'true' : undefined
  });
};


// Opened from a customer page (+ Quote): ?create=1&customerId=…&label=…
const prefillCustomer = ref(null);
onMounted(() => {
  const q = useRoute().query;
  if (q.create && q.customerId) { prefillCustomer.value = { id: String(q.customerId), label: String(q.label || '') }; showCreateModal.value = true; useRouter().replace('/quotes'); }
  quotesStore.fetchBuilderSettings();
  loadQuotes();
});

const handleSearch = () => {
  if (searchTimeout.value) clearTimeout(searchTimeout.value);
  searchTimeout.value = setTimeout(() => {
    page.value = 1;
    loadQuotes();
  }, 300);
};

const toggleApprovalFilter = () => {
  requiresApprovalFilter.value = !requiresApprovalFilter.value;
  page.value = 1;
  loadQuotes();
};

const handlePageChange = (newPage) => {
  page.value = newPage;
  loadQuotes();
};

const navigateToQuote = (quote) => {
  router.push(`/quotes/${quote.id}`);
};

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value);
};

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};
</script>
