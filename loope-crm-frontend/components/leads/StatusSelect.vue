<template>
  <span v-if="lead.convertedAt" class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200/80"
    title="Converted to a sales order. Stage and follow-ups are closed." data-lead-converted @click.stop>
    <Check class="w-3 h-3" aria-hidden="true" />Converted
  </span>
  <span v-else class="relative inline-flex rounded-md focus-within:ring-2 focus-within:ring-crm-accent/30" @click.stop @keydown.stop>
    <UiBadge :status="lead.status">
      <span class="inline-flex items-center gap-1">
        {{ busy ? 'Saving…' : (leadStages.find(stage => stage.value === lead.status)?.label || lead.status) }}
        <ChevronDown v-if="canEdit" class="w-3 h-3" />
      </span>
    </UiBadge>
    <select v-if="canEdit" :value="lead.status" :disabled="busy"
      :aria-label="`Change status for ${lead.company || 'lead'}`"
      class="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-wait"
      @click.stop @change="choose">
      <option v-for="stage in leadStages" :key="stage.value" :value="stage.value">{{ stage.label }}</option>
    </select>
  </span>
</template>
<script setup>
import { ChevronDown, Check } from 'lucide-vue-next';
import { leadStages } from '~/utils/leadDates';
const props = defineProps({ lead: { type: Object, required: true }, busy: Boolean });
const emit = defineEmits(['change']);
const auth = useAuthStore();
const canEdit = computed(() => auth.hasPermission('leads', 'edit'));
function choose(event) {
  const status = event.target.value;
  // Keep the displayed stage unchanged until its server action succeeds.
  event.target.value = props.lead.status;
  if (status !== props.lead.status && !props.busy) emit('change', status);
}
</script>
