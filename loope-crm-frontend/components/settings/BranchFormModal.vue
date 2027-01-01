<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:model-value', $event)"
    :title="branch ? 'Edit Branch' : 'Create New Branch'"
    size="md"
  >
    <form @submit.prevent="handleSubmit" class="space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UiInput
          v-model="form.name"
          label="Branch Name"
          placeholder="e.g. Dubai HQ"
          required
          :disabled="loading"
        />
        
        <div class="space-y-1.5">
          <UiInput
            v-model="form.code"
            label="Branch Code"
            placeholder="e.g. DXB"
            required
            maxlength="4"
            :disabled="loading"
            class="uppercase"
            @input="form.code = form.code.toUpperCase().replace(/[^A-Z]/g, '')"
          />
          <p class="text-[10px] text-crm-muted font-medium">Short identifier shown on badges throughout the CRM (2-4 uppercase letters)</p>
        </div>
      </div>

      <div data-branch-currency>
        <UiSelect v-model="form.currency" label="Base Currency" :options="currencyOptions" :disabled="loading" />
        <p class="text-xs text-crm-muted mt-1.5">Prices, quotations, orders and reports of this branch are in this currency. Totals over all branches are converted to {{ company }}. It cannot be changed once the branch has priced records.</p>
      </div>

      <div class="space-y-4">
        <label class="text-xs font-bold text-crm-text uppercase tracking-widest pl-1">Branch Identity Color</label>
        <SettingsColorPickerSwatches v-model="form.color" />
      </div>

      <!-- Live Preview -->
      <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border border-dashed">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-crm-muted uppercase tracking-widest">Badge Preview:</span>
          <UiBranchBadge 
            :code="form.code || 'ABC'" 
            :color="form.color || '#6366F1'" 
            :name="form.name || 'Preview Branch'"
            size="md" 
          />
        </div>
      </div>

      <div v-if="branch" class="flex items-center gap-3 p-4 bg-slate-50 rounded-xl">
        <input 
          type="checkbox" 
          id="isActive" 
          v-model="form.isActive"
          class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent cursor-pointer"
        />
        <label for="isActive" class="text-sm font-bold text-crm-text cursor-pointer select-none">Active Branch Status</label>
      </div>

      <div class="flex justify-end gap-3 pt-2">
        <UiButton variant="ghost" @click="$emit('update:model-value', false)">Cancel</UiButton>
        <UiButton type="submit" :loading="loading">
          {{ branch ? 'Save Changes' : 'Create Branch' }}
        </UiButton>
      </div>
    </form>
  </UiModal>
</template>

<script setup>
const props = defineProps({
  modelValue: Boolean,
  branch: {
    type: Object,
    default: null
  }
});

const emit = defineEmits(['update:model-value', 'saved']);

const branchesStore = useBranchesStore();
const toast = useToast();

const loading = ref(false);
const form = reactive({
  name: '',
  code: '',
  color: '#6366F1',
  currency: '',
  isActive: true
});

const currencyStore = useCurrencyStore();
const company = computed(() => currencyStore.defaultCurrency.code);
// Only currencies with an exchange rate can be used.
const currencyOptions = computed(() => [...new Set([company.value, ...currencyStore.currencies.map(c => c.code).filter(currencyStore.rateOf), form.currency || company.value])]
  .map(code => ({ label: code === company.value ? `${code} (company currency)` : code, value: code })));
watch(() => props.modelValue, open => { if (open) currencyStore.fetchCurrencies(); });

watch(() => props.branch, (newVal) => {
  if (newVal) {
    form.name = newVal.name;
    form.code = newVal.code;
    form.color = newVal.color;
    form.currency = newVal.currency || company.value;
    form.isActive = newVal.isActive;
  } else {
    form.name = '';
    form.code = '';
    form.color = '#6366F1';
    form.currency = company.value;
    form.isActive = true;
  }
}, { immediate: true });

const handleSubmit = async () => {
  if (loading.value) return;
  
  // Validation
  if (form.code.length < 2) {
    toast.showError('Branch code must be 2-4 characters');
    return;
  }

  loading.value = true;
  try {
    if (props.branch) {
      await branchesStore.updateBranch(props.branch.id, form);
      toast.showSuccess('Branch updated successfully');
    } else {
      await branchesStore.createBranch(form);
      toast.showSuccess('Branch created successfully');
    }
    emit('saved');
    emit('update:model-value', false);
  } catch (err) {
    toast.showError(err.data?.message || 'Failed to save branch');
  } finally {
    loading.value = false;
  }
};
</script>
