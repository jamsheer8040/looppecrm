<template>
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

    <!-- Stage Name -->
    <div class="flex-1 min-w-0">
      <span class="text-sm font-medium text-crm-text">{{ stage.name }}</span>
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

      <!-- Delete -->
      <button
        v-if="canDelete"
        :id="`delete-stage-${stage.id}`"
        @click.stop="$emit('delete')"
        :disabled="totalStages <= 1"
        :class="[
          'p-1.5 rounded-lg transition-colors',
          totalStages <= 1
            ? 'text-crm-muted/30 cursor-not-allowed'
            : 'hover:bg-rose-50 text-crm-muted hover:text-crm-danger'
        ]"
        :title="totalStages <= 1 ? 'Cannot delete the last stage' : 'Delete stage'"
      >
        <Trash2 class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { GripVertical, Pencil, Trash2 } from 'lucide-vue-next';

const props = defineProps({
  stage: Object,
  canDelete: { type: Boolean, default: true },
  totalStages: { type: Number, default: 2 },
});

defineEmits(['edit', 'delete', 'dragstart', 'dragend']);

const isDragging = ref(false);

const onDragStart = (e) => {
  isDragging.value = true;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('stageId', props.stage.id);
};

const onDragEnd = () => {
  isDragging.value = false;
};
</script>
