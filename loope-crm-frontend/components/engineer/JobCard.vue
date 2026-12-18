<template>
  <NuxtLink :to="`/engineer/${visit.id}`" class="block bg-white border rounded-xl p-4 transition-colors" :class="active ? 'border-amber-300 bg-amber-50/40' : 'border-crm-border hover:border-crm-accent/50'" data-job-card>
    <div class="flex justify-between gap-2">
      <span class="text-sm font-bold text-crm-text">{{ time }}</span>
      <span class="text-xs font-semibold" :class="priorityMeta(visit.ticket.priority).cls">{{ priorityMeta(visit.ticket.priority).label }}</span>
    </div>
    <p class="text-sm font-semibold text-crm-text mt-1">{{ visit.ticket.title }}</p>
    <p class="text-xs text-crm-muted mt-0.5">{{ visit.ticket.ticketNumber }} · {{ typeLabel(visit.ticket.type) }}<span v-if="visit.ticket.contract"> · {{ visit.ticket.contract.contractNumber }}</span></p>
    <p class="text-xs text-crm-text-secondary mt-2">{{ visit.ticket.customer?.name }}<span v-if="visit.ticket.siteAddress"> · {{ visit.ticket.siteAddress }}</span></p>
    <p v-if="visit.status === 'COMPLETED'" class="text-xs mt-2" :class="visit.outcome === 'RESOLVED' ? 'text-emerald-700' : 'text-amber-700'">{{ visit.outcome === 'RESOLVED' ? 'Resolved' : 'Another visit needed' }}</p>
  </NuxtLink>
</template>
<script setup>
import { computed } from 'vue';
import { typeLabel, priorityMeta } from '~/utils/tickets';
const props = defineProps({ visit: { type: Object, required: true }, active: Boolean });
const fmt = (d, o) => new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', ...o });
const time = computed(() => props.visit.status === 'CHECKED_IN' ? `Checked in ${fmt(props.visit.checkInAt, { hour: '2-digit', minute: '2-digit' })}`
  : props.visit.status === 'COMPLETED' ? `Done ${fmt(props.visit.checkOutAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`
  : fmt(props.visit.scheduledAt, { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }));
</script>
