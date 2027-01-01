<template>
  <div class="space-y-4" data-portal-contract-detail>
    <NuxtLink to="/portal/contracts" class="text-xs text-crm-muted hover:underline">← Contracts</NuxtLink>
    <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
    <template v-if="c">
      <div class="bg-white border border-crm-border rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-xs font-semibold text-crm-muted">{{ c.contractNumber }} · {{ STATUS[c.status] || c.status }}</p>
          <h1 class="text-xl font-bold mt-1">{{ c.title }}</h1>
          <p class="text-sm text-crm-muted">{{ day(c.startDate) }} – {{ day(c.endDate) }} · {{ c.coverage === 'COMPREHENSIVE' ? 'Parts included' : 'Parts not included' }}</p>
          <p v-if="c.siteAddress" class="text-xs text-crm-muted mt-1">{{ c.siteAddress }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <UiButton v-if="['ACTIVE', 'EXPIRING'].includes(c.status)" size="sm" @click="navigateTo(`/portal/tickets/new?contract=${c.id}`)">Request a maintenance call</UiButton>
          <UiButton size="sm" variant="secondary" @click="portalDownload(`/contracts/${c.id}/pdf`, `AMC_Contract_${c.contractNumber}.pdf`)">Contract PDF</UiButton>
          <UiButton size="sm" variant="secondary" @click="portalDownload(`/contracts/${c.id}/statement.pdf`, `AMC_Statement_${c.contractNumber}.pdf`)">Usage statement</UiButton>
        </div>
      </div>

      <div class="grid grid-cols-2 md:grid-cols-4 gap-3" data-portal-tiles>
        <div v-for="tile in tiles" :key="tile.label" class="bg-white border border-crm-border rounded-xl p-4">
          <p class="text-[10px] font-bold uppercase tracking-wider text-crm-muted">{{ tile.label }}</p>
          <p class="text-2xl font-black mt-1">{{ tile.value }}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="bg-white border border-crm-border rounded-2xl p-5 space-y-2">
          <h2 class="text-sm font-bold">Attended calls and visits</h2>
          <p v-if="!c.calls.length" class="text-sm text-crm-muted">None yet.</p>
          <div v-for="t in c.calls" :key="t.id" class="text-sm border-b border-crm-border/60 pb-2 last:border-0">
            <NuxtLink :to="`/portal/tickets/${t.id}`" class="font-semibold hover:underline">{{ t.ticketNumber }}</NuxtLink>
            <span class="text-crm-muted"> · {{ t.type === 'PPM' ? 'Preventive visit' : t.callMode === 'ONSITE' ? 'Onsite call' : 'Remote call' }} · {{ t.statusLabel }}</span><span v-if="t.billable" class="text-xs text-amber-700"> · chargeable</span>
            <p class="text-xs text-crm-text-secondary">{{ t.title }}</p>
            <p v-for="v in t.visits" :key="v.id" class="text-xs text-crm-muted">Attended {{ day(v.at) }} by {{ v.engineer }} ·
              <button type="button" class="text-crm-accent hover:underline" @click="portalDownload(`/visits/${v.id}/report.pdf`, `Service_Report_${t.ticketNumber}.pdf`)">service report</button></p>
          </div>
        </div>
        <div class="space-y-4">
          <div v-if="c.schedule.length" class="bg-white border border-crm-border rounded-2xl p-5 space-y-2">
            <h2 class="text-sm font-bold">Preventive maintenance schedule</h2>
            <p v-for="v in c.schedule" :key="v.visitNo" class="text-sm flex justify-between gap-2"><span>Visit {{ v.visitNo }} · {{ day(v.dueDate) }}</span>
              <span class="text-xs" :class="v.doneAt ? 'text-emerald-700' : 'text-crm-muted'">{{ v.doneAt ? `Done ${day(v.doneAt)}` : v.ticket ? 'Being arranged' : 'Planned' }}</span></p>
          </div>
          <div v-if="c.assets.length" class="bg-white border border-crm-border rounded-2xl p-5 space-y-1">
            <h2 class="text-sm font-bold">Covered equipment</h2>
            <p v-for="a in c.assets" :key="a.id" class="text-sm">{{ a.description }} × {{ a.quantity }}<span class="text-xs text-crm-muted">{{ [a.serialNumber, a.location].filter(Boolean).map(x => ` · ${x}`).join('') }}</span></p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
<script setup>
import { ref, computed, onMounted } from 'vue';
import { allowanceRows } from '~/utils/contracts';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi(); const route = useRoute();
const c = ref(null); const error = ref('');
const STATUS = { ACTIVE: 'Active', EXPIRING: 'Ending soon', EXPIRED: 'Expired', RENEWED: 'Renewed' };
const day = v => v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }) : '';
const tiles = computed(() => {
  const u = c.value.usage; const rows = allowanceRows(u); const ppm = { label: 'Preventive visits', value: `${u.ppmDone} / ${u.ppmPlanned}` };
  if (rows.length === 1) return [{ label: 'Calls included', value: rows[0].allowed }, { label: 'Calls used', value: u.callsUsed }, { label: 'Calls remaining', value: rows[0].left }, ppm];
  return [...rows.map(r => ({ label: `${r.label} left`, value: r.limited ? `${r.left} of ${r.allowed}` : 'Unlimited' })), { label: 'Calls used', value: u.callsUsed }, ppm];
});
onMounted(async () => { try { c.value = await api.get(`/contracts/${route.params.id}`); } catch (err) { error.value = err.data?.message || 'Could not load the contract'; } });
</script>
