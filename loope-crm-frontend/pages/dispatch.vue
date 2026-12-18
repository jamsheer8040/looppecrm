<template>
  <div class="space-y-5 pb-10" data-dispatch>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-crm-text">Dispatch</h1>
        <p class="text-sm text-crm-text-secondary mt-1">Engineer visits for the week. Schedule open tickets from the list on the right.</p>
      </div>
      <div class="flex items-center gap-2">
        <UiButton size="sm" variant="secondary" @click="shift(-7)">← Previous</UiButton>
        <UiButton size="sm" variant="secondary" @click="goToday">This week</UiButton>
        <UiButton size="sm" variant="secondary" @click="shift(7)">Next →</UiButton>
      </div>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm font-semibold text-crm-text">{{ rangeLabel }}</p>
      <div class="flex flex-wrap items-center gap-3 text-[11px] text-crm-muted">
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-sky-100 border border-sky-300" /> Scheduled</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-300" /> On site</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300" /> Completed</span>
        <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-sm bg-rose-100 border border-rose-300" /> Overdue</span>
        <span class="text-crm-border">|</span>
        <span>SLA: <strong class="text-rose-700">Critical</strong> · <strong class="text-amber-700">High</strong> · <strong class="text-sky-700">Medium</strong> · <strong class="text-slate-600">Low</strong></span>
      </div>
    </div>
    <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>

    <div class="grid grid-cols-1 2xl:grid-cols-[1fr_320px] gap-5 items-start">
      <!-- Week grid: engineers × days -->
      <div class="bg-white border border-crm-border rounded-xl overflow-x-auto">
        <table class="w-full text-xs min-w-[980px] table-fixed" data-dispatch-grid>
          <thead>
            <tr class="border-b border-crm-border">
              <th class="p-2 text-left w-40 text-crm-muted font-semibold">Engineer</th>
              <th v-for="d in days" :key="d.key" class="p-2 text-left font-semibold" :class="d.key === todayKey ? 'text-crm-accent' : 'text-crm-muted'">{{ d.label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in rows" :key="e.id" class="border-b border-crm-border/60 align-top">
              <td class="p-2">
                <p class="font-semibold text-crm-text text-sm">{{ e.name }}</p>
                <p class="text-crm-muted">{{ e.companyName || roleLabel(e.role) }}</p>
              </td>
              <td :colspan="7" class="p-0 relative align-top">
                <div class="grid grid-cols-7 min-h-[56px]">
                  <div v-for="d in days" :key="d.key" class="border-l border-crm-border/40" :class="d.key === todayKey ? 'bg-indigo-50/30' : ''" />
                </div>
                <div class="relative z-10 -mt-[56px] p-1 space-y-1 pointer-events-none">
                  <div v-for="(lane, li) in lanesFor(e.id)" :key="li" class="grid grid-cols-7 gap-1">
                    <NuxtLink
                      v-for="s in lane"
                      :key="s.id"
                      :to="`/tickets/${s.ticket.id}`"
                      :style="{ gridColumn: `${s.startCol + 1} / span ${s.span}`, gridRow: 1 }"
                      class="pointer-events-auto block rounded-md px-2 py-1 border truncate transition-opacity hover:opacity-90"
                      :class="chip(s)"
                      :title="`${s.ticket.ticketNumber} · ${s.ticket.title}${s.ticket.priority ? ` · ${s.ticket.priority}` : ''}${s.span > 1 ? ` (${s.span} days)` : ''}${s.status !== 'COMPLETED' && s.ticket.resolutionDueAt ? ` · SLA ${dueText(s.ticket.resolutionDueAt)}` : ''}`"
                      data-visit-chip
                    >
                      <span class="font-bold">{{ time(s.earliestAt) }}</span>
                      <span v-if="priorityBadge(s.ticket.priority)" class="ml-1 px-1 py-0.2 rounded border text-[10px] font-bold uppercase" :class="priorityBadge(s.ticket.priority).cls">{{ priorityBadge(s.ticket.priority).label }}</span>
                      <span v-if="s.span > 1" class="ml-1 opacity-75 font-semibold">({{ s.span }}d)</span>
                      <span class="ml-1">{{ s.ticket.customer?.name || s.ticket.title }}</span>
                    </NuxtLink>
                  </div>
                </div>
              </td>
            </tr>
            <tr v-if="!rows.length"><td :colspan="8" class="p-6 text-center text-crm-muted text-sm">No engineers in this branch.</td></tr>
          </tbody>
        </table>
      </div>

      <!-- Unscheduled -->
      <div class="bg-white border border-crm-border rounded-xl p-4 space-y-2" data-unscheduled>
        <h2 class="text-sm font-bold text-crm-text">Waiting for a visit <span class="text-crm-muted font-normal">({{ unscheduled.length }})</span></h2>
        <p v-if="!unscheduled.length" class="text-xs text-crm-muted">Every open ticket has a visit.</p>
        <div v-for="t in unscheduled" :key="t.id" class="rounded-lg border border-crm-border p-2.5">
          <div class="flex justify-between gap-2 text-xs"><NuxtLink :to="`/tickets/${t.id}`" class="font-semibold text-crm-text hover:underline">{{ t.ticketNumber }}</NuxtLink><span :class="priorityMeta(t.priority).cls" class="font-semibold">{{ priorityMeta(t.priority).label }}</span></div>
          <p class="text-sm text-crm-text truncate">{{ t.title }}</p>
          <p class="text-xs text-crm-muted">{{ t.customer?.name }} · {{ t.assignedTo?.name || 'Unassigned' }}<span v-if="t.resolutionDueAt"> · {{ dueText(t.resolutionDueAt) }}</span></p>
          <button type="button" class="mt-1 text-xs text-crm-accent hover:underline" data-schedule-from-list @click="schedule(t)">Schedule visit</button>
        </div>
      </div>
    </div>

    <VisitsScheduleModal v-model="showSchedule" :ticket="scheduling" @saved="load" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { priorityMeta, dueText } from '~/utils/tickets';
import { buildEngineerLanes, priorityBadge } from '~/utils/dispatchSpans';
definePageMeta({ middleware: 'auth' });
const api = useApi();
const DAY = 86400000;
const dubaiKey = ms => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
const todayKey = dubaiKey(Date.now());
// Weeks start on Monday (Dubai time).
const mondayOf = key => { const d = new Date(`${key}T00:00:00Z`); const wd = (d.getUTCDay() + 6) % 7; return new Date(d.getTime() - wd * DAY).toISOString().slice(0, 10); };
const start = ref(mondayOf(todayKey));
const data = ref({ visits: [], engineers: [], unscheduled: [] }); const error = ref('');
const showSchedule = ref(false); const scheduling = ref(null);

const days = computed(() => Array.from({ length: 7 }, (_, i) => {
  const d = new Date(new Date(`${start.value}T00:00:00Z`).getTime() + i * DAY);
  return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' }) };
}));
const rangeLabel = computed(() => `${days.value[0].label} – ${days.value[6].label}`);
// Engineers first, then anyone else who has visits this week.
const rows = computed(() => {
  const list = [...data.value.engineers].sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name));
  for (const v of data.value.visits) if (v.engineer && !list.some(e => e.id === v.engineer.id)) list.push(v.engineer);
  return list.filter(e => ['ENGINEER', 'EXTERNAL_ENGINEER'].includes(e.role) || data.value.visits.some(v => v.engineer?.id === e.id));
});
const rank = r => ({ ENGINEER: 0, EXTERNAL_ENGINEER: 1 }[r] ?? 2);
const roleLabel = r => r === 'EXTERNAL_ENGINEER' ? 'External' : r[0] + r.slice(1).toLowerCase();
const lanesFor = id => buildEngineerLanes(data.value.visits.filter(v => v.engineer?.id === id), days.value, dubaiKey);
const time = d => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' });
const chip = s => s.status === 'COMPLETED' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : s.status === 'CHECKED_IN' ? 'bg-amber-50 border-amber-200 text-amber-800'
  : new Date(s.earliestAt) < new Date() ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-sky-50 border-sky-200 text-sky-800';
const unscheduled = computed(() => data.value.unscheduled);

async function load() {
  error.value = '';
  const from = new Date(`${start.value}T00:00:00+04:00`);
  try { data.value = await api.get('/dispatch', { from: from.toISOString(), to: new Date(from.getTime() + 7 * DAY).toISOString() }); }
  catch (err) { error.value = err.data?.message || 'Could not load the dispatch board'; }
}
function shift(n) { start.value = new Date(new Date(`${start.value}T00:00:00Z`).getTime() + n * DAY).toISOString().slice(0, 10); load(); }
function goToday() { start.value = mondayOf(todayKey); load(); }
function schedule(t) { scheduling.value = t; showSchedule.value = true; }
onMounted(load);
</script>
