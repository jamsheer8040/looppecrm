<template>
  <NuxtLink :to="`/portal/tickets/${ticket.id}`" class="block bg-white border border-crm-border rounded-xl p-4 hover:border-crm-accent/50" data-portal-ticket>
    <div class="flex flex-wrap justify-between gap-2">
      <span class="text-xs font-semibold text-crm-muted">{{ ticket.ticketNumber }} · {{ TYPE[ticket.type] }}<span v-if="ticket.contract"> · {{ ticket.contract.contractNumber }}</span></span>
      <span class="text-xs font-semibold px-2 py-0.5 rounded-full" :class="tone">{{ ticket.statusLabel }}</span>
    </div>
    <p class="font-semibold mt-1">{{ ticket.title }}</p>
    <p class="text-xs text-crm-muted mt-1">Raised {{ when(ticket.createdAt) }}<span v-if="ticket.nextVisit"> · visit {{ when(ticket.nextVisit.scheduledAt, true) }}</span></p>
  </NuxtLink>
</template>
<script setup>
import { computed } from 'vue';
const props = defineProps({ ticket: { type: Object, required: true } });
const TYPE = { INSTALLATION: 'Installation', SUPPORT: 'Support', AMC_CALL: 'AMC call', PPM: 'Preventive visit' };
const when = (d, time = false) => new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', ...(time ? { hour: '2-digit', minute: '2-digit' } : { year: 'numeric' }) });
const tone = computed(() => ({ RESOLVED: 'bg-emerald-50 text-emerald-700', CLOSED: 'bg-slate-100 text-slate-600', CANCELLED: 'bg-slate-100 text-slate-400', ON_HOLD: 'bg-orange-50 text-orange-700',
  SCHEDULED: 'bg-sky-50 text-sky-700', IN_PROGRESS: 'bg-amber-50 text-amber-700' }[props.ticket.status] || 'bg-indigo-50 text-indigo-700'));
</script>
