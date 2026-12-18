<template>
  <div class="relative w-full py-2 select-none">
    <!-- Progress Line Background Track (starts at Node 0 center, ends at Node N-1 center) -->
    <div 
      class="absolute top-[18px] sm:top-[20px] h-1 bg-slate-200/80 rounded-full z-0 transition-all"
      :style="{
        left: lineOffsetPercent + '%',
        width: lineWidthPercent + '%'
      }"
    />
    
    <!-- Active Progress Line -->
    <div 
      class="absolute top-[18px] sm:top-[20px] h-1 bg-gradient-to-r from-indigo-500 via-indigo-600 to-indigo-500 rounded-full z-0 transition-all duration-500 ease-out shadow-sm"
      :style="{
        left: lineOffsetPercent + '%',
        width: activeLineWidthPercent + '%'
      }"
    />

    <!-- Steps Row -->
    <div class="relative z-10 flex justify-between items-start">
      <div 
        v-for="(stage, index) in stages" 
        :key="stage.id || index"
        class="flex flex-col items-center group cursor-pointer"
        :style="{ width: (100 / (stages.length || 1)) + '%' }"
        @click="$emit('select-stage', stage)"
      >
        <!-- Node Circle -->
        <div 
          class="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all duration-300 relative"
          :class="[
            isCompleted(stage) ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25 ring-2 ring-indigo-600' : 
            isCurrent(stage) ? 'bg-white text-indigo-600 border-2 border-indigo-600 ring-4 ring-indigo-100 shadow-lg scale-110 font-bold' : 
            'bg-white border-2 border-slate-200 text-slate-400 group-hover:border-slate-300 group-hover:text-slate-500'
          ]"
        >
          <Check v-if="isCompleted(stage)" class="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
          <component v-else :is="getStageIcon(index)" class="w-4 h-4 stroke-[2]" />

          <!-- Current Stage Pulse Dot indicator -->
          <span 
            v-if="isCurrent(stage)" 
            class="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white animate-pulse"
          />
        </div>

        <!-- Label -->
        <span 
          class="mt-3 text-[11px] font-bold uppercase tracking-wider text-center px-1 transition-colors leading-snug"
          :class="[
            isCurrent(stage) ? 'text-indigo-600 font-extrabold' : 
            isCompleted(stage) ? 'text-crm-text font-bold' : 
            'text-crm-muted group-hover:text-crm-text-secondary'
          ]"
        >
          {{ stage.name }}
        </span>

        <!-- Probability Pill / Sub-label -->
        <span 
          v-if="stage.probability !== undefined"
          class="mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full transition-all"
          :class="[
            isCurrent(stage) ? 'bg-indigo-50 text-indigo-600 border border-indigo-100' :
            isCompleted(stage) ? 'bg-slate-100 text-slate-500' :
            'text-crm-muted opacity-60 group-hover:opacity-100'
          ]"
        >
          {{ stage.probability }}%
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { Check, Compass, FileText, MessagesSquare, Flag, Star } from 'lucide-vue-next';

const props = defineProps({
  stages: {
    type: Array,
    required: true,
    default: () => []
  },
  currentStageId: {
    type: String,
    required: true
  }
});

defineEmits(['select-stage']);

const currentStageIndex = computed(() => {
  if (!props.stages || props.stages.length === 0) return 0;
  const idx = props.stages.findIndex(s => s.id === props.currentStageId);
  return idx !== -1 ? idx : 0;
});

// Offset from left to center of first node: 50 / N %
const lineOffsetPercent = computed(() => {
  const count = props.stages?.length || 1;
  return 50 / count;
});

// Total width of line between first and last node centers: 100 - (100 / N) %
const lineWidthPercent = computed(() => {
  const count = props.stages?.length || 1;
  if (count <= 1) return 0;
  return 100 - (100 / count);
});

// Active filled width from first node center:
const activeLineWidthPercent = computed(() => {
  const count = props.stages?.length || 1;
  if (count <= 1) return 0;
  const ratio = currentStageIndex.value / (count - 1);
  return ratio * lineWidthPercent.value;
});

const isCompleted = (stage) => {
  if (!props.stages) return false;
  const index = props.stages.findIndex(s => s.id === stage.id);
  return index < currentStageIndex.value;
};

const isCurrent = (stage) => {
  return stage.id === props.currentStageId;
};

const getStageIcon = (index) => {
  const icons = [Compass, FileText, MessagesSquare, Flag, Star];
  return icons[index % icons.length];
};
</script>
