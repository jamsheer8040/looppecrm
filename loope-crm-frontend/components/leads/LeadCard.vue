<template>
  <div 
    class="bg-white border border-crm-border rounded-xl p-3 shadow-sm hover:border-crm-accent/50 transition-all cursor-grab active:cursor-grabbing select-none"
    :data-lead-card="preview ? undefined : lead.id"
    @pointerdown="$emit('pointerdown', $event)"
    @dragstart.prevent
    @click="$emit('click')"
  >
    <div class="flex items-start justify-between mb-2">
      <div class="flex items-center gap-1.5 min-w-0">
        <div v-if="lead.source === 'WHATSAPP'" class="w-2 h-2 rounded-full bg-green-500" title="WhatsApp Lead" />
        <h4 class="text-xs font-bold text-crm-text truncate">{{ lead.company || `${lead.firstName || ''} ${lead.lastName || ''}`.trim() || 'Unnamed Lead' }}</h4>
      </div>
      <div class="flex items-center gap-1">
        <LeadScoreBadge :score="lead.score" />
        <button v-if="auth.hasPermission('leads', 'edit')" type="button" :data-lead-drag-handle="preview ? undefined : ''" :disabled="preview" :tabindex="preview ? -1 : 0"
          class="touch-none cursor-grab active:cursor-grabbing text-crm-muted hover:text-crm-accent p-1 rounded focus-visible:ring-2 focus-visible:ring-crm-accent"
          :aria-label="`Move ${lead.company || 'lead'}`" title="Drag to another stage, or click to choose a stage"
          @pointerdown.stop="$emit('pointerdown', $event)" @click.stop="$emit('move', lead)">
          <GripVertical class="w-4 h-4" />
        </button>
      </div>
    </div>

    <p v-if="lead.subject" class="text-[11px] font-semibold text-crm-accent truncate mb-1">
      {{ lead.subject }}
    </p>
    <p v-if="lead.firstName || lead.lastName" class="text-[10px] text-crm-text-secondary truncate mb-2">
      {{ lead.firstName }} {{ lead.lastName }}
    </p>

    <div v-if="lead.brand?.name || ['URGENT', 'HIGH'].includes(lead.urgency) || lead.linkedCustomer || lead.parentLead" class="flex flex-wrap items-center gap-1 mb-2.5">
      <span
        v-if="lead.urgency === 'URGENT'"
        class="inline-block bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
      >
        Urgent
      </span>
      <span
        v-else-if="lead.urgency === 'HIGH'"
        class="inline-block bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
      >
        High
      </span>
      <span
        v-if="lead.linkedCustomer"
        class="inline-block bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-semibold px-1.5 py-0.5 rounded"
      >
        Customer
      </span>
      <span
        v-else-if="lead.parentLead"
        class="inline-block bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-semibold px-1.5 py-0.5 rounded"
      >
        Repeat
      </span>
      <span v-if="lead.brand?.name" class="inline-block bg-purple-50 text-purple-700 border border-purple-100 text-[9px] font-semibold px-1.5 py-0.5 rounded" :title="'Brand: ' + lead.brand.name">
        🏷️ {{ lead.brand.name }}
      </span>
    </div>



    <p v-if="lead.nextFollowUpDate" class="text-[10px] mb-3" :class="leadDate(lead.nextFollowUpDate) < dubaiToday() ? 'text-crm-danger' : 'text-crm-muted'">{{ dueLabel(lead.nextFollowUpDate) }}</p>
    <div class="flex items-center justify-between mt-auto pt-2 border-t border-crm-border/50">
      <div class="flex items-center gap-2">
        <UiAvatar :name="lead.assignedTo?.name || 'Unassigned'" size="sm" />
        <div class="text-[10px] font-semibold text-crm-muted truncate max-w-[110px]" :title="lead.assignedTo?.name || 'Unassigned'">
          {{ lead.assignedTo?.name || 'Unassigned' }}
        </div>
      </div>
      
      <div class="flex items-center gap-1.5 min-w-0">
        <div v-if="lead.phone" class="p-1 rounded-md bg-crm-raised text-crm-muted" title="Has Phone">
          <Phone class="w-3 h-3" />
        </div>
        <button
          v-if="canConvert && !lead.deals?.length && !['LOST', 'ARCHIVED'].includes(lead.status)"
          type="button"
          @click.stop="$emit('convert', lead)"
          title="Convert Lead to Deal"
          class="p-1 rounded-md bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white transition-all flex items-center gap-1 px-1.5"
        >
          <span class="text-[9px] font-bold">Deal</span>
          <ArrowRight class="w-3 h-3" />
        </button>
        <div
          v-else-if="lead.deals?.length"
          title="Converted to Deal"
          class="p-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/60 flex items-center gap-1 px-1.5 opacity-80 cursor-default"
        >
          <span class="text-[9px] font-bold">Deal</span>
          <Check class="w-3 h-3 text-emerald-600" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { leadDate, dubaiToday, dueLabel } from '~/utils/leadDates';
import { Phone, ArrowRight, Check, GripVertical } from 'lucide-vue-next';


const auth = useAuthStore();
const canConvert = computed(() => auth.hasPermission('leads', 'convert_deal') && auth.hasPermission('deals', 'create'));

defineProps({
  preview: Boolean,
  lead: {
    type: Object,
    required: true
  }
});

defineEmits(['pointerdown', 'click', 'convert', 'move']);
</script>

