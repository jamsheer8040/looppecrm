<template>
  <UiModal
    :model-value="modelValue"
    :title="isEdit ? 'Edit Customer' : 'Create New Customer'"
    size="lg"
    @update:modelValue="$emit('update:modelValue', $event)"
  >
    <form @submit.prevent="handleSubmit" class="space-y-5">
      <!-- Name & Company -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <UiInput
          v-model="form.name"
          label="Customer Name"
          placeholder="e.g. John Smith"
          required
          :disabled="loading"
        />
        <UiInput
          v-model="form.company"
          label="Company Name"
          placeholder="e.g. Acme Corp"
          :disabled="loading"
        />
      </div>

      <!-- Email & Phone -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <UiInput
          v-model="form.email"
          label="Email Address"
          type="email"
          placeholder="john@example.com"
          :disabled="loading"
        />
        <UiInput
          v-model="form.phone"
          label="Phone Number"
          placeholder="+1 234 567 890"
          :required="!isEdit"
          :disabled="loading"
        />
      </div>

      <!-- Country & Industry -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <UiInput
          v-model="form.country"
          label="Country"
          placeholder="e.g. United Arab Emirates"
          :disabled="loading"
        />
        <div>
          <UiSelect
            :model-value="form.industry"
            label="Industry"
            :options="industryOptions"
            :disabled="loading"
            @update:modelValue="onIndustrySelect"
          />
          <p v-if="autoIndustrySource" class="text-[11px] text-emerald-600 font-medium mt-1">
            Auto-picked from existing record ({{ autoIndustrySource }})
          </p>
        </div>
      </div>

      <UiSelect v-if="!isEdit && canChoose" v-model="accountManagerId" label="Account Manager" :options="assignees.options.value" :disabled="loading" data-customer-manager />

      <div v-if="error" class="p-3 rounded-lg bg-rose-50 border border-rose-100 text-xs text-rose-600 font-medium">
        {{ error }}
      </div>

      <div class="flex justify-end gap-3 pt-4 border-t border-crm-border">
        <UiButton variant="ghost" type="button" @click="$emit('update:modelValue', false)" :disabled="loading">
          Cancel
        </UiButton>
        <UiButton type="submit" :loading="loading">
          {{ isEdit ? 'Save Changes' : 'Create Customer' }}
        </UiButton>
      </div>
    </form>
  </UiModal>
</template>

<script setup>
import { reactive, ref, computed, watch } from 'vue';
import { useCustomersStore } from '~/stores/customers.store';
import { useToast } from '~/composables/useToast';
import { findMatchingFirmIndustry } from '~/utils/firmIndustryMatch';

const props = defineProps({
  modelValue: Boolean,
  customer: Object,
  initialName: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:modelValue', 'saved']);
const customersStore = useCustomersStore();
const branchesStore = useBranchesStore();
const api = useApi();
const toast = useToast();

const assignees = useAssignees();
const canChoose = computed(() => assignees.isManager.value && useAuthStore().hasPermission('leads', 'assign'));
const accountManagerId = ref('');

const loading = ref(false);
const error = ref(null);
const masterIndustries = ref([]);
const industryManual = ref(false);
const autoIndustrySource = ref('');
let matchTimer = null;
const isEdit = computed(() => !!props.customer?.id);

const form = reactive({
  name: '',
  company: '',
  email: '',
  phone: '',
  country: '',
  industry: '',
  brandId: '',
  brandName: ''
});

const industryOptions = computed(() => {
  const opts = [{ label: 'Select industry...', value: '' }];
  const names = [...masterIndustries.value];
  if (form.industry && !names.includes(form.industry)) names.unshift(form.industry);
  for (const name of names) opts.push({ label: name, value: name });
  return opts;
});

const loadIndustries = async () => {
  try {
    const list = await api.get('/industries');
    if (Array.isArray(list)) masterIndustries.value = list;
  } catch { /* ignore */ }
};

const onIndustrySelect = (val) => {
  form.industry = val;
  industryManual.value = Boolean(val);
  autoIndustrySource.value = '';
};

const resetForm = () => {
  form.name = '';
  form.company = '';
  form.email = '';
  form.phone = '';
  form.country = '';
  form.industry = '';
  form.brandId = '';
  form.brandName = '';
  industryManual.value = false;
  autoIndustrySource.value = '';
  error.value = null;
};

watch(() => props.modelValue, (isOpen) => {
  if (isOpen) {
    loadIndustries();
    accountManagerId.value = assignees.myId.value;
    if (!props.customer && canChoose.value) assignees.load();
    if (props.customer) {
      form.name = props.customer.name || '';
      form.company = props.customer.company || '';
      form.email = props.customer.email || '';
      form.phone = props.customer.phone || '';
      form.country = props.customer.country || '';
      form.industry = props.customer.industry || props.customer.lead?.industry || '';
      form.brandId = props.customer.brandId || '';
      form.brandName = props.customer.brandName || '';
      industryManual.value = Boolean(form.industry);
      autoIndustrySource.value = '';
    } else {
      resetForm();
      if (props.initialName) form.name = props.initialName;
    }
  }
}, { immediate: true });

watch(() => [form.company, form.name, form.phone], ([company, name, phone]) => {
  if (!props.modelValue || isEdit.value || industryManual.value) return;
  const term = [company, name, phone].map(v => String(v || '').trim()).find(v => v.length >= 3);
  if (matchTimer) clearTimeout(matchTimer);
  if (!term) {
    if (autoIndustrySource.value) {
      form.industry = '';
      autoIndustrySource.value = '';
    }
    return;
  }
  matchTimer = setTimeout(async () => {
    try {
      const res = await api.get('/leads/matches', {
        q: term,
        branchId: branchesStore.activeBranchId || undefined
      });
      if (industryManual.value) return;
      const firmHit = findMatchingFirmIndustry(company || name || term, res?.customers || [], res?.leads || [], phone);
      if (firmHit) {
        form.industry = firmHit.industry;
        autoIndustrySource.value = firmHit.sourceLabel;
      } else if (autoIndustrySource.value) {
        form.industry = '';
        autoIndustrySource.value = '';
      }
    } catch { /* ignore */ }
  }, 250);
});

const handleSubmit = async () => {
  error.value = null;
  if (!form.name || !form.name.trim()) {
    error.value = 'Customer Name is required.';
    return;
  }
  if (!isEdit.value && !form.phone?.trim()) {
    error.value = 'Phone Number is required.';
    return;
  }

  loading.value = true;
  try {
    let savedRecord = null;
    if (isEdit.value) {
      savedRecord = await customersStore.updateCustomer(props.customer.id, { ...form });
      toast.showSuccess('Customer updated successfully');
    } else {
      savedRecord = await customersStore.createCustomer({ ...form, ...(canChoose.value ? { accountManagerId: assigneeValue(accountManagerId.value) } : {}) });
      toast.showSuccess('Customer created successfully');
    }
    resetForm();
    emit('update:modelValue', false);
    emit('saved', savedRecord);
  } catch (err) {
    error.value = err?.data?.message || err?.message || 'Failed to save customer';
  } finally {
    loading.value = false;
  }
};
</script>
