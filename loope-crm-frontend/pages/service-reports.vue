<template>
  <div class="space-y-5 pb-10" data-service-reports>
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-crm-text">Service Reports</h1>
        <p class="text-sm text-crm-text-secondary mt-1">Tickets, SLA, engineers, customer satisfaction and AMC contracts.</p>
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <div class="flex gap-1 rounded-lg bg-crm-raised/60 p-0.5 text-xs">
          <button v-for="p in presets" :key="p.days" type="button" class="px-2.5 py-1.5 rounded-md" :class="days === p.days ? 'bg-white shadow-sm font-semibold' : 'text-crm-muted'" @click="preset(p.days)">{{ p.label }}</button>
        </div>
        <UiInput v-model="from" type="date" label="From" class="w-36" @update:model-value="days = 0; load()" />
        <UiInput v-model="to" type="date" label="To" class="w-36" @update:model-value="days = 0; load()" />
        <UiButton size="sm" variant="secondary" :disabled="!r" @click="exportCsv">Export CSV</UiButton>
      </div>
    </div>
    <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>
    <div v-if="loading && !r" class="grid grid-cols-2 md:grid-cols-4 gap-3"><UiSkeleton v-for="i in 8" :key="i" class="h-20" /></div>

    <template v-if="r">
      <!-- Headline tiles -->
      <div class="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3" data-report-tiles>
        <div v-for="t in tiles" :key="t.label" class="bg-white border border-crm-border rounded-xl p-3">
          <p class="text-[10px] font-bold uppercase tracking-wider text-crm-muted">{{ t.label }}</p>
          <p class="text-xl font-black text-crm-text mt-1" :class="t.tone">{{ t.value }}</p>
          <p v-if="t.hint" class="text-[11px] text-crm-muted">{{ t.hint }}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ReportBars title="Tickets by type" :rows="r.volume.byType" :label="k => typeLabel(k)" />
        <ReportBars title="Raised through" :rows="r.volume.bySource" :label="k => SOURCE_LABELS[k] || k" />
        <ReportBars title="Open tickets by age" :rows="r.backlog.map(b => ({ key: b.label, count: b.count }))" :label="k => k" />
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ReportBars title="By category" :rows="r.volume.byCategory" :label="k => k" />
        <ReportBars title="By priority" :rows="r.volume.byPriority" :label="k => k[0] + k.slice(1).toLowerCase()" />
        <ReportBars title="Customer ratings" :rows="r.csat.distribution.map(d => ({ key: `${d.rating} ★`, count: d.count }))" :label="k => k" />
      </div>

      <!-- Engineers -->
      <UiCard title="Engineer workload">
        <div class="overflow-x-auto">
          <table class="w-full text-sm min-w-[640px]" data-report-engineers>
            <thead><tr class="text-left text-xs text-crm-muted border-b border-crm-border"><th class="p-2">Engineer</th><th class="p-2 text-right">Open now</th><th class="p-2 text-right">Resolved</th><th class="p-2 text-right">Visits</th><th class="p-2 text-right">Hours on site</th><th class="p-2 text-right">Avg rating</th></tr></thead>
            <tbody>
              <tr v-for="e in r.engineers" :key="e.id" class="border-b border-crm-border/60"><td class="p-2">{{ e.name }}</td><td class="p-2 text-right">{{ e.open }}</td><td class="p-2 text-right">{{ e.resolved }}</td><td class="p-2 text-right">{{ e.visits }}</td><td class="p-2 text-right">{{ e.hoursOnSite }}</td><td class="p-2 text-right">{{ e.avgRating ?? '—' }}</td></tr>
              <tr v-if="!r.engineers.length"><td colspan="6" class="p-4 text-center text-crm-muted">No engineer activity in this period.</td></tr>
            </tbody>
          </table>
        </div>
      </UiCard>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <UiCard title="Repeat faults">
          <p class="text-xs text-crm-muted mb-2">Customers and serial numbers with two or more tickets in this period.</p>
          <p v-if="!r.repeats.customers.length && !r.repeats.serials.length" class="text-sm text-crm-muted">None.</p>
          <p v-for="c in r.repeats.customers" :key="'c' + c.key" class="text-sm flex justify-between"><span>{{ c.key }}</span><span class="font-semibold">{{ c.count }}</span></p>
          <p v-for="s in r.repeats.serials" :key="'s' + s.key" class="text-sm flex justify-between"><span class="text-crm-muted">Serial {{ s.key }}</span><span class="font-semibold">{{ s.count }}</span></p>
        </UiCard>
        <UiCard title="AMC contracts">
          <div class="grid grid-cols-3 gap-2 text-center mb-3">
            <div><p class="text-[10px] uppercase text-crm-muted font-bold">Active</p><p class="text-lg font-black">{{ r.contracts.active }}</p></div>
            <div><p class="text-[10px] uppercase text-crm-muted font-bold">Renewal rate</p><p class="text-lg font-black">{{ r.contracts.renewalRate == null ? '—' : `${r.contracts.renewalRate}%` }}</p><p class="text-[10px] text-crm-muted">of {{ r.contracts.ended }} ended</p></div>
            <div><p class="text-[10px] uppercase text-crm-muted font-bold">Active value</p><p class="text-lg font-black">{{ formatCurrency(r.contracts.activeValue) }}</p></div>
          </div>
          <div v-for="c in r.contracts.rows.slice(0, 10)" :key="c.id" class="text-sm py-1.5 border-t border-crm-border/60">
            <div class="flex justify-between gap-2"><NuxtLink :to="`/contracts/${c.id}`" class="hover:underline">{{ c.contractNumber }} · {{ c.customer }}</NuxtLink>
              <span class="text-xs">{{ c.callsAllowed == null ? `${c.callsUsed} calls` : `${c.callsUsed}/${c.callsAllowed} calls` }} · PPM {{ c.ppmDone }}/{{ c.ppmPlanned }}<span v-if="c.ppmOverdue" class="text-rose-600"> ({{ c.ppmOverdue }} overdue)</span></span></div>
            <div v-if="c.callsPercent != null" class="h-1.5 bg-crm-raised rounded-full mt-1 overflow-hidden"><div class="h-full rounded-full" :class="c.callsPercent >= 80 ? 'bg-rose-500' : 'bg-crm-accent'" :style="{ width: `${Math.max(c.callsPercent, 2)}%` }" /></div>
          </div>
        </UiCard>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, h } from 'vue';
