<template>
  <div 
    class="flex-shrink-0 w-[143px] bg-white border rounded-lg transition-all duration-200"
    :class="[
      isActive ? 'border-crm-accent shadow-md ring-1 ring-crm-accent/20' : 'border-crm-border shadow-sm',
      isCompleted ? 'bg-slate-50 border-emerald-100 opacity-85' : ''
    ]"
  >
    <!-- Card Header -->
    <div class="px-2 py-1 border-b border-crm-border space-y-0.5">
      <div class="flex items-center gap-1 min-w-0">
        <span class="text-[8px] font-black w-3.5 h-3.5 shrink-0 flex items-center justify-center rounded-full bg-crm-raised text-crm-muted border border-crm-border">
          {{ stage.order }}
        </span>
        <h4 class="text-[10px] leading-tight font-bold text-crm-text truncate" :title="stage.name">
          {{ stage.name }}
        </h4>
      </div>
      <div class="pl-4 leading-none">
        <span
          class="inline-block text-[5px] leading-none font-bold uppercase px-1 py-px rounded"
          :class="stage.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700' : stage.status === 'IN_PROGRESS' ? 'bg-indigo-50 text-indigo-700' : stage.status === 'SKIPPED' ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-700'"
        >{{ stage.status === 'IN_PROGRESS' ? 'ACTIVE' : stage.status }}</span>
      </div>
    </div>

    <!-- Card Content -->
    <div class="p-1.5 space-y-1">
      <!-- Assignment Info -->
      <div class="flex items-center justify-between gap-1">
        <div class="flex items-center gap-1 min-w-0">
          <UiAvatar :name="stage.user?.name || stage.assignedToId || 'U'" size="sm" class="!w-5 !h-5 !text-[8px]" />
          <p class="text-[9px] font-semibold text-crm-text truncate" :title="stage.user?.name || 'Unassigned'">
            {{ stage.user?.name || 'Unassigned' }}
          </p>
        </div>
        <button v-if="canManage" type="button" class="p-0.5 rounded text-crm-muted hover:text-crm-text hover:bg-crm-raised shrink-0" title="Assign user" @click="$emit('assign', stage)">
          <UserPlus class="w-2.5 h-2.5" />
        </button>
      </div>

      <!-- Action Buttons -->
      <div class="flex items-center gap-1">
        <template v-if="!isCompleted">
          <button
            v-if="stage.status === 'PENDING'"
            type="button"
            class="flex-1 py-0.5 px-1.5 rounded-md text-[9px] font-bold bg-red-50 text-red-700 hover:bg-red-100 border border-red-100 transition-colors"
            @click="$emit('update-status', 'IN_PROGRESS')"
          >
            Start
          </button>
          <button
            v-if="stage.status === 'IN_PROGRESS'"
            type="button"
            class="flex-1 py-0.5 px-1.5 rounded-md text-[9px] font-bold bg-crm-success text-white hover:bg-emerald-600 inline-flex items-center justify-center gap-0.5 transition-colors"
            @click="$emit('update-status', 'COMPLETED')"
          >
            <Check class="w-2.5 h-2.5" />
            Complete
          </button>
          <button
            v-if="stage.status !== 'IN_PROGRESS'"
            type="button"
            class="px-1.5 py-0.5 rounded-md text-[9px] font-medium text-crm-muted hover:text-crm-danger hover:bg-rose-50 transition-colors"
            @click="$emit('update-status', 'SKIPPED')"
          >
            Skip
          </button>
        </template>
        <div v-else class="w-full py-0.5 flex items-center justify-center gap-1 bg-emerald-50 text-emerald-700 rounded-md text-[9px] font-bold border border-emerald-100">
          <CheckCircle2 class="w-2.5 h-2.5" />
          {{ stage.status === 'COMPLETED' ? 'Done' : 'Skipped' }}
        </div>
      </div>

      <!-- Notes Section -->
      <div class="pt-1 border-t border-crm-border/50">
        <div v-if="isEditingNotes" class="space-y-1">
          <textarea 
            v-model="localNotes"
            class="w-full text-[9px] p-1.5 bg-white border border-crm-border rounded-md focus:ring-1 focus:ring-crm-accent/50 outline-none h-10"
            placeholder="Stage notes..."
          ></textarea>
          <div class="flex justify-end gap-1">
            <button type="button" class="px-1.5 py-0.5 text-[9px] text-crm-muted hover:text-crm-text" @click="isEditingNotes = false">Cancel</button>
            <button type="button" class="px-1.5 py-0.5 text-[9px] font-bold bg-crm-accent text-white rounded" @click="saveNotes">Save</button>
          </div>
        </div>
        <div v-else class="flex items-center justify-between gap-1">
          <p class="text-[9px] text-crm-text-secondary truncate" :title="stage.notes || 'No notes'">
            {{ stage.notes || 'No notes' }}
          </p>
          <button type="button" class="p-0.5 rounded text-crm-muted hover:text-crm-text shrink-0" title="Edit notes" @click="isEditingNotes = true">
            <Edit3 class="w-2.5 h-2.5" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Check, CheckCircle2, UserPlus, Edit3 } from 'lucide-vue-next';

const props = defineProps({
  stage: {
    type: Object,
    required: true
  },
  canManage: Boolean,
  isActive: Boolean
});

const emit = defineEmits(['update-status', 'assign', 'update-notes']);

const isCompleted = computed(() => ['COMPLETED', 'SKIPPED'].includes(props.stage.status));
const isEditingNotes = ref(false);
const localNotes = ref(props.stage.notes || '');

const saveNotes = () => {
  emit('update-notes', localNotes.value);
  isEditingNotes.value = false;
};

watch(() => props.stage.notes, (val) => {
  localNotes.value = val || '';
});
</script>
