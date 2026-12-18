<template>
  <div class="relative w-full" ref="containerRef">
    <label v-if="label" class="block text-xs font-semibold text-crm-text mb-1.5">
      {{ label }} <span class="text-crm-muted font-normal">(Optional)</span>
    </label>

    <div class="relative flex items-center">
      <input
        type="text"
        v-model="searchQuery"
        @focus="isOpen = true"
        @input="handleInput"
        :placeholder="placeholder || 'Search or type brand name...'"
        class="w-full px-3.5 py-2 text-sm bg-crm-card border border-crm-border rounded-lg text-crm-text placeholder:text-crm-muted focus:outline-none focus:border-crm-accent focus:ring-1 focus:ring-crm-accent pr-8 transition-colors"
      />

      <button
        v-if="searchQuery"
        type="button"
        @click="clearSelection"
        class="absolute right-2.5 p-1 text-crm-muted hover:text-crm-text transition-colors"
        title="Clear selection"
      >
        <X class="w-3.5 h-3.5" />
      </button>
      <ChevronDown
        v-else
        class="absolute right-2.5 w-4 h-4 text-crm-muted pointer-events-none"
      />
    </div>

    <!-- Dropdown List -->
    <div
      v-if="isOpen"
      class="absolute z-50 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-crm-border rounded-lg shadow-lg py-1 scrollbar-thin text-xs"
    >
      <!-- Option to Add New Typed Brand if no exact match -->
      <div
        v-if="showAddNewOption"
        @click="selectNewBrand(searchQuery)"
        class="px-3 py-2 cursor-pointer bg-indigo-50/70 hover:bg-indigo-100 text-crm-accent font-medium flex items-center gap-1.5 border-b border-indigo-100"
      >
        <Plus class="w-3.5 h-3.5" />
        <span>Add <strong>"{{ searchQuery }}"</strong> as new Brand</span>
      </div>

      <!-- Filtered Brand Master List -->
      <div
        v-for="brand in filteredBrands"
        :key="brand.id"
        @click="selectExistingBrand(brand)"
        class="px-3 py-2 cursor-pointer hover:bg-crm-raised flex items-center justify-between text-crm-text transition-colors"
        :class="{ 'bg-indigo-50/40 text-crm-accent font-semibold': isSelected(brand) }"
      >
        <span>{{ brand.name }}</span>
        <Check v-if="isSelected(brand)" class="w-3.5 h-3.5 text-crm-accent" />
      </div>

      <!-- Empty State when nothing matches and no query -->
      <div
        v-if="filteredBrands.length === 0 && !searchQuery.trim()"
        class="px-3 py-3 text-center text-crm-muted italic"
      >
        No brands found in Brand Master. Type to add one!
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useProductBrandsStore } from '~/stores/product-brands.store';
import { ChevronDown, X, Plus, Check } from 'lucide-vue-next';

const props = defineProps({
  modelValue: String, // brandId or brandName
  brandName: String,
  label: {
    type: String,
    default: 'Brand'
  },
  placeholder: String
});

const emit = defineEmits(['update:modelValue', 'update:brandName']);

const brandsStore = useProductBrandsStore();
const searchQuery = ref('');
const isOpen = ref(false);
const containerRef = ref(null);

onMounted(async () => {
  if (!brandsStore.brands.length) {
    await brandsStore.fetchBrands();
  }
  syncInitialValue();
});

// Watch for initial value or external model changes
const syncInitialValue = () => {
  if (props.brandName) {
    searchQuery.value = props.brandName;
  } else if (props.modelValue) {
    const found = brandsStore.brands.find(b => b.id === props.modelValue);
    if (found) searchQuery.value = found.name;
  }
};

watch(() => [props.modelValue, props.brandName, brandsStore.brands], () => {
  if (!isOpen.value) {
    syncInitialValue();
  }
}, { deep: true });

const filteredBrands = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) return brandsStore.brands;
  return brandsStore.brands.filter(b => b.name.toLowerCase().includes(query));
});

const showAddNewOption = computed(() => {
  const query = searchQuery.value.trim();
  if (!query) return false;
  const exactMatch = brandsStore.brands.some(
    b => b.name.toLowerCase() === query.toLowerCase()
  );
  return !exactMatch;
});

const isSelected = (brand) => {
  return props.modelValue === brand.id || props.brandName?.toLowerCase() === brand.name.toLowerCase();
};

const handleInput = () => {
  isOpen.value = true;
  // Emit typed string as brandName so parent captures it
  emit('update:modelValue', '');
  emit('update:brandName', searchQuery.value);
};

const selectExistingBrand = (brand) => {
  searchQuery.value = brand.name;
  emit('update:modelValue', brand.id);
  emit('update:brandName', brand.name);
  isOpen.value = false;
};

const selectNewBrand = (name) => {
  const trimmed = name.trim();
  searchQuery.value = trimmed;
  emit('update:modelValue', '');
  emit('update:brandName', trimmed);
  isOpen.value = false;
};

const clearSelection = () => {
  searchQuery.value = '';
  emit('update:modelValue', '');
  emit('update:brandName', '');
  isOpen.value = false;
};

// Close dropdown on outside click
const handleClickOutside = (e) => {
  if (containerRef.value && !containerRef.value.contains(e.target)) {
    isOpen.value = false;
  }
};

onMounted(() => {
  document.addEventListener('click', handleClickOutside);
});

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside);
});
</script>