import { typeLabel } from '~/utils/tickets';
definePageMeta({ middleware: 'auth' });
const api = useApi(); const { formatCurrency } = useCurrencyStore();
const SOURCE_LABELS = { PHONE: 'Phone', EMAIL: 'Email', WHATSAPP: 'WhatsApp', WALK_IN: 'Walk-in', PORTAL: 'Customer portal', INTERNAL: 'Internal', AUTO: 'Automatic' };
const presets = [{ label: '7 days', days: 7 }, { label: '30 days', days: 30 }, { label: '90 days', days: 90 }, { label: '12 months', days: 365 }];
const dkey = ms => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
const days = ref(30); const to = ref(dkey(Date.now())); const from = ref(dkey(Date.now() - 30 * 86400000));
const r = ref(null); const loading = ref(false); const error = ref('');
const hm = mins => mins == null ? '—' : mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.round(mins / 6) / 10}h` : `${Math.round(mins / 144) / 10}d`;

// Horizontal bars for a breakdown.
const ReportBars = (props) => {
  const max = Math.max(1, ...props.rows.map(x => x.count));
  return h('div', { class: 'bg-white border border-crm-border rounded-xl p-4' }, [
    h('p', { class: 'text-sm font-bold text-crm-text mb-3' }, props.title),
    props.rows.length ? props.rows.slice(0, 8).map(x => h('div', { class: 'mb-2' }, [
      h('div', { class: 'flex justify-between text-xs mb-0.5' }, [h('span', { class: 'text-crm-text-secondary' }, props.label(x.key)), h('span', { class: 'font-semibold' }, String(x.count))]),
      h('div', { class: 'h-2 bg-crm-raised rounded-full overflow-hidden' }, [h('div', { class: 'h-full bg-crm-accent rounded-full', style: { width: `${Math.max(2, x.count * 100 / max)}%` } })])
    ])) : h('p', { class: 'text-xs text-crm-muted' }, 'No data')
  ]);
};
ReportBars.props = ['title', 'rows', 'label'];

const tiles = computed(() => { const x = r.value; return [
  { label: 'Raised', value: x.volume.created }, { label: 'Resolved', value: x.volume.resolved }, { label: 'Open now', value: x.volume.open },
  { label: 'Open & breached', value: x.sla.openBreached, tone: x.sla.openBreached ? 'text-rose-600' : '' },
  { label: 'Response SLA met', value: x.sla.responsePercent == null ? '—' : `${x.sla.responsePercent}%`, hint: `${x.sla.responseMet}/${x.sla.responseTracked}` },
  { label: 'Resolution SLA met', value: x.sla.resolutionPercent == null ? '—' : `${x.sla.resolutionPercent}%`, hint: `${x.sla.resolutionMet}/${x.sla.resolutionTracked}` },
  { label: 'Avg first response', value: hm(x.speed.avgFirstResponseMins), hint: `median ${hm(x.speed.medianFirstResponseMins)}` },
  { label: 'Customer rating', value: x.csat.average == null ? '—' : `${x.csat.average} ★`, hint: `${x.csat.count} rating(s)` }]; });

function preset(d) { days.value = d; to.value = dkey(Date.now()); from.value = dkey(Date.now() - d * 86400000); load(); }
async function load() {
  loading.value = true; error.value = '';
  try { r.value = await api.get('/tickets/reports', { from: new Date(`${from.value}T00:00:00+04:00`).toISOString(), to: new Date(new Date(`${to.value}T00:00:00+04:00`).getTime() + 86400000).toISOString() }); }
  catch (err) { error.value = err.data?.message || 'Could not load the report'; } finally { loading.value = false; }
}
function exportCsv() {
  const x = r.value; const rows = [['Section', 'Item', 'Value']];
  for (const t of tiles.value) rows.push(['Summary', t.label, t.value]);
  for (const [name, list] of [['Type', x.volume.byType], ['Source', x.volume.bySource], ['Category', x.volume.byCategory], ['Priority', x.volume.byPriority]]) for (const i of list) rows.push([`By ${name.toLowerCase()}`, i.key, i.count]);
  for (const b of x.backlog) rows.push(['Backlog age', b.label, b.count]);
  for (const e of x.engineers) rows.push(['Engineer', e.name, `open ${e.open}; resolved ${e.resolved}; visits ${e.visits}; hours ${e.hoursOnSite}; rating ${e.avgRating ?? ''}`]);
  for (const c of x.contracts.rows) rows.push(['Contract', `${c.contractNumber} ${c.customer}`, `calls ${c.callsUsed}/${c.callsAllowed ?? 'unlimited'}; PPM ${c.ppmDone}/${c.ppmPlanned}; overdue ${c.ppmOverdue}`]);
  const csv = rows.map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); const a = document.createElement('a');
  a.href = url; a.download = `service-report_${from.value}_${to.value}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
onMounted(load);
</script>
