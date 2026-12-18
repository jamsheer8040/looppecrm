<template>
  <UiModal
    :model-value="modelValue"
    :title="`Item Price History${itemName ? ` — ${itemName}` : ''}`"
    size="xl"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="space-y-4">
      <!-- Search & Classification Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border"
            :class="activeTab === 'ALL' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-crm-text border-crm-border hover:bg-crm-raised'"
            @click="activeTab = 'ALL'"
          >
            All ({{ fromQuotations.length + fromPurchaseOrders.length }})
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border"
            :class="activeTab === 'QUOTATION' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-crm-text border-crm-border hover:bg-crm-raised'"
            @click="activeTab = 'QUOTATION'"
          >
            From Quotations ({{ fromQuotations.length }})
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border"
            :class="activeTab === 'PO' ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-crm-text border-crm-border hover:bg-crm-raised'"
            @click="activeTab = 'PO'"
          >
            From Purchase Orders ({{ fromPurchaseOrders.length }})
          </button>
        </div>

        <form class="flex items-center gap-2" @submit.prevent="loadHistory">
          <div class="relative">
            <Search class="w-3.5 h-3.5 text-crm-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Refine item name / SKU..."
              class="bg-white border border-crm-border rounded-lg pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
            />
          </div>
          <UiButton type="submit" size="sm" variant="secondary" :loading="loading">Search</UiButton>
        </form>
      </div>

      <p v-if="error" role="alert" class="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
        {{ error }}
      </p>
      <div v-else-if="loading" class="py-8 text-center text-sm text-crm-muted">
        Loading price history from Quotations &amp; Purchase Orders...
      </div>

      <div v-else class="space-y-5">
        <!-- Classification 1: From Quotations -->
        <section v-if="activeTab === 'ALL' || activeTab === 'QUOTATION'" class="space-y-2" data-history-quotations>
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800">
                From Quotations
              </span>
              <span class="text-xs text-crm-muted">Supplier quotes &amp; manager rates recorded during quotation creation</span>
            </div>
            <span class="text-xs font-semibold text-crm-muted">{{ fromQuotations.length }} record(s)</span>
          </div>

          <div v-if="!fromQuotations.length" class="border border-dashed border-crm-border rounded-xl py-5 text-center text-xs text-crm-muted">
            No previous quotation pricing recorded for "{{ searchQuery || itemName }}".
          </div>
          <div v-else class="overflow-x-auto rounded-xl border border-crm-border bg-white">
            <table class="w-full text-xs text-left">
              <thead class="bg-crm-raised/70 text-[10px] uppercase tracking-wider font-bold text-crm-muted">
                <tr>
                  <th class="px-3 py-2">Received Date</th>
                  <th class="px-3 py-2">Item Name</th>
                  <th class="px-3 py-2">Source Type</th>
                  <th class="px-3 py-2">Supplier / Provider</th>
                  <th class="px-3 py-2 text-right">Unit Cost</th>
                  <th class="px-3 py-2">Quote # / Ref</th>
                  <th class="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-crm-border">
                <tr v-for="q in fromQuotations" :key="q.id" class="hover:bg-crm-raised/20">
                  <td class="px-3 py-2.5 whitespace-nowrap font-semibold text-crm-text">{{ formatDate(q.date) }}</td>
                  <td class="px-3 py-2.5 font-medium text-crm-text">{{ q.productName }}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap">
                    <span
                      v-if="q.costSource === 'MANAGER'"
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200"
                    >
                      Provided by Manager
                    </span>
                    <span
                      v-else
                      class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      Supplier Quote
                    </span>
                  </td>
                  <td class="px-3 py-2.5 font-medium text-crm-text">{{ q.supplierName }}</td>
                  <td class="px-3 py-2.5 text-right whitespace-nowrap font-black text-crm-text tabular-nums">
                    {{ q.currency }} {{ formatMoney(q.unitCost) }}
                  </td>
                  <td class="px-3 py-2.5">
                    <NuxtLink v-if="q.quoteId" :to="`/quotes/${q.quoteId}`" target="_blank" class="font-bold text-crm-accent hover:underline">
                      {{ q.quoteNumber || 'View Quote' }}
                    </NuxtLink>
                    <span v-else class="text-crm-muted">{{ q.quoteNumber || '—' }}</span>
                    <p v-if="q.vendorRef" class="text-[10px] text-crm-muted">Ref: {{ q.vendorRef }}</p>
                    <p v-if="q.notes" class="text-[10px] text-crm-muted truncate max-w-[160px]" :title="q.notes">{{ q.notes }}</p>
                  </td>
                  <td class="px-3 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      class="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white font-bold transition-colors"
                      @click="applyPrice(q.unitCost)"
                    >
                      Use Rate
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Classification 2: From Purchase Orders -->
        <section v-if="activeTab === 'ALL' || activeTab === 'PO'" class="space-y-2" data-history-purchase-orders>
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-100 text-sky-800">
                From Purchase Orders
              </span>
              <span class="text-xs text-crm-muted">Historical unit costs ordered on previous POs</span>
            </div>
            <span class="text-xs font-semibold text-crm-muted">{{ fromPurchaseOrders.length }} record(s)</span>
          </div>

          <div v-if="!fromPurchaseOrders.length" class="border border-dashed border-crm-border rounded-xl py-5 text-center text-xs text-crm-muted">
            No previous Purchase Order entries found for "{{ searchQuery || itemName }}".
          </div>
          <div v-else class="overflow-x-auto rounded-xl border border-crm-border bg-white">
            <table class="w-full text-xs text-left">
              <thead class="bg-crm-raised/70 text-[10px] uppercase tracking-wider font-bold text-crm-muted">
                <tr>
                  <th class="px-3 py-2">PO Date</th>
                  <th class="px-3 py-2">Item Name</th>
                  <th class="px-3 py-2">PO # &amp; Status</th>
                  <th class="px-3 py-2">Supplier</th>
                  <th class="px-3 py-2 text-center">Qty</th>
                  <th class="px-3 py-2 text-right">Unit Cost</th>
                  <th class="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-crm-border">
                <tr v-for="po in fromPurchaseOrders" :key="po.id" class="hover:bg-crm-raised/20">
                  <td class="px-3 py-2.5 whitespace-nowrap font-semibold text-crm-text">{{ formatDate(po.date) }}</td>
                  <td class="px-3 py-2.5 font-medium text-crm-text">{{ po.productName }}</td>
                  <td class="px-3 py-2.5 whitespace-nowrap">
                    <NuxtLink :to="`/purchases/${po.purchaseId}`" target="_blank" class="font-bold text-crm-accent hover:underline">
                      {{ po.poNumber }}
                    </NuxtLink>
                    <span class="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                      {{ po.poStatus }}
                    </span>
                  </td>
                  <td class="px-3 py-2.5 font-medium text-crm-text">{{ po.supplierName }}</td>
                  <td class="px-3 py-2.5 text-center tabular-nums">{{ po.quantity }}</td>
                  <td class="px-3 py-2.5 text-right whitespace-nowrap font-black text-crm-text tabular-nums">
                    {{ po.currency }} {{ formatMoney(po.unitCost) }}
                  </td>
                  <td class="px-3 py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      class="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white font-bold transition-colors"
                      @click="applyPrice(po.unitCost)"
                    >
                      Use Rate
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>

    <template #footer>
      <div class="flex-1 flex items-center justify-between gap-3">
        <NuxtLink to="/purchases/price-history" class="text-xs font-semibold text-crm-accent hover:underline">
          Open Full Price History Page →
        </NuxtLink>
        <UiButton variant="secondary" @click="$emit('update:modelValue', false)">Close</UiButton>
      </div>
    </template>
  </UiModal>
