<template>
  <UiModal
    :model-value="modelValue"
    title="Map Unit Cost Source"
    size="md"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <form class="space-y-4" @submit.prevent="submitMapping">
      <!-- Item + Unit Cost Summary -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
        <div class="min-w-0">
          <p class="text-[10px] font-black uppercase tracking-widest text-indigo-400">Item / Product</p>
          <p class="text-xs font-bold text-crm-text truncate mt-1">{{ item?.product || 'Untitled line item' }}</p>
        </div>
        <div>
          <label class="block text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">
            Unit Cost ({{ currency }})
          </label>
          <input
            v-model.number="form.unitCost"
            type="number"
            step="0.01"
            min="0"
            class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-sm font-bold text-crm-text text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
            data-cost-map-unit-cost
          />
        </div>
      </div>

      <!-- Provided by Manager Toggle -->
      <label class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors" :class="form.providedByManager ? 'bg-amber-50/80 border-amber-300' : 'bg-white border-crm-border hover:bg-crm-raised/30'">
        <input
          v-model="form.providedByManager"
          type="checkbox"
          class="w-4 h-4 mt-0.5 shrink-0 rounded border-crm-border text-amber-600 focus:ring-amber-500"
          data-cost-map-manager-checkbox
        />
        <div>
          <span class="text-xs font-bold text-crm-text block">Provided by Manager</span>
          <span class="text-[11px] text-crm-muted">Check when rate was given internally by a manager without a supplier quote. Still recorded and sortable in pricing reports.</span>
        </div>
      </label>

      <!-- Supplier Selection (when not Provided by Manager) -->
      <div v-if="!form.providedByManager" class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label class="text-xs font-bold text-crm-text">
            Supplier <span class="text-rose-500">*</span>
          </label>
          <button
            type="button"
            class="inline-flex items-center gap-1 text-xs font-bold text-crm-accent hover:underline"
            data-cost-map-new-supplier-toggle
            @click="showNewSupplier = !showNewSupplier"
          >
            <Plus v-if="!showNewSupplier" class="w-3.5 h-3.5" />
            <span>{{ showNewSupplier ? 'Back to supplier list' : '+ New Supplier' }}</span>
          </button>
        </div>

        <!-- Inline Quick New Supplier -->
        <div v-if="showNewSupplier" class="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2.5" data-cost-map-new-supplier-form>
          <p class="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Create Supplier</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <UiInput v-model="newSupplier.name" label="Supplier Name *" placeholder="e.g. TechDistribute LLC" />
            <UiInput v-model="newSupplier.contactName" label="Contact Person" placeholder="Optional" />
            <UiInput v-model="newSupplier.phone" label="Phone" placeholder="+971..." />
            <UiInput v-model="newSupplier.email" type="email" label="Email" placeholder="sales@supplier.com" />
          </div>
          <p v-if="newSupplierError" class="text-xs text-rose-600 font-medium">{{ newSupplierError }}</p>
          <div class="flex justify-end gap-2">
            <UiButton type="button" size="sm" variant="secondary" :disabled="creatingSupplier" @click="showNewSupplier = false">Cancel</UiButton>
            <UiButton type="button" size="sm" :loading="creatingSupplier" @click="createSupplier">Save &amp; Select</UiButton>
          </div>
        </div>

        <!-- Searchable Supplier Picker -->
        <div v-else class="space-y-1.5">
          <div class="relative">
            <Search class="w-3.5 h-3.5 text-crm-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              v-model="supplierSearch"
              type="text"
              placeholder="Search supplier name..."
              class="w-full bg-white border border-crm-border rounded-lg pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
              data-cost-map-supplier-search
            />
          </div>
          <div class="max-h-40 overflow-y-auto rounded-lg border border-crm-border divide-y divide-crm-border bg-white">
            <div v-if="loadingSuppliers" class="px-3 py-3 text-xs text-crm-muted">Loading suppliers...</div>
            <button
              v-for="s in filteredSuppliers"
              :key="s.id"
              type="button"
              class="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors hover:bg-crm-raised/60"
              :class="form.supplierId === s.id ? 'bg-emerald-50/80 text-emerald-800 font-bold' : 'text-crm-text'"
              data-cost-map-supplier-option
              @click="form.supplierId = s.id"
            >
              <div class="min-w-0">
                <p class="truncate">{{ s.name }}</p>
                <p v-if="s.contactName || s.phone" class="text-[11px] text-crm-muted truncate">
                  {{ [s.contactName, s.phone].filter(Boolean).join(' · ') }}
                </p>
              </div>
              <Check v-if="form.supplierId === s.id" class="w-4 h-4 text-emerald-600 shrink-0" />
            </button>
            <div v-if="!loadingSuppliers && !filteredSuppliers.length" class="px-3 py-3 text-xs text-crm-muted italic">
              No matching suppliers found. Click "+ New Supplier" above to add one.
            </div>
          </div>
        </div>
      </div>

      <!-- Quote Received Date + Ref -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-bold text-crm-text mb-1">
            {{ form.providedByManager ? 'Rate Received Date' : 'Quote Received Date' }} <span class="text-rose-500">*</span>
          </label>
          <input
            v-model="form.quoteReceivedDate"
            type="date"
            required
            max="2099-12-31"
            class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-xs font-semibold text-crm-text focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
            data-cost-map-date
          />
        </div>
        <UiInput
          v-model="form.quoteRef"
          label="Vendor Quote Ref # (Optional)"
          placeholder="e.g. SQ-8821"
        />
      </div>

      <div>
        <label class="block text-xs font-bold text-crm-text mb-1">Notes (Optional)</label>
        <textarea
          v-model="form.notes"
          rows="2"
          maxlength="2000"
          placeholder="Lead time, validity, or pricing remarks..."
          class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent resize-none"
        />
      </div>

      <p v-if="formError" class="text-xs text-rose-600 font-medium bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
        {{ formError }}
      </p>

      <div class="flex items-center justify-between gap-2 pt-3 border-t border-crm-border">
        <UiButton
          v-if="item?.costSource"
          type="button"
          variant="ghost"
          size="sm"
          class="text-rose-600 hover:bg-rose-50"
          @click="clearMapping"
        >
          Clear Mapping
        </UiButton>
        <div v-else />
        <div class="flex items-center gap-2">
          <UiButton type="button" variant="secondary" @click="$emit('update:modelValue', false)">Cancel</UiButton>
          <UiButton type="submit" data-cost-map-save>Save Cost Source</UiButton>
        </div>
      </div>
    </form>
  </UiModal>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue';
