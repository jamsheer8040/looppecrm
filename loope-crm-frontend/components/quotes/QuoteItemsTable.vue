<template>
  <div class="overflow-x-auto rounded-xl border border-crm-border bg-white shadow-sm">
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="bg-crm-raised/70 text-[10px] uppercase tracking-widest font-bold text-crm-muted">
          <th class="border-b border-r border-crm-border px-2 py-2.5 w-8"></th>
          <th
            v-for="col in visibleColumns"
            :key="col.key"
            :class="headerClass(col.key)"
            :data-quote-col-header="col.key"
          >
            {{ col.label }}
          </th>
          <th class="border-b border-crm-border px-2 py-2.5 w-10"></th>
        </tr>
      </thead>
      <draggable 
        v-model="localItems" 
        tag="tbody" 
        handle=".grip-handle" 
        item-key="uid"
        @change="emitUpdate"
      >
        <template #item="{ element: item, index }">
          <tr class="group hover:bg-crm-raised/20 transition-colors">
            <td class="border-b border-r border-crm-border px-1.5 py-2 text-center align-middle">
              <GripVertical class="w-4 h-4 mx-auto text-crm-muted grip-handle cursor-grab active:cursor-grabbing" />
            </td>
            <td
              v-for="col in visibleColumns"
              :key="col.key"
              :class="cellClass(col.key)"
              :data-quote-col-cell="col.key"
            >
              <template v-if="col.key === 'index'">{{ index + 1 }}</template>

              <QuotesProductSearchInput
                v-else-if="col.key === 'product'"
                v-model="item.product"
                :products="products"
                placeholder="Item name..."
                custom-class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm font-bold px-2.5 py-2 placeholder:font-normal placeholder:text-crm-muted"
                @update:model-value="emitUpdate"
                @select="match => handleProductSelect(item, match)"
              />

              <textarea
                v-else-if="col.key === 'desc'"
                v-model="item.desc"
                rows="1"
                placeholder="Optional details..."
                class="w-full block bg-transparent border-0 outline-none focus:ring-0 text-xs px-2.5 py-2 min-h-[36px] resize-none"
                @input="emitUpdate"
              />

              <input
                v-else-if="col.key === 'qty'"
                v-model.number="item.qty"
                type="number"
                min="1"
                class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm text-center px-2 py-2 tabular-nums"
                @input="emitUpdate"
              />

              <div v-else-if="col.key === 'unitCost'" class="flex items-center justify-end gap-1.5 px-2 py-1.5">
                <button
                  type="button"
                  class="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold transition-colors"
                  :class="costMapBtnClass(item)"
                  :title="costMapTooltip(item)"
                  data-unit-cost-map-btn
                  @click="requestCostMap(item)"
                >
                  <UserCheck v-if="item.costSource === 'MANAGER'" class="w-3 h-3" />
                  <Building2 v-else-if="item.costSource === 'SUPPLIER'" class="w-3 h-3" />
                  <Tag v-else class="w-3 h-3" />
                  <span v-if="item.costSource === 'MANAGER'">Mgr</span>
                  <span v-else-if="item.costSource === 'SUPPLIER'" class="max-w-[56px] truncate">{{ item.supplierName || 'Supplier' }}</span>
                  <span v-else>Map</span>
                </button>
                <span class="text-[10px] text-crm-muted font-bold shrink-0">{{ costCurrency }}</span>
                <input
                  v-model.number="item.unitCost"
                  type="number"
                  :step="10 ** -currencyDecimals(costCurrency)"
                  class="w-full min-w-0 bg-transparent border-0 outline-none focus:ring-0 text-sm text-right p-0 tabular-nums"
                  @input="emitUpdate"
                />
              </div>

              <div v-else-if="col.key === 'unitPrice'" class="flex items-center justify-end gap-1 px-2.5 py-2">
                <span class="text-[10px] text-crm-muted font-bold shrink-0">{{ currency }}</span>
                <input
                  v-model.number="item.unitPrice"
                  type="number"
                  :step="10 ** -decimals"
                  class="w-full min-w-0 bg-transparent border-0 outline-none focus:ring-0 text-sm text-right p-0 font-bold tabular-nums"
                  @input="emitUpdate"
                />
              </div>

              <input
                v-else-if="col.key === 'disc'"
                v-model.number="item.disc"
                type="number"
                min="0"
                max="100"
                class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm text-center px-2 py-2 text-crm-info font-medium tabular-nums"
                @input="emitUpdate"
              />

              <span v-else-if="col.key === 'total'" class="text-sm font-bold text-crm-text tabular-nums">
                {{ formatNumber(calculateTotal(item)) }}
              </span>

              <div
                v-else-if="col.key === 'margin'"
                class="inline-flex items-center justify-end px-1.5 py-0.5 rounded border"
                :class="getMarginClass(calculateMargin(item))"
              >
                <input
                  :value="editingMarginUid === item.uid ? editingMarginVal : calculateMargin(item).toFixed(1)"
                  type="number"
                  step="0.1"
                  max="99.9"
                  title="Adjust target margin % to calculate unit price"
                  class="w-12 bg-transparent border-0 p-0 text-[11px] font-bold text-right focus:ring-0 focus:outline-none tabular-nums"
                  @focus="startMarginEdit(item)"
                  @input="onMarginInput(item, $event)"
                  @blur="editingMarginUid = null"
                />
                <span class="text-[11px] font-bold ml-0.5">%</span>
              </div>
            </td>
            <td class="border-b border-crm-border px-1.5 py-2 text-center align-middle">
              <button @click="removeItem(index)" class="text-crm-muted hover:text-crm-danger transition-colors p-1">
                <Trash2 class="w-4 h-4" />
              </button>
            </td>
          </tr>
        </template>
      </draggable>
    </table>
    <div class="p-3 bg-crm-raised/10">
      <button @click="addItem" class="flex items-center gap-2 text-xs font-bold text-crm-accent hover:text-crm-accent-hover transition-colors">
        <Plus class="w-4 h-4" /> Add Item
      </button>
    </div>

    <QuotesSupplierCostMapModal
      v-if="!injectedCostMapper"
      v-model="localCostMapOpen"
      :item="localCostMapItem"
      :currency="costCurrency"
      @save="applyLocalCostMap"
    />
  </div>
