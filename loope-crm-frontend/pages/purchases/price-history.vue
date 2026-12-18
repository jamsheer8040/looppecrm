<template>
  <div class="space-y-6 pb-10">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <NuxtLink to="/purchases" class="text-sm text-crm-accent hover:underline">← Purchases</NuxtLink>
        <h1 class="text-2xl font-bold text-crm-text mt-1">Supplier Price History</h1>
        <p class="text-sm text-crm-muted mt-0.5">
          Recorded supplier quotes and manager-provided unit costs across quotations for future pricing checks.
        </p>
      </div>
      <div class="flex items-center gap-2">
        <NuxtLink to="/purchases/suppliers">
          <UiButton variant="secondary" size="sm">Suppliers Master</UiButton>
        </NuxtLink>
        <NuxtLink to="/quotes">
          <UiButton variant="secondary" size="sm">Quotes</UiButton>
        </NuxtLink>
      </div>
    </div>

    <!-- Summary Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div class="bg-white border border-crm-border rounded-xl p-4">
        <p class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Total Recorded Rates</p>
        <p class="text-2xl font-black text-crm-text mt-1 tabular-nums">{{ summary.totalRecords }}</p>
      </div>
      <div class="bg-white border border-crm-border rounded-xl p-4">
        <p class="text-[10px] font-black uppercase tracking-widest text-emerald-600">Supplier Quotes</p>
        <p class="text-2xl font-black text-emerald-700 mt-1 tabular-nums">{{ summary.supplierCount }}</p>
      </div>
      <div class="bg-white border border-crm-border rounded-xl p-4">
        <p class="text-[10px] font-black uppercase tracking-widest text-amber-600">Provided by Manager</p>
        <p class="text-2xl font-black text-amber-700 mt-1 tabular-nums">{{ summary.managerCount }}</p>
      </div>
      <div class="bg-white border border-crm-border rounded-xl p-4">
        <p class="text-[10px] font-black uppercase tracking-widest text-indigo-500">Unique Items Tracked</p>
        <p class="text-2xl font-black text-indigo-700 mt-1 tabular-nums">{{ summary.uniqueProducts }}</p>
      </div>
    </div>

    <!-- Filters -->
    <div class="bg-white border border-crm-border rounded-xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
      <div class="md:col-span-2">
        <UiInput
          v-model="filters.search"
          label="Search"
          placeholder="Product, supplier, quote #, or vendor ref…"
          @update:model-value="onFilterSearch"
        />
      </div>
      <UiSelect
        v-model="filters.costSource"
        label="Cost Source"
        :options="sourceOptions"
        @update:model-value="page = 1; load()"
      />
      <UiSelect
        v-model="filters.supplierId"
        label="Supplier"
        :options="supplierOptions"
        @update:model-value="page = 1; load()"
      />
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-xs font-bold text-crm-text mb-1">From</label>
          <input
            v-model="filters.fromDate"
            type="date"
            class="w-full bg-white border border-crm-border rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-crm-accent/20"
            @change="page = 1; load()"
          />
        </div>
        <div>
          <label class="block text-xs font-bold text-crm-text mb-1">To</label>
          <input
            v-model="filters.toDate"
            type="date"
            class="w-full bg-white border border-crm-border rounded-lg px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-crm-accent/20"
            @change="page = 1; load()"
          />
        </div>
      </div>
    </div>

    <p v-if="error" role="alert" class="text-sm text-crm-danger">
      {{ error }} <button class="underline font-semibold" @click="load">Retry</button>
    </p>
    <p v-else-if="loading" class="text-sm text-crm-muted">Loading supplier price history…</p>

    <UiCard v-else-if="!items.length">
      <p class="text-center text-crm-muted py-10 text-sm">
        No recorded supplier or manager unit costs found for the current filters.
      </p>
    </UiCard>

    <div v-else class="bg-white border border-crm-border rounded-xl overflow-hidden">
      <div class="px-5 py-3 text-xs text-crm-muted border-b border-crm-border flex items-center justify-between">
        <span>Showing {{ items.length }} of {{ total }} recorded cost entries</span>
        <span v-if="filters.costSource || filters.supplierId || filters.search || filters.fromDate || filters.toDate">
          <button type="button" class="text-crm-accent font-semibold hover:underline" @click="resetFilters">Clear Filters</button>
        </span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left min-w-[960px]">
          <thead class="bg-crm-raised text-[11px] font-bold text-crm-text-secondary uppercase tracking-wider">
            <tr>
              <th class="px-4 py-3 cursor-pointer select-none hover:text-crm-text" @click="toggleSort('quoteReceivedDate')">
                Received Date {{ sortMark('quoteReceivedDate') }}
              </th>
              <th class="px-4 py-3 cursor-pointer select-none hover:text-crm-text" @click="toggleSort('productName')">
                Product / Item {{ sortMark('productName') }}
              </th>
              <th class="px-4 py-3 cursor-pointer select-none hover:text-crm-text" @click="toggleSort('costSource')">
                Source {{ sortMark('costSource') }}
              </th>
              <th class="px-4 py-3 cursor-pointer select-none hover:text-crm-text" @click="toggleSort('supplierName')">
                Supplier / Provider {{ sortMark('supplierName') }}
              </th>
              <th class="px-4 py-3 text-right cursor-pointer select-none hover:text-crm-text" @click="toggleSort('unitCost')">
                Unit Cost {{ sortMark('unitCost') }}
              </th>
              <th class="px-4 py-3">Vendor Quote Ref &amp; Notes</th>
              <th class="px-4 py-3 cursor-pointer select-none hover:text-crm-text" @click="toggleSort('quoteNumber')">
                CRM Quote # {{ sortMark('quoteNumber') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-crm-border">
            <tr v-for="row in items" :key="row.id" class="hover:bg-crm-raised/20 transition-colors" data-price-history-row>
              <td class="px-4 py-3 whitespace-nowrap text-xs font-semibold text-crm-text">
                {{ formatDate(row.quoteReceivedDate) }}
              </td>
              <td class="px-4 py-3 font-semibold text-crm-text">
                {{ row.productName }}
              </td>
              <td class="px-4 py-3 whitespace-nowrap">
                <span
                  v-if="row.costSource === 'MANAGER'"
                  class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200"
                >
                  Provided by Manager
                </span>
                <span
                  v-else
                  class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                >
                  Supplier Quote
                </span>
              </td>
              <td class="px-4 py-3">
                <p class="font-medium text-crm-text">{{ row.supplierName }}</p>
                <p v-if="row.supplier?.phone || row.supplier?.email" class="text-[11px] text-crm-muted">
                  {{ [row.supplier.phone, row.supplier.email].filter(Boolean).join(' · ') }}
                </p>
              </td>
              <td class="px-4 py-3 text-right whitespace-nowrap font-black text-crm-text tabular-nums">
                {{ row.currency }} {{ formatMoney(row.unitCost) }}
              </td>
              <td class="px-4 py-3 text-xs text-crm-text-secondary max-w-xs">
                <p v-if="row.quoteRef" class="font-semibold text-crm-text">Ref: {{ row.quoteRef }}</p>
                <p v-if="row.notes" class="text-crm-muted truncate" :title="row.notes">{{ row.notes }}</p>
                <span v-if="!row.quoteRef && !row.notes" class="text-crm-muted">—</span>
              </td>
              <td class="px-4 py-3 whitespace-nowrap text-xs">
                <NuxtLink
                  v-if="row.quoteId"
                  :to="`/quotes/${row.quoteId}`"
                  class="font-bold text-crm-accent hover:underline"
                >
                  {{ row.quoteNumber || 'Open Quote' }}
                </NuxtLink>
                <span v-else class="text-crm-muted">{{ row.quoteNumber || '—' }}</span>
                <p v-if="row.createdBy?.name" class="text-[11px] text-crm-muted">{{ row.createdBy.name }}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="total > limit" class="flex items-center justify-end gap-4 text-sm">
      <UiButton variant="secondary" size="sm" :disabled="page === 1" @click="page--; load()">Previous</UiButton>
      <span class="text-xs font-semibold text-crm-muted">{{ page }} / {{ Math.ceil(total / limit) }}</span>
      <UiButton variant="secondary" size="sm" :disabled="page * limit >= total" @click="page++; load()">Next</UiButton>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue';

