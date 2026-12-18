<template>
  <!-- Expanded Column -->
  <div 
    v-if="!isCollapsed" 
    :data-lead-drop-status="dropKey || undefined"
    :class="[dropKey ? 'min-h-[calc(100vh-280px)]' : '', dropActive ? 'ring-2 ring-crm-accent bg-indigo-50/60' : '']"
    @dragover.prevent
    @drop.stop.prevent="$emit('drop', $event)"
    class="flex flex-col flex-1 min-w-[180px] sm:min-w-[195px] md:min-w-[205px] lg:min-w-[215px] xl:min-w-[230px] max-w-full bg-crm-raised/30 rounded-xl border border-crm-border h-fit overflow-hidden transition-all duration-300"
  >
    <!-- Header -->
    <div class="px-2.5 sm:px-3 py-2.5 border-b border-crm-border flex items-center justify-between bg-white z-20 shadow-sm relative flex-shrink-0">
      <div class="flex items-center gap-1.5 min-w-0">
        <h3 class="text-xs sm:text-sm font-semibold text-crm-text truncate max-w-[100px] sm:max-w-[140px] md:max-w-[170px]" :title="title">
          {{ title }}
        </h3>
        <span class="bg-indigo-50 text-crm-accent text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-indigo-100 flex-shrink-0">
          {{ count }}
        </span>
      </div>
      <div class="flex items-center gap-1 flex-shrink-0">
        <div v-if="value" class="text-xs font-medium text-crm-text-secondary hidden md:block">
          {{ formattedValue }}
        </div>
        <button 
          type="button"
          @click.stop="isCollapsed = true"
          title="Collapse Column"
          class="p-1 rounded-md text-crm-muted hover:bg-crm-raised hover:text-crm-text transition-colors"
        >
          <ChevronRight class="w-4 h-4" />
        </button>
      </div>
    </div>


    <!-- Body -->
    <div 
      class="p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 flex-1 overflow-y-auto max-h-[calc(100vh-260px)] min-h-[140px] scrollbar-thin"
    >
      <slot />
      
      <!-- Placeholder when empty -->
      <div v-if="count === 0 && !suppressEmpty" class="border-2 border-dashed border-crm-border rounded-xl py-8 flex items-center justify-center text-crm-muted italic text-xs">
        No items in this stage
      </div>
    </div>
  </div>

  <!-- Collapsed Slim Vertical Column -->
  <div 
    v-else 
    :data-lead-drop-status="dropKey || undefined"
    :class="dropActive ? 'ring-2 ring-crm-accent bg-indigo-50/60' : ''"
    @dragover.prevent
    @drop.stop.prevent="$emit('drop', $event)"
    @click="isCollapsed = false"
    title="Click to Expand Column"
    class="flex flex-col items-center py-3 min-w-[36px] sm:min-w-[40px] max-w-[36px] sm:max-w-[40px] w-[36px] sm:w-[40px] bg-white rounded-xl border border-crm-border h-[calc(100vh-260px)] min-h-[280px] overflow-hidden transition-all duration-300 cursor-pointer hover:bg-indigo-50/60 hover:border-crm-accent/40 shadow-sm flex-none group"
  >
    <button 
      type="button"
      @click.stop="isCollapsed = false"
      title="Expand Column"
      class="p-1 rounded-lg text-crm-muted group-hover:text-crm-accent transition-colors mb-3 hover:bg-indigo-100/50"
    >
      <ChevronLeft class="w-4 h-4" />
    </button>

    <div class="flex flex-col items-center gap-3 flex-1 select-none py-1">
      <span class="bg-indigo-50 text-crm-accent text-[10px] font-bold px-1 py-0.5 rounded-full border border-indigo-100">
        {{ count }}
      </span>
      <h3 class="text-[11px] font-bold text-crm-text tracking-wider [writing-mode:vertical-rl] rotate-180 truncate max-h-[180px] group-hover:text-crm-accent transition-colors">
        {{ title }}
      </h3>
    </div>
  </div>
</template>



<script setup>
import { ref, computed, watch } from 'vue';
import { ChevronRight, ChevronLeft } from 'lucide-vue-next';

const props = defineProps({
  dropKey: String,
  dropActive: Boolean,
  suppressEmpty: Boolean,
  title: String,
  count: {
    type: Number,
    default: 0
  },
  value: [Number, String],
  defaultCollapsed: {
    type: Boolean,
    default: false
  }
});

defineEmits(['drop']);

const isCollapsed = ref(props.defaultCollapsed);
watch(() => props.dropActive, active => { if (active && props.dropKey) isCollapsed.value = false; });

const currencyStore = useCurrencyStore();
const formattedValue = computed(() => {
  if (!props.value) return '';
  return currencyStore.formatCompact(props.value);
});
</script>

