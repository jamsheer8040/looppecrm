<template>
  <div class="bg-slate-900 text-white rounded-2xl shadow-xl overflow-hidden transition-all duration-300" :class="expanded ? 'max-h-[600px]' : 'max-h-20'">
    
    <!-- HEADER / COLLAPSED VIEW -->
    <div @click="expanded = !expanded" class="p-5 flex items-center justify-between cursor-pointer hover:bg-slate-800/50 transition-colors select-none">
      <div class="flex items-center gap-4">
        <div class="p-2 bg-slate-800 rounded-lg">
          <ChevronUp v-if="expanded" class="w-5 h-5 text-slate-400" />
          <ChevronDown v-else class="w-5 h-5 text-slate-400" />
        </div>
        <div>
          <p class="text-[10px] font-black uppercase tracking-widest text-slate-500">Grand Total Preview</p>
          <p class="text-xs text-slate-400 mt-0.5">
            <span v-if="mode === 'SIMPLE'">{{ simpleItems.length }} Line items</span>
            <span v-else>{{ sections.length }} Sections</span>
            <span v-if="discount > 0"> • {{ discount }}% Global Discount applied</span>
          </p>
        </div>
      </div>

      <div class="text-right">
        <span class="text-2xl font-black">{{ currency }} {{ formatNumber(grandTotal) }}</span>
      </div>
    </div>

    <!-- EXPANDED BREAKDOWN -->
    <div v-if="expanded" class="px-6 pb-6 pt-2 border-t border-slate-800 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
      
      <!-- SIMPLE MODE BREAKDOWN -->
      <div v-if="mode === 'SIMPLE'" class="space-y-2">
        <div class="flex justify-between text-sm">
          <span class="text-slate-400 font-medium">Subtotal (Net)</span>
          <span class="text-slate-200 font-bold">{{ currency }} {{ formatNumber(subtotal) }}</span>
        </div>
      </div>

      <!-- SECTIONED MODE BREAKDOWN -->
      <div v-else class="space-y-2">
         <div v-for="(s, i) in sectionTotals" :key="i" class="flex justify-between items-center text-sm py-1">
            <div class="flex items-center gap-2">
              <span class="text-[10px] w-4 text-slate-600 font-black tracking-tighter">{{ i + 1 }}</span>
              <span class="text-slate-300">{{ s.title || 'Untitled Section' }}</span>
              <span v-if="s.pricingMode === 'GROUP_PRICE'" class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 font-black border border-amber-500/30 uppercase tracking-tighter">Group</span>
            </div>
            <span class="text-slate-200 font-bold ml-4">{{ currency }} {{ formatNumber(s.total) }}</span>
         </div>
         <div class="pt-2 border-t border-slate-800 flex justify-between text-sm">
           <span class="text-slate-400 font-medium">Sum of Sections</span>
           <span class="text-slate-200 font-bold">{{ currency }} {{ formatNumber(subtotal) }}</span>
         </div>
      </div>

      <!-- DISCOUNT ROW -->
      <div v-if="discount > 0" class="flex justify-between text-sm">
        <div class="flex items-center gap-2">
          <span class="text-rose-400 font-medium">Global Discount</span>
          <span class="text-[10px] px-1.5 p-0.5 rounded bg-rose-500/20 text-rose-400 font-black border border-rose-500/30">{{ discount }}%</span>
        </div>
        <span class="text-rose-400 font-bold">-{{ currency }} {{ formatNumber(discountAmount) }}</span>
      </div>

      <!-- FINAL TOTAL -->
      <div class="pt-4 border-t-2 border-slate-700 flex justify-between items-end">
        <div>
          <p class="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">Final Payable Amount</p>
          <div class="flex items-center gap-2">
            <UiBadge v-if="discount > 20" status="rejected" class="bg-rose-500/20 text-rose-500 border-rose-500/30">Needs Approval</UiBadge>
            <UiBadge v-else status="accepted" class="bg-green-500/20 text-green-500 border-green-500/30">Auto-Approved</UiBadge>
          </div>
        </div>
        <div class="text-3xl font-black text-white tracking-tighter">
          <span class="text-xs text-slate-500 mr-1 font-bold">{{ currency }}</span>
          {{ formatNumber(grandTotal) }}
        </div>
      </div>

    </div>

  </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { ChevronUp, ChevronDown } from 'lucide-vue-next';

const props = defineProps({
  mode: { type: String, required: true },
  simpleItems: { type: Array, default: () => [] },
  sections: { type: Array, default: () => [] },
  discount: { type: Number, default: 0 },
  currency: { type: String, default: 'AED' }
});

const expanded = ref(false);

const sectionTotals = computed(() => {
  return props.sections.map(s => ({
    title: s.title,
    pricingMode: s.pricingMode,
    total: s.pricingMode === 'GROUP_PRICE'
      ? Number(s.groupPrice || 0)
      : s.items.reduce((sum, it) => {
          return sum + (Number(it.qty) || 1) * (Number(it.price) || 0) * (1 - (Number(it.disc) || 0) / 100);
        }, 0)
  }));
});

const subtotal = computed(() => {
  if (props.mode === 'SIMPLE') {
    return props.simpleItems.reduce((sum, it) => {
      return sum + (Number(it.qty) || 1) * (Number(it.price) || 0) * (1 - (Number(it.disc) || 0) / 100);
    }, 0);
  }
  return sectionTotals.value.reduce((sum, s) => sum + s.total, 0);
});

const discountAmount = computed(() => {
  return subtotal.value * (Number(props.discount) / 100);
});

const grandTotal = computed(() => {
  return subtotal.value - discountAmount.value;
});

const formatNumber = (num) => {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
};
</script>
