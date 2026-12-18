<template>
  <!-- The outer div is the drag target; mark it with data-id for native dnd -->
  <div
    :data-id="stage.id"
    :class="[
      'group flex items-center gap-3 bg-white border rounded-xl p-4 transition-all duration-200 select-none',
      isDragging
        ? 'border-crm-accent shadow-lg scale-[1.01] opacity-90'
        : 'border-crm-border shadow-sm hover:border-crm-accent/50 hover:shadow-md'
    ]"
    draggable="true"
    @dragstart="onDragStart"
    @dragend="onDragEnd"
  >
    <!-- Drag Handle -->
    <div class="cursor-grab active:cursor-grabbing text-crm-muted/60 hover:text-crm-muted shrink-0 drag-handle">
      <GripVertical class="w-4 h-4" />
    </div>

    <!-- Order Badge -->
    <span class="text-[10px] font-bold text-crm-muted bg-crm-raised px-1.5 py-0.5 rounded-md shrink-0 min-w-[24px] text-center">
      #{{ stage.order }}
    </span>

    <!-- Color Swatch -->
    <span
      class="w-3 h-3 rounded-full shrink-0 shadow-sm"
      :style="{ backgroundColor: stage.color || '#6366F1' }"
    />

    <!-- Stage Name + Default Badge -->
    <div class="flex items-center gap-2 min-w-[120px]">
      <span class="text-sm font-medium text-crm-text">{{ stage.name }}</span>
      <span
        v-if="stage.isDefault"
        class="text-[10px] font-bold px-2 py-0.5 bg-indigo-50 text-crm-accent rounded-full"
      >
        Default
      </span>
    </div>

    <!-- Probability + Bar (center, flexible) -->
    <div class="flex-1 min-w-0 px-4">
      <div class="flex items-center justify-between mb-1.5">
        <span class="text-xs font-bold text-crm-text">{{ stage.probability }}%</span>
        <span class="text-[10px] text-crm-muted">
          {{ dealCount !== null ? `${dealCount} ${dealCount === 1 ? 'deal' : 'deals'}` : '—' }}
        </span>
      </div>
      <div class="h-1.5 bg-crm-raised rounded-full overflow-hidden border border-crm-border/50">
        <div
          class="h-full bg-crm-accent rounded-full transition-all duration-500"
          :style="{ width: `${stage.probability}%` }"
        />
      </div>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
      <!-- Edit -->
      <button
        :id="`edit-stage-${stage.id}`"
        @click.stop="$emit('edit')"
        class="p-1.5 rounded-lg hover:bg-crm-raised text-crm-muted hover:text-crm-text transition-colors"
        title="Edit Stage"
      >
        <Pencil class="w-3.5 h-3.5" />
      </button>

      <!-- Delete (Admin only or disabled w/ tooltip) -->
      <div class="relative" v-if="canDelete !== false">
        <button
          :id="`delete-stage-${stage.id}`"
          @click.stop="$emit('delete')"
          :disabled="isDeleteDisabled"
          :title="deleteTooltip"
          :class="[
            'p-1.5 rounded-lg transition-colors',
            isDeleteDisabled
              ? 'text-crm-muted/30 cursor-not-allowed'
              : 'hover:bg-rose-50 text-crm-muted hover:text-crm-danger'
          ]"
        >
          <Trash2 class="w-3.5 h-3.5" />
        </button>
      </div>
      <!-- Admin-only tooltip for Managers -->
      <div v-else class="relative group/tooltip">
        <button disabled class="p-1.5 rounded-lg text-crm-muted/30 cursor-not-allowed">
          <Trash2 class="w-3.5 h-3.5" />
        </button>
        <div class="absolute bottom-full right-0 mb-1 px-2 py-1 bg-slate-800 text-white text-[10px] rounded-lg whitespace-nowrap opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none z-10">
          Admin only
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { GripVertical, Pencil, Trash2 } from 'lucide-vue-next';

const props = defineProps({
  stage: Object,
  dealCount: { type: Number, default: null },
  canDelete: { type: Boolean, default: true }, // false = Manager (show disabled tooltip)
  totalStages: { type: Number, default: 2 },   // disable delete when only 1
});

defineEmits(['edit', 'delete', 'dragstart', 'dragend']);

const isDragging = ref(false);

const isDeleteDisabled = computed(() => 
  (props.dealCount !== null && props.dealCount > 0) || props.totalStages <= 1
);

const deleteTooltip = computed(() => {
  if (props.totalStages <= 1) return 'Cannot delete the only stage';
  if (props.dealCount > 0) return `${props.dealCount} deals in this stage`;
  return 'Delete stage';
});

const onDragStart = (e) => {
  isDragging.value = true;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('stageId', props.stage.id);
};

const onDragEnd = () => {
  isDragging.value = false;
};
</script>
