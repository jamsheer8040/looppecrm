<template>
  <span v-if="lead.convertedAt" class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200/80"
    title="Converted to a sales order. Stage and follow-ups are closed." data-lead-converted @click.stop>
    <Check class="w-3 h-3" aria-hidden="true" />Converted
  </span>
  <span v-else class="relative inline-flex rounded-md focus-within:ring-2 focus-within:ring-crm-accent/30" @click.stop @keydown.stop>
    <UiSelect v-if="canEdit" :model-value="lead.status" class="!w-auto flex" :disabled="busy" :options="leadStages"
      :aria-label="`Change status for ${lead.company || 'lead'}`" @update:model-value="choose">
      <template #trigger>
        <UiBadge :status="lead.status"><span class="inline-flex items-center gap-1">{{ label }}<ChevronDown class="w-3 h-3" aria-hidden="true" /></span></UiBadge>
      </template>
    </UiSelect>
    <UiBadge v-else :status="lead.status">{{ label }}</UiBadge>
  </span>
</template>
<script setup>
import { ChevronDown, Check } from 'lucide-vue-next';
import { leadStages } from '~/utils/leadDates';
const props = defineProps({ lead: { type: Object, required: true }, busy: Boolean });
const emit = defineEmits(['change']);
const auth = useAuthStore();
const canEdit = computed(() => auth.hasPermission('leads', 'edit'));
const label = computed(() => props.busy ? 'Saving…' : (leadStages.find(stage => stage.value === props.lead.status)?.label || props.lead.status));
// The displayed stage changes only after the server action succeeds.
function choose(status) {
  if (status !== props.lead.status && !props.busy) emit('change', status);
}
</script>
