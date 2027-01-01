<template>
  <div class="relative">
    <input
      ref="inputEl"
      :value="modelValue"
      type="text"
      autocomplete="off"
      :placeholder="placeholder"
      :class="customClass"
      @input="onInput"
      @keydown="onKeydown"
      @blur="onBlur"
    />
    <Teleport to="body">
      <div
        v-if="open && suggestions.length"
        :style="menuStyle"
        class="fixed z-[90] bg-white border border-crm-border rounded-xl shadow-lg max-h-56 overflow-y-auto py-1"
      >
        <button
          v-for="(p, idx) in suggestions"
          :key="p.id"
          type="button"
          class="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-3 transition-colors"
          :class="idx === activeIndex ? 'bg-indigo-50 text-indigo-900' : 'hover:bg-crm-raised text-crm-text'"
          @mousedown.prevent="selectProduct(p)"
        >
          <div class="min-w-0">
            <p class="font-bold truncate">{{ p.name }}</p>
            <p v-if="p.sku" class="text-[11px] text-crm-muted truncate">{{ p.sku }}</p>
          </div>
          <span class="text-[11px] font-semibold text-crm-muted shrink-0 tabular-nums">{{ formatCurrency(p[priceField] ?? p.unitPrice, p.branchId) }}</span>
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue';

const currencyStore = useCurrencyStore();
const props = defineProps({
  modelValue: String,
  placeholder: { type: String, default: 'Product name...' },
  products: { type: Array, default: () => [] },
  priceField: { type: String, default: 'unitPrice' },
  customClass: { type: String, default: 'w-full bg-transparent border-0 border-b border-transparent focus:border-indigo-400 focus:ring-0 text-sm font-bold p-1 placeholder:font-normal placeholder:text-crm-muted transition-all' }
});

const emit = defineEmits(['update:modelValue', 'select']);

const inputEl = ref(null);
const open = ref(false);
const activeIndex = ref(0);
const menuRect = ref({ top: 0, left: 0, width: 260 });

const suggestions = computed(() => {
  const q = (props.modelValue || '').trim().toLowerCase();
  if (!q) return [];
  const starts = [];
  const contains = [];
  for (const p of props.products) {
    const name = (p.name || '').toLowerCase();
    const sku = (p.sku || '').toLowerCase();
    if (name.startsWith(q) || sku.startsWith(q)) starts.push(p);
    else if (name.includes(q) || sku.includes(q)) contains.push(p);
  }
  return [...starts, ...contains].slice(0, 8);
});

const menuStyle = computed(() => ({
  top: `${menuRect.value.top}px`,
  left: `${menuRect.value.left}px`,
  width: `${Math.max(menuRect.value.width, 260)}px`
}));

function updateRect() {
  if (!inputEl.value) return;
  const r = inputEl.value.getBoundingClientRect();
  menuRect.value = { top: r.bottom + 4, left: r.left, width: r.width };
}

const onInput = (e) => {
  const val = e.target.value;
  emit('update:modelValue', val);
  activeIndex.value = 0;
  if (val.trim()) {
    updateRect();
    open.value = true;
  } else {
    open.value = false;
  }
};

function selectProduct(p) {
  emit('update:modelValue', p.name);
  emit('select', p);
  open.value = false;
}

function onKeydown(e) {
  if (!open.value || !suggestions.value.length) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % suggestions.value.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + suggestions.value.length) % suggestions.value.length;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    selectProduct(suggestions.value[activeIndex.value]);
  } else if (e.key === 'Escape') {
    open.value = false;
  }
}

function onBlur() {
  open.value = false;
}

const formatCurrency = (value, branchId) => currencyStore.formatCurrency(value, currencyStore.codeFor(branchId));
</script>