</template>

<script setup>
import draggable from 'vuedraggable';
import { GripVertical, Trash2, Plus, Building2, UserCheck, Tag } from 'lucide-vue-next';
import { ref, computed, watch, inject } from 'vue';
import { useQuotesStore } from '@/stores/quotes.store';
import { currencyDecimals, roundTo } from '@/stores/currency.store';

const quotesStore = useQuotesStore();
const currencyStore = useCurrencyStore();
const costCurrency = computed(() => props.baseCurrency || currencyStore.currencyCode);
const decimals = computed(() => currencyDecimals(props.currency));

const HEADER_CLASSES = {
  index: 'border-b border-r border-crm-border px-2 py-2.5 w-9 text-center',
  product: 'border-b border-r border-crm-border px-2.5 py-2.5 min-w-[200px]',
  desc: 'border-b border-r border-crm-border px-2.5 py-2.5 min-w-[200px]',
  qty: 'border-b border-r border-crm-border px-2 py-2.5 w-20 text-center',
  unitCost: 'border-b border-r border-crm-border px-2.5 py-2.5 w-44 min-w-[170px] text-right',
  unitPrice: 'border-b border-r border-crm-border px-2.5 py-2.5 w-36 min-w-[136px] text-right',
  disc: 'border-b border-r border-crm-border px-2 py-2.5 w-20 text-center',
  total: 'border-b border-r border-crm-border px-2.5 py-2.5 w-32 min-w-[112px] text-right',
  margin: 'border-b border-r border-crm-border px-2 py-2.5 w-24 text-right'
};

const EDITABLE_CELL_BASE = 'border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20';

const CELL_CLASSES = {
  index: 'border-b border-r border-crm-border px-2 py-2 text-center text-xs font-medium text-crm-muted align-middle bg-slate-50/40',
  product: EDITABLE_CELL_BASE,
  desc: EDITABLE_CELL_BASE,
  qty: EDITABLE_CELL_BASE,
  unitCost: EDITABLE_CELL_BASE,
  unitPrice: EDITABLE_CELL_BASE,
  disc: EDITABLE_CELL_BASE,
  total: 'border-b border-r border-crm-border px-2.5 py-2 text-right align-middle bg-slate-50/50',
  margin: 'border-b border-r border-crm-border px-2 py-1.5 text-right align-middle'
};

const visibleColumns = computed(() =>
  (quotesStore.builderColumns || []).filter(col => col.visible || col.required)
);

const headerClass = (key) => HEADER_CLASSES[key] || HEADER_CLASSES.product;
const cellClass = (key) => CELL_CLASSES[key] || EDITABLE_CELL_BASE;

