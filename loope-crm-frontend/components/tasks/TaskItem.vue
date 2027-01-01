<template>
  <div 
    class="group flex items-center justify-between p-4 rounded-xl border transition-all hover:shadow-sm"
    :class="[
      task.status === 'DONE' ? 'bg-slate-50 border-slate-100' : 'bg-white border-crm-border',
      isOverdue && task.status !== 'DONE' ? 'bg-amber-50/50 border-amber-200' : ''
    ]"
  >
    <div class="flex items-center gap-4 flex-1">
      <!-- Checkbox -->
      <button 
        @click.stop="handleToggle"
        class="w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0"
        :class="[
          task.status === 'DONE' 
            ? 'bg-crm-success border-crm-success text-white' 
            : 'border-crm-border text-transparent hover:border-crm-accent'
        ]"
      >
        <Check class="w-3.5 h-3.5" :class="task.status === 'DONE' ? 'scale-100' : 'scale-0'" />
      </button>

      <!-- Task Details -->
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 mb-0.5">
          <h5 
            class="text-sm font-bold text-crm-text truncate"
            :class="task.status === 'DONE' ? 'line-through text-crm-muted' : ''"
          >
            {{ task.title }}
          </h5>
          <UiBadge v-if="task.priority" :status="task.priority" size="xs">{{ task.priority }}</UiBadge>
        </div>

        
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
          <div v-if="task.dueDate" class="flex items-center gap-1.5" :class="isOverdue && task.status !== 'DONE' ? 'text-rose-500' : 'text-crm-muted'">
            <Calendar class="w-3 h-3" />
            <span class="text-[10px] font-bold uppercase tracking-tight">
              {{ isOverdue && task.status !== 'DONE' ? 'Overdue' : 'Due' }}: {{ formatDate(task.dueDate) }}
            </span>
          </div>
          
          <div v-if="task.deal || task.salesorder" class="flex items-center gap-1.5 text-crm-muted">
            <LinkIcon class="w-3 h-3" />
            <span class="text-[10px] font-bold uppercase tracking-tight">
              Linked: {{ task.deal?.title || task.salesorder?.orderNumber }}
            </span>
          </div>

          <div class="flex items-center gap-1.5 text-crm-muted">
             <UiAvatar :name="task.assignedTo?.name || 'Unassigned'" size="xs" />
             <span class="text-[10px] font-bold uppercase tracking-tight">{{ task.assignedTo?.name || 'Unassigned' }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-2 ml-4">
      <UiFlag v-if="task.status !== 'DONE'" type="task" icon :id="task.id" :label="task.title" />
      <UiButton v-if="editable" variant="ghost" size="xs" class="text-crm-muted" @click.stop="$emit('edit', task)">Edit</UiButton>
      <UiButton variant="ghost" size="xs" class="opacity-0 group-hover:opacity-100 text-crm-muted hover:text-crm-danger" @click.stop="$emit('delete', task.id)">
        <Trash2 class="w-4 h-4" />
      </UiButton>
    </div>
  </div>
</template>

<script setup>
import { Check, Calendar, Link as LinkIcon, Trash2 } from 'lucide-vue-next';

const auth = useAuthStore();

const props = defineProps({
  task: {
    type: Object,
    required: true
  },
  editable: Boolean
});

const emit = defineEmits(['complete', 'uncomplete', 'delete', 'edit']);

const handleToggle = () => {
  if (props.task.status === 'DONE') {
    emit('uncomplete', props.task.id);
  } else {
    emit('complete', props.task.id);
  }
};

const isOverdue = computed(() => {
  if (!props.task.dueDate) return false;
  return new Date(props.task.dueDate) < new Date() && props.task.status !== 'DONE';
});

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};
</script>