import { Search, Plus, Check } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  item: { type: Object, default: null },
  currency: { type: String, default: 'AED' }
});

const emit = defineEmits(['update:modelValue', 'save']);

const api = useApi();
const suppliers = ref([]);
const loadingSuppliers = ref(false);
const supplierSearch = ref('');
const showNewSupplier = ref(false);
const creatingSupplier = ref(false);
const newSupplierError = ref('');
const formError = ref('');

const todayIso = () => new Date().toISOString().slice(0, 10);

const form = reactive({
  unitCost: 0,
  providedByManager: false,
  supplierId: '',
  quoteReceivedDate: todayIso(),
  quoteRef: '',
  notes: ''
});

const newSupplier = reactive({
  name: '',
  contactName: '',
  phone: '',
  email: ''
});

async function loadSuppliers() {
  loadingSuppliers.value = true;
  try {
    const res = await api.get('/quotes/supplier-options');
    suppliers.value = Array.isArray(res) ? res : (res?.items || res?.data || []);
  } catch {
    suppliers.value = [];
  } finally {
    loadingSuppliers.value = false;
  }
}

watch(() => props.modelValue, (open) => {
  if (!open) return;
  formError.value = '';
  newSupplierError.value = '';
  showNewSupplier.value = false;
  supplierSearch.value = '';
  const it = props.item || {};
  form.unitCost = Number(it.unitCost) || 0;
  form.providedByManager = it.costSource === 'MANAGER';
  form.supplierId = it.costSource === 'SUPPLIER' ? (it.supplierId || '') : '';
  form.quoteReceivedDate = it.supplierQuoteDate ? String(it.supplierQuoteDate).slice(0, 10) : todayIso();
  form.quoteRef = it.supplierQuoteRef || '';
  form.notes = it.supplierQuoteNotes || '';
  loadSuppliers();
});

const filteredSuppliers = computed(() => {
  const q = supplierSearch.value.trim().toLowerCase();
  if (!q) return suppliers.value;
  return suppliers.value.filter(s =>
    `${s.name || ''} ${s.contactName || ''} ${s.phone || ''}`.toLowerCase().includes(q)
  );
});

async function createSupplier() {
  newSupplierError.value = '';
  if (!newSupplier.name.trim()) {
    newSupplierError.value = 'Supplier name is required.';
    return;
  }
  creatingSupplier.value = true;
  try {
    const created = await api.post('/quotes/suppliers', {
      name: newSupplier.name.trim(),
      contactName: newSupplier.contactName.trim() || undefined,
      phone: newSupplier.phone.trim() || undefined,
      email: newSupplier.email.trim() || undefined
    });
    if (created?.id) {
      suppliers.value = [created, ...suppliers.value.filter(s => s.id !== created.id)];
      form.supplierId = created.id;
      showNewSupplier.value = false;
      Object.assign(newSupplier, { name: '', contactName: '', phone: '', email: '' });
    }
  } catch (err) {
    newSupplierError.value = err?.data?.message || err?.message || 'Could not create supplier.';
  } finally {
    creatingSupplier.value = false;
  }
}

function submitMapping() {
  formError.value = '';
  if (!form.providedByManager && !form.supplierId) {
    formError.value = 'Select a supplier or check "Provided by Manager".';
    return;
  }
  if (!form.quoteReceivedDate) {
    formError.value = 'Quote received date is required.';
    return;
  }
  const sup = suppliers.value.find(s => s.id === form.supplierId);
  emit('save', {
    unitCost: Math.max(0, Number(form.unitCost) || 0),
    costSource: form.providedByManager ? 'MANAGER' : 'SUPPLIER',
    supplierId: form.providedByManager ? null : form.supplierId,
    supplierName: form.providedByManager ? 'Provided by Manager' : (sup?.name || 'Supplier'),
    supplierQuoteDate: form.quoteReceivedDate,
    supplierQuoteRef: form.quoteRef.trim() || null,
    supplierQuoteNotes: form.notes.trim() || null
  });
  emit('update:modelValue', false);
}

function clearMapping() {
  emit('save', {
    unitCost: Math.max(0, Number(form.unitCost) || 0),
    costSource: null,
    supplierId: null,
    supplierName: null,
    supplierQuoteDate: null,
    supplierQuoteRef: null,
    supplierQuoteNotes: null
  });
  emit('update:modelValue', false);
}
</script>