const props = defineProps({
  items: { type: Array, required: true },
  currency: { type: String, default: 'AED' },
  // The currency of the quotation's branch, which costs are in, and how much of it one unit of `currency` is.
  baseCurrency: { type: String, default: '' },
  rate: { type: Number, default: 1 },
  products: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:items', 'recalc']);

const localItems = ref([]);
const editingMarginUid = ref(null);
const editingMarginVal = ref('');
const injectedCostMapper = inject('openUnitCostMapper', null);
const localCostMapOpen = ref(false);
const localCostMapItem = ref(null);

const costMapBtnClass = (item) => {
  if (item.costSource === 'MANAGER') return 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100';
  if (item.costSource === 'SUPPLIER') return 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100';
  if (Number(item.unitCost) > 0) return 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100';
  return 'bg-slate-50 border-slate-200 text-crm-muted hover:text-crm-text hover:bg-slate-100';
};

const costMapTooltip = (item) => {
  if (item.costSource === 'MANAGER') {
    return `Provided by Manager${item.supplierQuoteDate ? ` (${item.supplierQuoteDate})` : ''} — click to edit`;
  }
  if (item.costSource === 'SUPPLIER') {
    return `${item.supplierName || 'Supplier'}${item.supplierQuoteDate ? ` · ${item.supplierQuoteDate}` : ''}${item.supplierQuoteRef ? ` · Ref: ${item.supplierQuoteRef}` : ''} — click to edit`;
  }
  return 'Map supplier or mark Provided by Manager';
};

const requestCostMap = (item) => {
  const apply = (mapped) => {
    Object.assign(item, mapped);
    emitUpdate();
  };
  if (injectedCostMapper) {
    injectedCostMapper(item, apply);
  } else {
    localCostMapItem.value = item;
    localCostMapOpen.value = true;
  }
};

const applyLocalCostMap = (mapped) => {
  if (!localCostMapItem.value) return;
  Object.assign(localCostMapItem.value, mapped);
  emitUpdate();
};

// Sync local items with props
watch(() => props.items, (newVal) => {
  // Only compare core data fields to avoid mismatch with calculated fields (totalPrice, margin)
  const pickCore = ({ product, desc, qty, unitCost, unitPrice, disc, costSource, supplierId, supplierName, supplierQuoteDate, supplierQuoteRef, supplierQuoteNotes }) => 
    JSON.stringify({ product, desc, qty, unitCost, unitPrice, disc, costSource, supplierId, supplierName, supplierQuoteDate, supplierQuoteRef, supplierQuoteNotes });

  const currentClean = localItems.value.map(pickCore);
  const newClean = newVal.map(pickCore);
  
  if (JSON.stringify(currentClean) !== JSON.stringify(newClean)) {
    localItems.value = newVal.map((it, idx) => {
      const existingUid = localItems.value[idx]?.uid;
      return { 
        ...it, 
        uid: existingUid || it.id || crypto.randomUUID?.() || Math.random().toString(36).substring(2, 9) 
      };
    });
  }
}, { immediate: true, deep: true });

const addItem = () => {
  localItems.value.push({
    uid: crypto.randomUUID?.() || Math.random().toString(36).substring(2, 9),
    product: '',
    desc: '',
    qty: 1,
    unitCost: 0,
    unitPrice: 0,
    disc: 0
  });
  emitUpdate();
};

const removeItem = (idx) => {
  localItems.value.splice(idx, 1);
  emitUpdate();
};

const calculateTotal = (item) => {
  const qty = Number(item.qty) || 0;
  const price = Number(item.unitPrice) || 0;
  const disc = Number(item.disc) || 0;
  return qty * price * (1 - disc / 100);
};

const calculateMargin = (item) => {
  const price = (Number(item.unitPrice) || 0) * props.rate;
  const cost = Number(item.unitCost) || 0;
  const disc = Number(item.disc) || 0;
  const discountedPrice = price * (1 - disc / 100);
  if (discountedPrice <= 0) return cost > 0 ? -100 : 0;
  return ((discountedPrice - cost) / discountedPrice) * 100;
};

const startMarginEdit = (item) => {
  editingMarginUid.value = item.uid;
  editingMarginVal.value = calculateMargin(item).toFixed(1);
};

const onMarginInput = (item, e) => {
  editingMarginVal.value = e.target.value;
  const m = parseFloat(e.target.value);
  const cost = Number(item.unitCost) || 0;
  const discFactor = 1 - (Number(item.disc) || 0) / 100;
  if (!Number.isFinite(m) || m >= 100 || discFactor <= 0) return;
  const discountedPrice = cost / (1 - m / 100);
  item.unitPrice = Math.max(0, roundTo(discountedPrice / discFactor / props.rate, decimals.value));
  emitUpdate();
};

const getMarginClass = (margin) => {
  if (margin < 10) return 'bg-rose-50 border-rose-200 text-rose-600';
  if (margin < 25) return 'bg-amber-50 border-amber-200 text-amber-600';
  return 'bg-green-50 border-green-200 text-green-600';
};

const formatNumber = (num) => {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals.value, maximumFractionDigits: decimals.value }).format(num);
};

const handleProductSelect = (item, product) => {
  item.desc = product.description || '';
  // A product can be from another branch, with its own currency.
  const inBase = value => currencyStore.convert(value, currencyStore.codeFor(product.branchId), costCurrency.value);
  item.unitPrice = roundTo(inBase(product.unitPrice) / props.rate, decimals.value);
  item._base = { price: inBase(product.unitPrice), shown: item.unitPrice }; // exact price, for a later change of currency
  item.unitCost = roundTo(inBase(product.unitCost), currencyDecimals(costCurrency.value));
  emitUpdate();
};

const emitUpdate = () => {
  // Map back to expected format without uid
  const updated = localItems.value.map(({ uid, ...rest }) => ({
    ...rest,
    totalPrice: calculateTotal(rest),
    margin: calculateMargin(rest)
  }));
  emit('update:items', updated);
  emit('recalc');
};
</script>