</template>

<script setup>
import { ref, watch } from 'vue';
import { Search } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  itemName: { type: String, default: '' },
  productId: { type: String, default: null },
  excludePurchaseId: { type: String, default: null }
});

const emit = defineEmits(['update:modelValue', 'apply']);

const api = useApi();
const activeTab = ref('ALL');
const searchQuery = ref('');
const loading = ref(false);
const error = ref('');
const fromQuotations = ref([]);
const fromPurchaseOrders = ref([]);

async function loadHistory() {
  loading.value = true;
  error.value = '';
  try {
    const res = await api.get('/purchases/item-price-history', {
      name: searchQuery.value.trim() || undefined,
      productId: searchQuery.value.trim() === (props.itemName || '').trim() ? (props.productId || undefined) : undefined,
      excludePurchaseId: props.excludePurchaseId || undefined
    });
    fromQuotations.value = res?.fromQuotations || [];
    fromPurchaseOrders.value = res?.fromPurchaseOrders || [];
  } catch (e) {
    error.value = e?.data?.message || e?.message || 'Could not load item price history.';
  } finally {
    loading.value = false;
  }
}

watch(() => props.modelValue, (open) => {
  if (!open) return;
  activeTab.value = 'ALL';
  searchQuery.value = props.itemName || '';
  loadHistory();
});

function applyPrice(cost) {
  emit('apply', Number(cost || 0));
  emit('update:modelValue', false);
}

const formatDate = v => v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const formatMoney = v => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
</script>
