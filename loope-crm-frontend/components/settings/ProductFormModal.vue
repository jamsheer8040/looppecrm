<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="isEditing ? 'Edit Product/Service' : 'Add New Product/Service'"
    size="md"
  >
    <div class="space-y-4">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UiInput
          v-model="form.name"
          label="Product Name"
          placeholder="e.g. Standard Consultation"
          required
        />
        <UiInput
          v-model="form.sku"
          label="SKU / Code"
          placeholder="e.g. SERV-001"
        />
      </div>

      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Description</label>
        <textarea 
          v-model="form.description"
          rows="3" 
          placeholder="Details about this product or service..." 
          class="w-full bg-white border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
        ></textarea>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UiInput
          v-model.number="form.unitPrice"
          type="number"
          step="any"
          min="0"
          :label="`Sales Price (${currency})`"
          placeholder="0.00"
          required
        />
        <UiInput
          v-model.number="form.unitCost"
          type="number"
          step="any"
          min="0"
          :label="`Cost Price (Internal, ${currency})`"
          placeholder="0.00"
        />
      </div>

      <UiInput v-model="form.warrantyMonths" type="number" min="0" max="120" label="Warranty (months)" placeholder="Blank = default from Settings → Service" />

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UiSelect
          v-model="form.categoryId"
          label="Category"
          :options="categoryOptions"
          placeholder="Select a category"
        />
        <UiSelect
          v-model="form.brandId"
          label="Brand"
          :options="brandOptions"
          placeholder="Select a brand"
        />
        <div class="flex items-center gap-2 pt-8 col-span-1 md:col-span-2">
          <input 
            type="checkbox" 
            v-model="form.isActive" 
            id="product-active"
            class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent"
          />
          <label for="product-active" class="text-sm font-medium text-crm-text">Available for Quotes</label>
        </div>
      </div>
    </div>

    <template #footer>
      <UiButton variant="ghost" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton 
        class="bg-crm-accent text-white" 
        :disabled="!isValid || submitting"
        @click="handleSubmit"
      >
        <template #leading v-if="submitting"><RefreshCw class="w-4 h-4 animate-spin" /></template>
        {{ isEditing ? 'Save Changes' : 'Create Product' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { RefreshCw } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  product: Object
});

const emit = defineEmits(['update:modelValue', 'saved']);

const productsStore = useProductsStore();
const categoryStore = useProductCategoriesStore();
const brandStore = useProductBrandsStore();
const submitting = ref(false);

const categoryOptions = computed(() => [
  { label: 'None', value: '' },
  ...categoryStore.categories.map(c => ({ label: c.name, value: c.id }))
]);

const brandOptions = computed(() => [
  { label: 'None', value: '' },
  ...brandStore.brands.map(b => ({ label: b.name, value: b.id }))
]);

const form = reactive({
  name: '',
  sku: '',
  description: '',
  unitPrice: 0,
  unitCost: 0,
  warrantyMonths: '',
  categoryId: '',
  brandId: '',
  isActive: true
});

const isEditing = computed(() => !!props.product);
const currency = computed(() => useCurrencyStore().codeFor(props.product?.branchId));
const isValid = computed(() => form.name.trim() && form.unitPrice >= 0);

watch(() => props.modelValue, (isOpen) => {
  if (isOpen) {
    if (props.product) {
      form.name = props.product.name;
      form.sku = props.product.sku || '';
      form.description = props.product.description || '';
      form.unitPrice = Number(props.product.unitPrice);
      form.unitCost = Number(props.product.unitCost);
      form.warrantyMonths = props.product.warrantyMonths ?? '';
      form.categoryId = props.product.categoryId || '';
      form.brandId = props.product.brandId || '';
      form.isActive = props.product.isActive;
    } else {
      form.name = '';
      form.sku = '';
      form.description = '';
      form.unitPrice = 0;
      form.unitCost = 0;
      form.warrantyMonths = '';
      form.categoryId = '';
      form.brandId = '';
      form.isActive = true;
    }
  }
});

const handleSubmit = async () => {
  submitting.value = true;
  try {
    if (isEditing.value) {
      await productsStore.updateProduct(props.product.id, { ...form });
    } else {
      await productsStore.createProduct({ ...form });
    }
    emit('saved');
    emit('update:modelValue', false);
  } finally {
    submitting.value = false;
  }
};
onMounted(() => {
  categoryStore.fetchCategories();
  brandStore.fetchBrands();
});
</script>
