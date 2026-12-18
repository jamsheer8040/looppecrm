<template>
  <div class="space-y-6">
    <div>
      <h2 class="text-2xl font-bold text-crm-text">Masters Settings</h2>
      <p class="text-sm text-crm-muted mt-1">Manage reusable master lists across sales, catalog, and finance</p>
    </div>

    <!-- Master Category Pills -->
    <div class="flex flex-wrap items-center gap-1.5 p-1.5 bg-crm-raised/70 rounded-xl border border-crm-border w-fit">
      <button
        v-for="tab in masterTabs"
        :key="tab.id"
        type="button"
        class="flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-lg transition-all"
        :class="activeMaster === tab.id ? 'bg-white text-crm-accent shadow-sm border border-crm-border' : 'text-crm-muted hover:text-crm-text'"
        @click="activeMaster = tab.id"
      >
        <component :is="tab.icon" class="w-3.5 h-3.5" />
        {{ tab.label }}
      </button>
    </div>

    <!-- Active Master Panel -->
    <SettingsMastersStringMasterPanel
      v-if="activeMaster === 'paymentTerms' && canConfigureAdmin"
      title="Payment Terms"
      description="Manage reusable payment terms for quotation dropdowns."
      endpoint="/settings/payment-terms"
      item-label="Payment Term"
      placeholder="e.g. 100% Advance, Net 30, 50% Advance / 50% Delivery..."
      :max-length="120"
    />

    <SettingsMastersNameMasterPanel
      v-else-if="activeMaster === 'brands'"
      title="Product Brands"
      description="Manage brands for products and leads."
      item-label="Brand"
      placeholder="e.g. SonicWall, Cisco, Apple"
      :items="brandStore.brands"
      :on-create="(name) => brandStore.createBrand(name)"
      :on-update="(id, name) => brandStore.updateBrand(id, name)"
      :on-delete="(id) => brandStore.deleteBrand(id)"
    />

    <SettingsMastersNameMasterPanel
      v-else-if="activeMaster === 'categories'"
      title="Product Categories"
      description="Define categories for organizing products and services."
      item-label="Category"
      placeholder="e.g. Hardware, Security, Consulting"
      :items="categoryStore.categories"
      :on-create="(name) => categoryStore.createCategory(name)"
      :on-update="(id, name) => categoryStore.updateCategory(id, name)"
      :on-delete="(id) => categoryStore.deleteCategory(id)"
    />

    <SettingsMastersCurrencyMasterPanel
      v-else-if="activeMaster === 'currency'"
    />

    <SettingsMastersStringMasterPanel
      v-else-if="activeMaster === 'industries' && canConfigureAdmin"
      title="Industries"
      description="Manage industry segments used in lead capture and profiling."
      endpoint="/settings/industries"
      item-label="Industry"
      placeholder="e.g. Technology, Healthcare, Hospitality..."
      :max-length="150"
    />

    <SettingsMastersStringMasterPanel
      v-else-if="activeMaster === 'leadSources' && canConfigureAdmin"
      title="Lead Sources"
      description="Manage lead acquisition sources available when creating or editing leads."
      endpoint="/settings/lead-sources"
      item-label="Lead Source"
      placeholder="e.g. Referral, LinkedIn, Exhibition..."
      :max-length="80"
      mode="labeled"
    />
  </div>
</template>

<script setup>
import { Banknote, Bookmark, List, Briefcase, Compass } from 'lucide-vue-next';

const props = defineProps({
  modelValue: { type: String, default: '' },
  canConfigureAdmin: Boolean
});

const emit = defineEmits(['update:modelValue']);

const brandStore = useProductBrandsStore();
const categoryStore = useProductCategoriesStore();
const currencyStore = useCurrencyStore();

const masterTabs = computed(() => {
  const tabs = [];
  if (props.canConfigureAdmin) {
    tabs.push({ id: 'paymentTerms', label: 'Payment Terms', icon: Banknote });
  }
  tabs.push({ id: 'brands', label: 'Product Brands', icon: Bookmark });
  tabs.push({ id: 'categories', label: 'Product Categories', icon: List });
  tabs.push({ id: 'currency', label: 'Currency', icon: Banknote });
  if (props.canConfigureAdmin) {
    tabs.push({ id: 'industries', label: 'Industries', icon: Briefcase });
    tabs.push({ id: 'leadSources', label: 'Lead Sources', icon: Compass });
  }
  return tabs;
});

const activeMaster = ref(props.modelValue || (props.canConfigureAdmin ? 'paymentTerms' : 'brands'));

watch(() => props.modelValue, (val) => {
  if (val && masterTabs.value.some(t => t.id === val)) {
    activeMaster.value = val;
  }
}, { immediate: true });

watch(activeMaster, (val) => {
  emit('update:modelValue', val);
  if (val === 'brands') brandStore.fetchBrands().catch(() => {});
  if (val === 'categories') categoryStore.fetchCategories().catch(() => {});
  if (val === 'currency') currencyStore.fetchCurrencies().catch(() => {});
}, { immediate: true });
</script>
