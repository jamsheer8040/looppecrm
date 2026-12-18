<template>
  <div class="relative w-full md:w-56" ref="containerRef">
    <div
      @click="isOpen = !isOpen"
      class="w-full px-3 py-2 text-xs bg-white border border-crm-border rounded-lg text-crm-text cursor-pointer hover:border-crm-accent/50 focus:outline-none transition-all flex items-center justify-between shadow-sm select-none"
      :class="{ 'border-crm-accent ring-1 ring-crm-accent/20': isOpen, 'bg-indigo-50/30': selectedIds.length > 0 }"
    >
      <div class="flex items-center gap-2 truncate">
        <Tag class="w-3.5 h-3.5 text-crm-muted flex-shrink-0" :class="{ 'text-crm-accent': selectedIds.length > 0 }" />
        <span class="truncate font-medium text-crm-text">
          {{ labelText }}
        </span>
      </div>

      <div class="flex items-center gap-1.5 flex-shrink-0">
        <span
          v-if="selectedIds.length > 0"
          class="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold text-white bg-crm-accent rounded-full min-w-[18px]"
        >
          {{ selectedIds.length }}
        </span>
        <button
          v-if="selectedIds.length > 0"
          type="button"
          @click.stop="clearAll"
          class="p-0.5 hover:bg-crm-raised rounded text-crm-muted hover:text-crm-text transition-colors"
          title="Clear brand filter"
        >
          <X class="w-3.5 h-3.5" />
        </button>
        <ChevronDown
          class="w-3.5 h-3.5 text-crm-muted transition-transform duration-200"
          :class="{ 'rotate-180': isOpen }"
        />
      </div>
    </div>

    <!-- Dropdown Menu -->
    <Transition
      enter-active-class="transition duration-100 ease-out"
      enter-from-class="transform scale-95 opacity-0"
      enter-to-class="transform scale-100 opacity-100"
      leave-active-class="transition duration-75 ease-in"
      leave-from-class="transform scale-100 opacity-100"
      leave-to-class="transform scale-95 opacity-0"
    >
      <div
        v-if="isOpen"
        class="absolute z-50 left-0 right-0 mt-1 bg-white border border-crm-border rounded-xl shadow-xl py-2 scrollbar-thin text-xs min-w-[220px]"
      >
        <!-- Search Box -->
        <div class="px-2 pb-2 mb-1 border-b border-crm-border">
          <div class="relative flex items-center">
            <Search class="w-3.5 h-3.5 absolute left-2.5 text-crm-muted" />
            <input
              type="text"
              v-model="searchQuery"
              placeholder="Search brands..."
              class="w-full pl-8 pr-3 py-1.5 text-xs bg-crm-card border border-crm-border rounded-md text-crm-text focus:outline-none focus:border-crm-accent placeholder:text-crm-muted"
            />
          </div>
        </div>

        <!-- Quick Select Controls -->
        <div class="px-3 py-1 flex items-center justify-between text-[11px] text-crm-muted border-b border-crm-border/60 pb-1.5 mb-1">
          <button
            type="button"
            @click="selectAll"
            class="hover:text-crm-accent font-medium transition-colors"
          >
            Select All
          </button>
          <button
            type="button"
            @click="clearAll"
            class="hover:text-crm-danger font-medium transition-colors"
          >
            Deselect All
          </button>
        </div>

        <!-- Options List -->
        <div class="max-h-52 overflow-y-auto px-1 space-y-0.5 scrollbar-thin">
          <!-- Unassigned Option -->
          <label
            class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer hover:bg-crm-raised transition-colors"
            :class="{ 'bg-indigo-50/60 text-crm-accent font-semibold': isSelected('unassigned') }"
          >
            <input
              type="checkbox"
              :checked="isSelected('unassigned')"
              @change="toggleSelect('unassigned')"
              class="w-3.5 h-3.5 rounded text-crm-accent focus:ring-crm-accent border-crm-border"
            />
            <span class="truncate italic text-crm-muted">Unassigned (No Brand)</span>
          </label>

          <!-- Master Brands List -->
          <label
            v-for="brand in filteredBrands"
            :key="brand.id"
            class="flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer hover:bg-crm-raised transition-colors"
            :class="{ 'bg-indigo-50/60 text-crm-accent font-semibold': isSelected(brand.id) }"
          >
            <div class="flex items-center gap-2 truncate">
              <input
                type="checkbox"
                :checked="isSelected(brand.id)"
                @change="toggleSelect(brand.id)"
                class="w-3.5 h-3.5 rounded text-crm-accent focus:ring-crm-accent border-crm-border"
              />
              <span class="truncate text-crm-text">{{ brand.name }}</span>
            </div>
            <Check v-if="isSelected(brand.id)" class="w-3.5 h-3.5 text-crm-accent flex-shrink-0" />
          </label>

          <div
            v-if="filteredBrands.length === 0"
            class="px-3 py-3 text-center text-crm-muted italic text-[11px]"
          >
            No brands found
          </div>
        </div>

        <!-- Summary Footer -->
        <div class="mt-1.5 pt-1.5 px-3 border-t border-crm-border text-[10px] text-crm-muted flex justify-between items-center">
          <span>{{ selectedIds.length }} selected</span>
          <button
            type="button"
            @click="isOpen = false"
            class="text-crm-accent font-semibold hover:underline"
          >
            Done
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useProductBrandsStore } from '~/stores/product-brands.store';
import { Tag, ChevronDown, X, Search, Check } from 'lucide-vue-next';

const props = defineProps({
  modelValue: {
    type: [Array, String],
    default: () => []
  }
});

const emit = defineEmits(['update:modelValue']);

const brandsStore = useProductBrandsStore();
const isOpen = ref(false);
const searchQuery = ref('');
const containerRef = ref(null);

onMounted(async () => {
  if (!brandsStore.brands.length) {
    await brandsStore.fetchBrands();
  }
});

// Normalized array of selected brand IDs
const selectedIds = computed(() => {
  if (Array.isArray(props.modelValue)) {
    return props.modelValue;
  }
  if (typeof props.modelValue === 'string' && props.modelValue.trim()) {
    return props.modelValue.split(',').map(s => s.trim()).filter(Boolean);
  }
  return [];
});

const filteredBrands = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return brandsStore.brands;
  return brandsStore.brands.filter(b => b.name.toLowerCase().includes(q));
});

const labelText = computed(() => {
  if (selectedIds.value.length === 0) {
    return 'All Brands';
  }
  if (selectedIds.value.length === 1) {
    const id = selectedIds.value[0];
    if (id === 'unassigned') return 'Unassigned';
    const found = brandsStore.brands.find(b => b.id === id);
    return found ? found.name : '1 Brand Selected';
  }
  return `${selectedIds.value.length} Brands Selected`;
});

const isSelected = (id) => {
  return selectedIds.value.includes(id);
};

const toggleSelect = (id) => {
  let updated = [...selectedIds.value];
  if (updated.includes(id)) {
    updated = updated.filter(item => item !== id);
  } else {
    updated.push(id);
  }
  emit('update:modelValue', updated);
};

const selectAll = () => {
  const allIds = brandsStore.brands.map(b => b.id);
  allIds.push('unassigned');
  emit('update:modelValue', allIds);
};

const clearAll = () => {
  emit('update:modelValue', []);
};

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

<style scoped>
.scrollbar-thin::-webkit-scrollbar { width: 5px; height: 5px; }
.scrollbar-thin::-webkit-scrollbar-thumb { background: #CBD5E1; border-radius: 10px; }
</style>
