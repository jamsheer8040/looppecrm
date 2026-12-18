<template>
  <UiModal :model-value="modelValue" :title="visit ? 'Reschedule visit' : 'Schedule visit'" size="md" @update:model-value="$emit('update:modelValue', $event)">
    <div class="space-y-4" data-schedule-visit>
      <p v-if="ticket" class="text-sm text-crm-text-secondary"><span class="font-semibold text-crm-text">{{ ticket.ticketNumber }}</span> · {{ ticket.title }}</p>
      <div>
        <div class="flex items-center justify-between mb-1">
          <label class="text-sm font-medium text-crm-text">Engineer</label>
          <button v-if="canAssign" type="button" class="inline-flex items-center gap-1 text-xs font-medium text-crm-accent hover:underline" data-open-calendar @click="openCalendar">
            <CalendarDays class="w-3.5 h-3.5" /> View calendar
          </button>
        </div>
        <UiSelect v-model="engineerId" placeholder="Choose an engineer" :options="engineerOptions" :disabled="!canAssign" />
      </div>
      <div v-if="!visit" class="flex items-center justify-between gap-3">
        <label class="inline-flex items-center gap-2 text-sm text-crm-text cursor-pointer whitespace-nowrap" data-multi-day>
          <input v-model="multiDay" type="checkbox" class="w-4 h-4 shrink-0 rounded border-crm-border text-crm-accent focus:ring-crm-accent" />
          <span class="whitespace-nowrap">Multi-day visit</span>
        </label>
        <span v-if="multiDay" class="text-xs text-crm-muted whitespace-nowrap">{{ validDays.length }} {{ validDays.length === 1 ? 'day' : 'days' }} selected</span>
      </div>

      <div v-if="!multiDay" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <UiInput v-model="when" type="datetime-local" label="Date and time (Dubai)" />
        <UiSelect v-model="duration" label="Expected duration" :options="durations" />
      </div>

      <div v-else class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <UiInput v-model="visitTime" type="time" label="Time each day (Dubai)" />
          <UiSelect v-model="duration" label="Duration per day" :options="durations" />
        </div>
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <label class="text-sm font-medium text-crm-text">Visit days</label>
            <button type="button" class="text-xs font-medium text-crm-accent hover:underline" data-add-day @click="addDay">+ Add day</button>
          </div>
          <div class="space-y-2 max-h-44 overflow-y-auto pr-1">
            <div v-for="(d, idx) in visitDays" :key="idx" class="flex items-center gap-2">
              <span class="text-xs text-crm-muted w-12 shrink-0">Day {{ idx + 1 }}</span>
              <input v-model="visitDays[idx]" type="date" class="flex-1 border border-crm-border rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-crm-accent/20" />
              <button v-if="visitDays.length > 1" type="button" class="text-xs text-crm-muted hover:text-crm-danger px-2 py-1" aria-label="Remove day" @click="visitDays.splice(idx, 1)">✕</button>
            </div>
          </div>
        </div>
      </div>
      <div v-if="!visit">
        <label class="text-sm text-crm-text-secondary">Notes for the engineer (optional)</label>
        <textarea v-model="notes" rows="2" maxlength="2000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" />
      </div>
      <p v-if="clash" class="text-xs text-amber-700" data-clash>{{ clash }}</p>
      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
    </div>
    <template #footer>
      <UiButton variant="secondary" :disabled="saving" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton :loading="saving" :disabled="!canSave" @click="save">{{ visit ? 'Save' : multiDay ? `Schedule (${validDays.length} days)` : 'Schedule' }}</UiButton>
    </template>
  </UiModal>

  <UiModal v-model="showCalendar" title="Engineers calendar" size="xl">
    <div class="space-y-3" data-schedule-calendar>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm font-semibold text-crm-text">{{ calRangeLabel }}</p>
        <div class="flex items-center gap-2">
          <UiButton size="sm" variant="secondary" @click="shiftCal(-7)">← Previous</UiButton>
          <UiButton size="sm" variant="secondary" @click="goCalToday">This week</UiButton>
          <UiButton size="sm" variant="secondary" @click="shiftCal(7)">Next →</UiButton>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-crm-muted">
        <span>Click an engineer or day cell to select them for this visit.</span>
        <div class="flex flex-wrap items-center gap-2.5 text-[11px]">
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-sky-100 border border-sky-300" /> Scheduled</span>
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-amber-100 border border-amber-300" /> On site</span>
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-emerald-100 border border-emerald-300" /> Completed</span>
          <span class="inline-flex items-center gap-1"><span class="w-2 h-2 rounded-sm bg-rose-100 border border-rose-300" /> Overdue</span>
          <span class="text-crm-border">|</span>
          <span>SLA: <strong class="text-rose-700">Critical</strong> · <strong class="text-amber-700">High</strong> · <strong class="text-sky-700">Medium</strong> · <strong class="text-slate-600">Low</strong></span>
        </div>
      </div>
      <p v-if="calError" role="alert" class="text-sm text-crm-danger">{{ calError }}</p>
      <div v-else-if="calLoading" class="py-8 text-center text-sm text-crm-muted">Loading calendar…</div>
      <div v-else class="border border-crm-border rounded-xl overflow-x-auto">
        <table class="w-full text-xs min-w-[780px] table-fixed">
          <thead>
            <tr class="border-b border-crm-border bg-crm-raised/40">
              <th class="p-2 text-left w-36 text-crm-muted font-semibold">Engineer</th>
              <th v-for="d in calDays" :key="d.key" class="p-2 text-left font-semibold" :class="d.key === selectedDayKey ? 'text-crm-accent bg-indigo-50/40' : 'text-crm-muted'">{{ d.label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="e in calRows" :key="e.id" class="border-b border-crm-border/60 align-top" :class="e.id === engineerId ? 'bg-indigo-50/20' : ''">
              <td class="p-2">
                <button type="button" class="text-left hover:underline font-semibold text-crm-text text-xs" @click="pickSlot(e.id)">{{ e.name }}</button>
                <p class="text-[11px] text-crm-muted">{{ e.companyName || calRoleLabel(e.role) }}</p>
              </td>
              <td :colspan="7" class="p-0 relative align-top">
                <div class="grid grid-cols-7 min-h-[48px]">
                  <button
                    v-for="d in calDays"
                    :key="d.key"
                    type="button"
                    class="border-l border-crm-border/40 hover:bg-crm-raised/40 text-left"
                    :class="d.key === selectedDayKey ? 'bg-indigo-50/30' : ''"
                    @click="pickSlot(e.id, d.key)"
                  />
                </div>
                <div class="relative z-10 -mt-[48px] p-1 space-y-1 pointer-events-none">
                  <div v-for="(lane, li) in calLanesFor(e.id)" :key="li" class="grid grid-cols-7 gap-1">
                    <div
                      v-for="s in lane"
                      :key="s.id"
                      :style="{ gridColumn: `${s.startCol + 1} / span ${s.span}`, gridRow: 1 }"
                      class="rounded px-1.5 py-1 border text-[11px] truncate"
                      :class="calChip(s)"
                      :title="`${s.ticket.ticketNumber} · ${s.ticket.title}${s.ticket.priority ? ` · ${s.ticket.priority}` : ''}${s.span > 1 ? ` (${s.span} days)` : ''}`"
                    >
                      <span class="font-bold">{{ calTime(s.earliestAt) }}</span>
                      <span v-if="priorityBadge(s.ticket.priority)" class="ml-1 px-1 rounded border text-[9px] font-bold uppercase" :class="priorityBadge(s.ticket.priority).cls">{{ priorityBadge(s.ticket.priority).label }}</span>
                      <span v-if="s.span > 1" class="ml-1 opacity-75 font-semibold">({{ s.span }}d)</span>
                      <span class="ml-1">{{ s.ticket.customer?.name || s.ticket.title }}</span>
                    </div>
                  </div>
                </div>
              </td>
            </tr>
            <tr v-if="!calRows.length"><td :colspan="8" class="p-6 text-center text-crm-muted text-sm">No engineers in this branch.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <template #footer>
      <UiButton variant="secondary" @click="showCalendar = false">Close</UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { CalendarDays } from 'lucide-vue-next';
import { buildEngineerLanes, priorityBadge } from '~/utils/dispatchSpans';
// ticket: { id, ticketNumber, title, branchId, contractId, assignedToId }; visit: an existing visit to reschedule.
const props = defineProps({ modelValue: Boolean, ticket: { type: Object, default: null }, visit: { type: Object, default: null }, defaultTime: { type: String, default: '' } });
const emit = defineEmits(['update:modelValue', 'saved']);
const api = useApi(); const auth = useAuthStore();
const engineers = ref([]); const engineerId = ref(''); const when = ref(''); const duration = ref('60'); const notes = ref('');
const multiDay = ref(false); const visitTime = ref('09:00'); const visitDays = ref([]);
const validDays = computed(() => [...new Set(visitDays.value.filter(Boolean))].sort());
const canSave = computed(() => !!engineerId.value && (multiDay.value ? !!visitTime.value && validDays.value.length > 0 : !!when.value));
const saving = ref(false); const error = ref(''); const clash = ref('');
const canAssign = computed(() => auth.hasPermission('tickets', 'assign'));
const durations = [30, 60, 90, 120, 180, 240, 480].map(m => ({ label: m < 60 ? `${m} min` : `${m / 60} h`, value: String(m) }));
const engineerOptions = computed(() => engineers.value.filter(u => canAssign.value || u.id === auth.user?.id)
  .map(u => ({ label: `${u.name}${u.companyName ? ` (${u.companyName})` : ''} · ${u.role === 'EXTERNAL_ENGINEER' ? 'external' : u.role.toLowerCase()}`, value: u.id })));

// Dubai local time <-> ISO
const toLocal = iso => new Date(new Date(iso).getTime() + 4 * 3600000).toISOString().slice(0, 16);
const toIso = local => new Date(`${local}:00+04:00`).toISOString();

watch(() => props.modelValue, async open => {
  if (!open) return;
  error.value = ''; clash.value = ''; notes.value = ''; multiDay.value = false;
  const v = props.visit;
  engineerId.value = v?.engineerId || props.ticket?.assignedToId || (canAssign.value ? '' : auth.user?.id) || '';
  duration.value = String(v?.durationMins || 60);
  when.value = v ? toLocal(v.scheduledAt) : props.defaultTime || toLocal(new Date(Math.ceil(Date.now() / 3600000) * 3600000 + 3600000).toISOString());
  visitTime.value = when.value.slice(11, 16) || '09:00';
  visitDays.value = [when.value.slice(0, 10)];
  try { engineers.value = await api.get('/tickets/assignees', { branchId: props.ticket?.branchId, ...(props.ticket?.contractId ? { contractId: props.ticket.contractId } : {}) }); }
  catch { engineers.value = []; }
});

function addDay() {
  const last = visitDays.value.filter(Boolean).at(-1) || dubaiKey(Date.now());
  const next = new Date(new Date(`${last}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
  visitDays.value.push(next);
}

// Warn when the engineer already has a visit overlapping any selected slot.
watch([engineerId, when, duration, multiDay, visitTime, visitDays], async () => {
  clash.value = '';
  if (!engineerId.value || !canAssign.value) return;
  const slots = multiDay.value
    ? (visitTime.value ? validDays.value.map(d => `${d}T${visitTime.value}`) : [])
    : (when.value ? [when.value] : []);
  if (!slots.length) return;
  try {
    const mins = new Date(toIso(slots[0])); const maxs = new Date(toIso(slots[slots.length - 1]));
    const from = new Date(`${slots[0].slice(0, 10)}T00:00:00+04:00`);
    const to = new Date(new Date(`${slots[slots.length - 1].slice(0, 10)}T00:00:00+04:00`).getTime() + 86400000);
    if (to - from > 42 * 86400000 || mins > maxs) return;
    const r = await api.get('/dispatch', { from: from.toISOString(), to: to.toISOString() });
    const hits = [];
    for (const s of slots) {
      const start = new Date(toIso(s)); const end = new Date(start.getTime() + Number(duration.value) * 60000);
      const hit = r.visits.find(v => v.engineer?.id === engineerId.value && v.id !== props.visit?.id &&
        new Date(v.scheduledAt) < end && new Date(new Date(v.scheduledAt).getTime() + v.durationMins * 60000) > start);
      if (hit) hits.push(`${hit.ticket.ticketNumber} (${toLocal(hit.scheduledAt).slice(0, 16).replace('T', ' ')})`);
    }
    if (hits.length) clash.value = `Overlaps ${hits.join(', ')} for this engineer.`;
  } catch { /* the warning is optional */ }
}, { deep: true });

// Engineers calendar pop-up
const DAY = 86400000;
const dubaiKey = ms => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
const mondayOf = key => { const d = new Date(`${key}T00:00:00Z`); const wd = (d.getUTCDay() + 6) % 7; return new Date(d.getTime() - wd * DAY).toISOString().slice(0, 10); };
const showCalendar = ref(false);
const calStart = ref(mondayOf(dubaiKey(Date.now())));
const calData = ref({ visits: [], engineers: [] });
const calLoading = ref(false);
const calError = ref('');
const selectedDayKey = computed(() => when.value ? when.value.slice(0, 10) : dubaiKey(Date.now()));
const calDays = computed(() => Array.from({ length: 7 }, (_, i) => {
  const d = new Date(new Date(`${calStart.value}T00:00:00Z`).getTime() + i * DAY);
  return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' }) };
}));
const calRangeLabel = computed(() => `${calDays.value[0].label} – ${calDays.value[6].label}`);
const calRank = r => ({ ENGINEER: 0, EXTERNAL_ENGINEER: 1 }[r] ?? 2);
const calRows = computed(() => {
  const list = [...calData.value.engineers].sort((a, b) => calRank(a.role) - calRank(b.role) || a.name.localeCompare(b.name));
  for (const v of calData.value.visits) if (v.engineer && !list.some(e => e.id === v.engineer.id)) list.push(v.engineer);
  return list.filter(e => ['ENGINEER', 'EXTERNAL_ENGINEER'].includes(e.role) || calData.value.visits.some(v => v.engineer?.id === e.id));
});
const calRoleLabel = r => r === 'EXTERNAL_ENGINEER' ? 'External' : r[0] + r.slice(1).toLowerCase();
const calLanesFor = id => buildEngineerLanes(calData.value.visits.filter(v => v.engineer?.id === id), calDays.value, dubaiKey);
const calTime = d => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' });
const calChip = s => s.status === 'COMPLETED' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : s.status === 'CHECKED_IN' ? 'bg-amber-50 border-amber-200 text-amber-800'
  : new Date(s.earliestAt) < new Date() ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-sky-50 border-sky-200 text-sky-800';

async function loadCalendar() {
  calError.value = ''; calLoading.value = true;
  const from = new Date(`${calStart.value}T00:00:00+04:00`);
  try { calData.value = await api.get('/dispatch', { from: from.toISOString(), to: new Date(from.getTime() + 7 * DAY).toISOString() }); }
  catch (err) { calError.value = err.data?.message || 'Could not load the calendar'; }
  finally { calLoading.value = false; }
}
function openCalendar() {
  calStart.value = mondayOf(selectedDayKey.value);
  showCalendar.value = true;
  loadCalendar();
}
function shiftCal(days) {
  calStart.value = new Date(new Date(`${calStart.value}T00:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);
  loadCalendar();
}
function goCalToday() {
  calStart.value = mondayOf(dubaiKey(Date.now()));
  loadCalendar();
}
function pickSlot(engId, dayKey) {
  engineerId.value = engId;
  if (dayKey) {
    if (multiDay.value) {
      if (!visitDays.value.includes(dayKey)) visitDays.value.push(dayKey);
    } else {
      const timePart = when.value?.slice(11, 16) || '09:00';
      when.value = `${dayKey}T${timePart}`;
    }
  }
  showCalendar.value = false;
}

async function save() {
  error.value = ''; saving.value = true;
  try {
    if (props.visit) {
      const body = { engineerId: engineerId.value, scheduledAt: toIso(when.value), durationMins: Number(duration.value) };
      const saved = await api.patch(`/visits/${props.visit.id}`, body);
      emit('saved', saved);
    } else if (multiDay.value) {
      const created = [];
      for (const d of validDays.value) {
        const body = { engineerId: engineerId.value, scheduledAt: toIso(`${d}T${visitTime.value}`), durationMins: Number(duration.value), ...(notes.value.trim() ? { notes: notes.value.trim() } : {}) };
        created.push(await api.post(`/tickets/${props.ticket.id}/visits`, body));
      }
      emit('saved', created);
    } else {
      const body = { engineerId: engineerId.value, scheduledAt: toIso(when.value), durationMins: Number(duration.value), ...(notes.value.trim() ? { notes: notes.value.trim() } : {}) };
      const saved = await api.post(`/tickets/${props.ticket.id}/visits`, body);
      emit('saved', saved);
    }
    emit('update:modelValue', false);
  } catch (err) { error.value = err.data?.message || 'Could not save the visit'; }
  finally { saving.value = false; }
}
</script>
