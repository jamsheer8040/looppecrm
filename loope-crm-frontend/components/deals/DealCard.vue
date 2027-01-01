<template>
  <div 
    class="bg-white border border-crm-border rounded-xl p-4 shadow-sm hover:shadow-md hover:border-crm-accent/30 transition-all cursor-grab active:cursor-grabbing group relative"
    draggable="true"
    @dragstart="$emit('dragstart', $event)"
  >
    <!-- Card Header -->
    <div class="flex items-start justify-between mb-2">
      <div class="space-y-1 max-w-[75%]">
        <h4 class="text-sm font-bold text-crm-text group-hover:text-crm-accent transition-colors truncate">
          {{ deal.title }}
        </h4>
        <p class="text-[10px] text-crm-muted font-bold uppercase tracking-wider flex items-center gap-1.5">
          <User class="w-2.5 h-2.5" />
          {{ deal.lead?.firstName }} {{ deal.lead?.lastName }}
        </p>
      </div>

      <div class="flex items-center gap-1.5" @click.stop>
        <UiAvatar :name="deal.user?.name" size="sm" />
        
        <!-- 3-Dot Action Button -->
        <div class="relative">
          <button 
            type="button" 
            @click.stop="showMenu = !showMenu"
            class="p-1 rounded-lg hover:bg-crm-raised text-crm-muted hover:text-crm-text transition-colors cursor-pointer"
          >
            <MoreVertical class="w-4 h-4" />
          </button>

          <!-- Dropdown Menu Popover -->
          <div 
            v-if="showMenu" 
            @click.stop
            class="absolute right-0 mt-1 w-44 bg-white border border-crm-border rounded-xl shadow-xl z-30 py-1.5 text-left animate-in fade-in zoom-in-95 duration-100"
          >
            <!-- 1. Create Quote -->
            <button
              type="button"
              @click.stop="$emit('create-quote', deal); showMenu = false"
              class="w-full px-3 py-2 text-xs font-semibold text-crm-accent hover:bg-indigo-50 flex items-center gap-2 transition-colors"
            >
              <FileText class="w-3.5 h-3.5 text-crm-accent" />
              <span>+ Create Quote</span>
            </button>

            <!-- 2. Mark Lost -->
            <button
              v-if="deal.status === 'OPEN'"
              type="button"
              @click.stop="$emit('mark-lost', deal); showMenu = false"
              class="w-full px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors"
            >
              <Frown class="w-3.5 h-3.5 text-rose-500" />
              <span>Mark Lost</span>
            </button>

            <div class="my-1 border-t border-crm-border/60"></div>

            <!-- 3. View Deal Details -->
            <button
              type="button"
              @click.stop="$emit('view-deal', deal); showMenu = false"
              class="w-full px-3 py-2 text-xs font-medium text-crm-text hover:bg-crm-raised flex items-center gap-2 transition-colors"
            >
              <Eye class="w-3.5 h-3.5 text-crm-muted" />
              <span>View Details</span>
            </button>

            <!-- 4. Edit Deal -->
            <button
              type="button"
              @click.stop="$emit('edit-deal', deal); showMenu = false"
              class="w-full px-3 py-2 text-xs font-medium text-crm-text hover:bg-crm-raised flex items-center gap-2 transition-colors"
            >
              <Edit3 class="w-3.5 h-3.5 text-crm-muted" />
              <span>Edit Deal</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Deal Value & Status Badge -->
    <div class="mb-3 flex items-center justify-between">
      <div class="text-lg font-bold text-crm-text">
        {{ formatCurrency(deal.value) }}
      </div>
      <span 
        class="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shadow-2xs"
        :class="{
          'bg-emerald-100 text-emerald-800 border border-emerald-300/80': deal.status === 'WON',
          'bg-rose-100 text-rose-800 border border-rose-300/80': deal.status === 'LOST',
          'bg-blue-50 text-blue-700 border border-blue-200/80': deal.status === 'OPEN'
        }"
      >
        {{ deal.status }}
      </span>
    </div>

    <!-- Footer Stats -->
    <div class="flex items-center justify-between pt-3 border-t border-crm-border/50">
      <div class="flex items-center gap-2">
        <div 
          class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase"
          :class="probabilityColor"
        >
          {{ deal.probability }}%
        </div>
      </div>
      
      <div class="flex items-center gap-1.5 text-crm-muted">
        <Calendar class="w-3 h-3" />
        <span class="text-[10px] font-medium">{{ formatDate(deal.expectedCloseDate) }}</span>
      </div>
    </div>

    <!-- Action Bar -->
    <div class="mt-3 pt-2.5 border-t border-crm-border/40 flex items-center justify-between">
      <button 
        type="button"
        @click.stop="$emit('create-quote', deal)"
        class="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-crm-accent text-[10px] font-bold flex items-center gap-1 transition-all border border-indigo-100/80 shadow-2xs cursor-pointer"
      >
        <Plus class="w-3 h-3 text-crm-accent" />
        + Quote
      </button>
      <span v-if="deal.quote?.length > 0" class="text-[9px] font-bold text-crm-muted bg-crm-raised px-1.5 py-0.5 rounded border border-crm-border/60">
        {{ deal.quote.length }} Quote{{ deal.quote.length > 1 ? 's' : '' }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { User, Calendar, FileText, CheckSquare, Plus, MoreVertical, Frown, Eye, Edit3 } from 'lucide-vue-next';

const currencyStore = useCurrencyStore();
const auth = useAuthStore();

const showMenu = ref(false);

const props = defineProps({
  deal: {
    type: Object,
    required: true
  }
});

defineEmits(['dragstart', 'create-quote', 'mark-lost', 'view-deal', 'edit-deal']);

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value, currencyStore.codeFor(props.deal.branchId));
};

const formatDate = (date) => {
  if (!date) return 'No date';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
};

const probabilityColor = computed(() => {
  const p = props.deal.probability;
  if (p >= 75) return 'bg-green-50 text-green-700';
  if (p >= 50) return 'bg-indigo-50 text-indigo-700';
  if (p >= 25) return 'bg-amber-50 text-amber-700';
  return 'bg-slate-50 text-slate-700';
});
</script>
