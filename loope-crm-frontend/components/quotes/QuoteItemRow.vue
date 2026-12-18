<template>
  <div class="grid grid-cols-12 gap-4 items-start p-4 bg-crm-raised/30 rounded-xl border transition-colors relative group" :class="margin < 0 ? 'border-rose-300 bg-rose-50/50' : 'border-crm-border hover:border-crm-accent/30'">
    
    <button @click="$emit('remove')" class="absolute -right-2 -top-2 w-6 h-6 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-sm hover:bg-rose-500 hover:text-white z-10" type="button">
      <X class="w-3.5 h-3.5" />
    </button>

    <div class="col-span-12 md:col-span-4 space-y-3">
      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Product</label>
        <input 
          v-model="item.product" 
          type="text" 
          list="master-products"
          placeholder="Search or enter product..." 
          class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent/50 focus:border-crm-accent" 
          @input="handleProductInput"
        />
        <datalist id="master-products">
          <option v-for="p in products" :key="p.id" :value="p.name">
            {{ formatCurrency(p.unitPrice) }} - {{ p.sku }}
          </option>
        </datalist>
      </div>
      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Description (Optional)</label>
        <textarea v-model="item.desc" rows="2" placeholder="Item description or spec..." class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-xs text-crm-text-secondary focus:outline-none focus:ring-1 focus:ring-crm-accent/50 focus:border-crm-accent"></textarea>
      </div>
    </div>

    <div class="col-span-6 md:col-span-2 space-y-1">
      <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Qty</label>
      <input v-model.number="item.qty" type="number" min="1" class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent/50 focus:border-crm-accent" />
    </div>

    <div class="col-span-6 md:col-span-3 space-y-3">
       <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Unit Cost</label>
        <div class="relative">
          <input v-model.number="item.unitCost" type="number" min="0" step="0.01" class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent/50 focus:border-crm-accent" />
        </div>
      </div>
       <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Unit Price</label>
        <div class="relative">
          <input v-model.number="item.unitPrice" type="number" min="0" step="0.01" class="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent/50 focus:border-crm-accent" :class="margin < 0 ? 'bg-rose-50 border-rose-300' : 'bg-white border-crm-border'" />
        </div>
      </div>
    </div>

    <div class="col-span-12 md:col-span-3 space-y-3">
      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Discount (%)</label>
        <div class="relative">
          <input v-model.number="item.disc" type="number" min="0" max="100" class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent/50 focus:border-crm-accent" />
          <span class="absolute right-3 top-2 text-crm-text-secondary font-medium">%</span>
        </div>
      </div>

      <div class="bg-indigo-50/50 rounded-lg p-3 border border-indigo-100 flex flex-col items-end gap-1">
         <span class="text-[9px] uppercase tracking-widest font-bold text-indigo-400">Total Price</span>
         <span class="text-sm font-bold text-crm-text">{{ totalPrice.toFixed(2) }}</span>
         <div class="flex items-center gap-1">
           <span class="text-[9px] uppercase tracking-widest font-bold text-crm-muted">Margin:</span>
           <span class="text-xs font-bold" :class="marginColorClass">{{ margin.toFixed(1) }}%</span>
         </div>
      </div>
    </div>
    
  </div>
</template>

<script setup>
const currencyStore = useCurrencyStore();
import { X } from 'lucide-vue-next';
import { computed, watch } from 'vue';

const props = defineProps({
  modelValue: { type: Object, required: true },
  index: { type: Number, required: true },
  products: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:modelValue', 'remove', 'invalid-margin']);

const item = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
});

const discountedPrice = computed(() => {
  const price = Number(item.value.unitPrice) || 0;
  const discount = Number(item.value.disc) || 0;
  return price * (1 - (discount / 100));
});

const totalPrice = computed(() => {
  const qty = Number(item.value.qty) || 0;
  return qty * discountedPrice.value;
});

const margin = computed(() => {
  const dPrice = discountedPrice.value;
  const cost = Number(item.value.unitCost) || 0;
  if (dPrice <= 0) return cost > 0 ? -100 : 0;
  return ((dPrice - cost) / dPrice) * 100;
});

const marginColorClass = computed(() => {
  if (margin.value < 0) return 'text-rose-600';
  if (margin.value < 10) return 'text-rose-500';
  if (margin.value < 25) return 'text-amber-500';
  return 'text-green-600';
});

watch(margin, (newVal) => {
  emit('invalid-margin', newVal < 0);
}, { immediate: true });

const handleProductInput = (e) => {
  const val = e.target.value;
  const match = props.products.find(p => p.name === val);
  if (match) {
    item.value.desc = match.description || '';
    item.value.unitPrice = Number(match.unitPrice);
    item.value.unitCost = Number(match.unitCost);
  }
};

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value);
};
</script>