definePageMeta({ middleware: 'auth' });

const api = useApi();
const items = ref([]);
const suppliers = ref([]);
const summary = ref({ totalRecords: 0, supplierCount: 0, managerCount: 0, uniqueProducts: 0 });
const total = ref(0);
const page = ref(1);
const limit = 25;
const loading = ref(false);
const error = ref('');
const sortBy = ref('quoteReceivedDate');
const sortDir = ref('desc');

const filters = reactive({
  search: '',
  costSource: '',
  supplierId: '',
  fromDate: '',
  toDate: ''
});

const sourceOptions = [
  { label: 'All Sources', value: '' },
  { label: 'Supplier Quotes Only', value: 'SUPPLIER' },
  { label: 'Provided by Manager Only', value: 'MANAGER' }
];

const supplierOptions = computed(() => [
  { label: 'All Suppliers', value: '' },
  ...suppliers.value.map(s => ({ label: s.name, value: s.id }))
]);

let searchTimer;
function onFilterSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    load();
  }, 250);
}

function toggleSort(col) {
  if (sortBy.value === col) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
  } else {
    sortBy.value = col;
    sortDir.value = col === 'quoteReceivedDate' || col === 'unitCost' ? 'desc' : 'asc';
  }
  page.value = 1;
  load();
}

function sortMark(col) {
  if (sortBy.value !== col) return '';
  return sortDir.value === 'asc' ? '↑' : '↓';
}

function resetFilters() {
  Object.assign(filters, { search: '', costSource: '', supplierId: '', fromDate: '', toDate: '' });
  page.value = 1;
  load();
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await api.get('/purchases/price-history', {
      page: page.value,
      limit,
      sortBy: sortBy.value,
      sortDir: sortDir.value,
      search: filters.search.trim() || undefined,
      costSource: filters.costSource || undefined,
      supplierId: filters.supplierId || undefined,
      fromDate: filters.fromDate || undefined,
      toDate: filters.toDate || undefined
    });
    items.value = res?.items || [];
    total.value = res?.total || 0;
    if (res?.summary) summary.value = res.summary;
    if (Array.isArray(res?.suppliers)) suppliers.value = res.suppliers;
  } catch (e) {
    error.value = e?.data?.message || e?.message || 'Could not load supplier price history';
  } finally {
    loading.value = false;
  }
}

const formatDate = v => v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const formatMoney = v => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

onMounted(load);
onBeforeUnmount(() => clearTimeout(searchTimer));
</script>
