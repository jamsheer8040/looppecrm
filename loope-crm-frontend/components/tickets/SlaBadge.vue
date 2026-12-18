<template>
  <span v-if="meta" class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" :class="meta.cls" :title="title" data-sla>
    {{ meta.label }}<span v-if="showTime && remaining" class="font-normal">· {{ remaining }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { SLA_META, dueText, dateTime } from '~/utils/tickets';
const props = defineProps({ ticket: { type: Object, required: true }, showTime: { type: Boolean, default: true } });
const meta = computed(() => SLA_META[props.ticket.sla]);
const remaining = computed(() => ['ON_TRACK', 'AT_RISK', 'BREACHED'].includes(props.ticket.sla) && !['RESOLVED', 'CLOSED'].includes(props.ticket.status) ? dueText(props.ticket.resolutionDueAt) : '');
const title = computed(() => `Response due ${dateTime(props.ticket.responseDueAt)} · Resolution due ${dateTime(props.ticket.resolutionDueAt)}`);
</script>
