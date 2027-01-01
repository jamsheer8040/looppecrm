<template>
  <div class="mb-4 rounded-2xl border bg-white overflow-hidden shadow-sm transition-all" 
       :class="local.collapsed ? 'border-crm-border shadow-none' : 'border-indigo-100 shadow-md ring-1 ring-indigo-50/50'">
    
    <!-- A. SECTION HEADER -->
    <div class="flex items-center gap-3 p-3 bg-crm-raised/50 border-b border-crm-border">
      <GripVertical class="w-4 h-4 text-crm-muted grip-handle cursor-grab active:cursor-grabbing" />
      <span class="flex items-center justify-center w-6 h-6 rounded-full bg-crm-text text-white text-[10px] font-black tracking-tighter">
        {{ index + 1 }}
      </span>
      <input
        v-model="local.title"
        class="section-title-input flex-1 bg-transparent border-0 border-b border-transparent focus:border-indigo-400 focus:ring-0 text-sm font-bold p-1 placeholder:text-crm-muted"
        placeholder="Section title (e.g. Phase 1: Planning)"
        @input="emitUpdate"
      />
      
      <div class="flex items-center gap-2">
        <span class="text-[10px] font-bold text-crm-muted uppercase tracking-tight">{{ itemCountLabel }}</span>
        
        <div class="h-4 w-px bg-crm-border mx-1"></div>
        
        <div class="flex items-center gap-1">
          <button @click="local.collapsed = !local.collapsed" class="p-1.5 rounded-lg hover:bg-crm-border transition-colors text-crm-muted">
            <ChevronUp v-if="!local.collapsed" class="w-4 h-4" />
            <ChevronDown v-else class="w-4 h-4" />
          </button>
          <button @click="$emit('duplicate')" class="p-1.5 rounded-lg hover:bg-crm-border transition-colors text-crm-muted" title="Duplicate Section">
            <CopyIcon class="w-4 h-4" />
          </button>
          <button @click="$emit('move', -1)" :disabled="index === 0" class="p-1.5 rounded-lg hover:bg-crm-border transition-colors text-crm-muted disabled:opacity-30">
            <ArrowUpIcon class="w-4 h-4" />
          </button>
          <button @click="$emit('move', 1)" :disabled="index === totalSections - 1" class="p-1.5 rounded-lg hover:bg-crm-border transition-colors text-crm-muted disabled:opacity-30">
            <ArrowDownIcon class="w-4 h-4" />
          </button>
          <div class="h-4 w-px bg-crm-border mx-1"></div>
          <button @click="$emit('delete')" class="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 transition-colors" title="Remove Section">
            <TrashIcon class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- B. SECTION BODY -->
    <div v-show="!local.collapsed">
      
      <!-- B1. PRICING MODE TOGGLE ROW -->
      <div class="flex items-center justify-between px-6 py-3 border-b border-crm-border bg-slate-50/30">
        <div class="flex items-center gap-4">
          <span class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Pricing Mode:</span>
          <div class="flex items-center p-1 bg-crm-raised rounded-full border border-crm-border">
            <button
              class="px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-tight transition-all"
              :class="local.pricingMode === 'PER_ITEM' ? 'bg-indigo-600 text-white shadow-md' : 'text-crm-muted hover:text-crm-text'"
              @click="setPricingMode('PER_ITEM')"
            >
              Per Item
            </button>
            <button
              class="px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-tight transition-all"
              :class="local.pricingMode === 'GROUP_PRICE' ? 'bg-[#D97706] text-white shadow-md' : 'text-crm-muted hover:text-crm-text'"
              @click="setPricingMode('GROUP_PRICE')"
            >
              Group Price
            </button>
          </div>
        </div>
        <span class="text-[10px] italic text-crm-muted">
          {{ local.pricingMode === 'PER_ITEM' ? 'Each item has its own price' : 'One fixed price for the entire section' }}
        </span>
      </div>

      <!-- B2a. PER_ITEM MODE -->
      <div v-if="local.pricingMode === 'PER_ITEM'" class="p-6">
        <QuotesQuoteItemsTable
          v-model:items="local.items"
          :currency="currency"
          :base-currency="baseCurrency"
          :rate="rate"
          :products="products"
          @recalc="emitUpdate"
        />
      </div>

      <!-- B2b. GROUP_PRICE MODE -->
      <div v-else class="p-6 space-y-4">
        <div class="flex items-start gap-2 px-1">
          <Info class="w-3.5 h-3.5 text-indigo-400 mt-0.5 shrink-0" />
          <p class="text-[11px] text-indigo-500 font-medium leading-relaxed">
            One fixed <span class="font-bold">Group Price</span> covers all scope items below — items are shown on the quote without individual prices.
          </p>
        </div>

        <!-- SCOPE ITEMS + MERGED GROUP PRICE TABLE -->
        <div class="space-y-3">
          <div class="flex items-center gap-2 px-1">
            <CheckSquare class="w-4 h-4 text-crm-muted" />
            <h4 class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Scope of Work Included</h4>
          </div>

          <div class="overflow-x-auto rounded-xl border border-crm-border bg-white shadow-sm">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-crm-raised/70 text-[10px] uppercase tracking-widest font-bold text-crm-muted">
                  <th class="border-b border-r border-crm-border px-2 py-2.5 w-8"></th>
                  <th v-if="showScopeCol('index')" class="border-b border-r border-crm-border px-2 py-2.5 w-9 text-center">#</th>
                  <th class="border-b border-r border-crm-border px-2.5 py-2.5 min-w-[200px]">Item / Service Included</th>
                  <th v-if="showScopeCol('desc')" class="border-b border-r border-crm-border px-2.5 py-2.5 min-w-[180px]">Details / Notes</th>
                  <th class="border-b border-r border-crm-border px-2 py-2.5 w-20 text-center">Qty</th>
                  <th class="border-b border-r border-crm-border px-2.5 py-2.5 w-40 text-right bg-amber-50/70 text-amber-800">Group Price</th>
                  <th class="border-b border-crm-border px-2 py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(it, ii) in local.items" :key="it._lid" class="group hover:bg-crm-raised/20 transition-colors">
                  <td class="border-b border-r border-crm-border px-1.5 py-2 text-center align-middle">
                    <GripVertical class="w-4 h-4 mx-auto text-crm-muted opacity-30 group-hover:opacity-100 transition-opacity cursor-grab" />
                  </td>
                  <td v-if="showScopeCol('index')" class="border-b border-r border-crm-border px-2 py-2 text-center text-[10px] font-bold text-crm-muted align-middle bg-slate-50/40">{{ ii + 1 }}</td>
                  <td class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                    <QuotesProductSearchInput
                      v-model="it.product"
                      :products="products"
                      placeholder="e.g. On-site installation"
                      custom-class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm font-bold px-2.5 py-2 placeholder:font-normal placeholder:text-crm-muted"
                      @update:model-value="emitUpdate"
                      @select="match => handleProductSelect(it, match)"
                    />
                  </td>
                  <td v-if="showScopeCol('desc')" class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                    <input 
                      v-model="it.desc" 
                      type="text" 
                      placeholder="Any additional details..."
                      class="w-full bg-transparent border-0 outline-none focus:ring-0 text-xs px-2.5 py-2 placeholder:text-crm-muted transition-all"
                      @input="emitUpdate"
                    />
                  </td>
                  <td class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                    <input
                      v-model.number="it.qty"
                      type="number"
                      min="1"
                      class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm text-center px-2 py-2 tabular-nums"
                      @input="emitUpdate"
                    />
                  </td>
                  <td
                    v-if="ii === 0"
                    :rowspan="local.items.length"
                    class="border-b border-r border-crm-border p-0 align-middle bg-amber-50/30 focus-within:ring-2 focus-within:ring-inset focus-within:ring-amber-400/70 focus-within:bg-amber-50/60"
                    data-group-price-merged-cell
                  >
                    <div class="flex items-center justify-end gap-1.5 px-3 py-2 h-full">
                      <span class="text-[10px] font-black text-amber-700 uppercase tracking-wider shrink-0">{{ currency }}</span>
                      <input
                        v-model.number="local.groupPrice"
                        type="number"
                        step="any"
                        placeholder="0.00"
                        data-group-price-input
                        class="w-full min-w-0 bg-transparent border-0 outline-none focus:ring-0 text-base font-black text-crm-text text-right p-0 tabular-nums"
                        @input="emitUpdate"
                      />
                    </div>
                  </td>
                  <td class="border-b border-crm-border px-1.5 py-2 text-center align-middle">
                    <button
                      @click="deleteScopeItem(it._lid)"
                      class="p-1.5 rounded-lg text-crm-muted hover:text-rose-500 hover:bg-rose-50 transition-all opacity-0 group-hover:opacity-100"
                      :title="local.items.length === 1 ? 'Clear row' : 'Remove item'"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
            <div class="p-3 bg-slate-50/50">
              <button 
                @click="addScopeItem"
                class="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-700 transition-colors"
              >
                <Plus class="w-4 h-4" /> Add Scope Item
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- C. SECTION FOOTER -->
    <div class="px-6 py-4 bg-crm-raised/30 border-t border-crm-border flex items-center justify-between">
      <label class="flex items-center gap-3 cursor-pointer group">
        <div 
          class="w-5 h-5 rounded-lg border flex items-center justify-center transition-all"
          :class="local.showSubtotal ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-crm-border group-hover:border-crm-accent'"
          @click="local.showSubtotal = !local.showSubtotal; emitUpdate()"
        >
          <Check v-if="local.showSubtotal" class="w-3.5 h-3.5 text-white stroke-[3px]" />
        </div>
        <span class="text-xs font-bold text-crm-text-secondary select-none">Show section subtotal</span>
      </label>

      <div v-if="local.showSubtotal" class="flex flex-col items-end">
        <p class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Section Total</p>
        <p class="text-lg font-black text-crm-text tabular-nums leading-tight">
          {{ currency === (baseCurrency || currencyStore.currencyCode) ? currencyStore.formatCurrency(sectionTotal, currency) : currencyStore.formatIn(currency, sectionTotal) }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
const currencyStore = useCurrencyStore();
import { reactive, watch, computed, onMounted } from 'vue';
import { 
  GripVertical, ChevronUp, ChevronDown, Copy as CopyIcon, 
  ArrowUp as ArrowUpIcon, ArrowDown as ArrowDownIcon, 
  Trash as TrashIcon, Info, Check, Plus, Trash2,
  CheckSquare
} from 'lucide-vue-next';
import { newLid, useQuotesStore } from '@/stores/quotes.store';

const quotesStore = useQuotesStore();
const showScopeCol = (key) => {
  const found = (quotesStore.builderColumns || []).find(c => c.key === key);
  return found ? (found.visible || found.required) : true;
};

const props = defineProps({
  section: { type: Object, required: true },
  index: { type: Number, required: true },
  totalSections: { type: Number, required: true },
  currency: { type: String, default: 'AED' },
  baseCurrency: { type: String, default: '' },
  rate: { type: Number, default: 1 },
  products: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:section', 'delete', 'duplicate', 'move']);

// INTERNAL STATE
const local = reactive(JSON.parse(JSON.stringify(props.section)));

const ensureScopeRow = () => {
  if (local.pricingMode === 'GROUP_PRICE' && (!local.items || local.items.length === 0)) {
    local.items = [{ _lid: newLid(), product: '', desc: '', qty: 1 }];
  }
};

onMounted(() => {
  ensureScopeRow();
});

// WATCHERS
watch(() => props.section._lid, (newVal) => {
  if (newVal !== local._lid) {
    Object.assign(local, JSON.parse(JSON.stringify(props.section)));
    ensureScopeRow();
  }
}, { deep: true });

// COMPUTED
const itemCountLabel = computed(() => {
  if (local.pricingMode === 'PER_ITEM') {
    const count = local.items.length;
    return `${count} item${count !== 1 ? 's' : ''}`;
  } else {
    const count = local.items.filter(it => it.product && it.product.trim()).length;
    return `${count} scope item${count !== 1 ? 's' : ''}`;
  }
});

const sectionTotal = computed(() => {
  if (local.pricingMode === 'GROUP_PRICE') return local.groupPrice || 0;
  return local.items.reduce((sum, it) => {
    return sum + (it.qty || 1) * (it.unitPrice || 0) * (1 - (it.disc || 0) / 100);
  }, 0);
});

// METHODS
function setPricingMode(pm) {
  if (local.pricingMode === pm) return;
  local.pricingMode = pm;

  if (pm === 'GROUP_PRICE') {
    local.items = local.items.map(it => ({
      _lid: it._lid || newLid(),
      id: it.id,
      product: it.product || '',
      desc: it.desc || '',
      qty: Math.max(1, Number(it.qty) || 1)
    }));
    ensureScopeRow();
  } else {
    local.items = local.items.map(it => ({
      _lid: it._lid || newLid(),
      id: it.id,
      product: it.product || '',
      desc: it.desc || '',
      qty: Math.max(1, Number(it.qty) || 1),
      unitCost: it.unitCost || 0,
      unitPrice: it.unitPrice || 0,
      disc: it.disc || 0,
      costSource: it.costSource || null,
      supplierId: it.supplierId || null,
      supplierName: it.supplierName || null,
      supplierQuoteDate: it.supplierQuoteDate || null,
      supplierQuoteRef: it.supplierQuoteRef || null,
      supplierQuoteNotes: it.supplierQuoteNotes || null
    }));
  }
  emitUpdate();
}

function addScopeItem() {
  local.items.push({
    _lid: newLid(),
    product: '',
    desc: '',
    qty: 1
  });
  emitUpdate();
}

function deleteScopeItem(lid) {
  if (local.items.length <= 1) {
    local.items = [{ _lid: newLid(), product: '', desc: '', qty: 1 }];
  } else {
    local.items = local.items.filter(it => it._lid !== lid);
  }
  emitUpdate();
}

function emitUpdate() {
  emit('update:section', JSON.parse(JSON.stringify(local)));
}

function handleProductSelect(item, product) {
  item.desc = product.description || '';
  if (local.pricingMode === 'PER_ITEM') {
    item.unitPrice = Number(product.unitPrice);
    item.unitCost = Number(product.unitCost);
  }
  emitUpdate();
}
</script>
