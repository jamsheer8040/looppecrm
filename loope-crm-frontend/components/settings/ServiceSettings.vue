<template>
  <div class="space-y-8 max-w-5xl" data-service-settings>
    <div>
      <h2 class="text-2xl font-bold text-crm-text">Service</h2>
      <p class="text-sm text-crm-muted mt-1">Default SLA, working hours, categories and auto-assignment for tickets. AMC contracts will be able to set their own SLA and hours.</p>
    </div>

    <div v-if="loading" class="space-y-3"><UiSkeleton class="h-40 w-full" /><UiSkeleton class="h-40 w-full" /></div>
    <p v-else-if="error" class="text-sm text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>

    <template v-else-if="s">
      <!-- SLA -->
      <section class="space-y-3">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Default SLA (tickets without a contract)</h3>
        <div class="overflow-x-auto">
          <table class="w-full text-sm min-w-[560px]">
            <thead><tr class="text-left text-xs text-crm-muted"><th class="py-2">Priority</th><th class="py-2">First response (hours)</th><th class="py-2">Resolution (hours)</th><th class="py-2">Round the clock</th></tr></thead>
            <tbody>
              <tr v-for="p in PRIORITIES" :key="p.value" class="border-t border-crm-border/60">
                <td class="py-2 font-semibold" :class="p.cls">{{ p.label }}</td>
                <td class="py-2 pr-3"><input v-model.number="hoursForm[p.value].response" type="number" min="0.25" step="0.25" class="w-28 border border-crm-border rounded-lg px-2 py-1" :data-sla-response="p.value" /></td>
                <td class="py-2 pr-3"><input v-model.number="hoursForm[p.value].resolution" type="number" min="0.25" step="0.25" class="w-28 border border-crm-border rounded-lg px-2 py-1" :data-sla-resolution="p.value" /></td>
                <td class="py-2"><input v-model="s.sla[p.value].allHours" type="checkbox" /></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="text-xs text-crm-muted">Hours are working hours unless "Round the clock" is ticked. One working day = {{ workingDayHours }} hours.</p>
      </section>

      <!-- Hours -->
      <section class="space-y-3">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Working hours (Dubai time)</h3>
        <div class="flex flex-wrap gap-2">
          <label v-for="(d, i) in DAYS" :key="d" class="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border cursor-pointer" :class="s.businessHours.days.includes(i) ? 'border-crm-accent bg-indigo-50/60' : 'border-crm-border'">
            <input type="checkbox" :checked="s.businessHours.days.includes(i)" @change="toggleDay(i)" /> {{ d }}
          </label>
        </div>
        <div class="flex flex-wrap gap-4">
          <UiInput v-model="s.businessHours.start" type="time" label="Start" class="w-36" />
          <UiInput v-model="s.businessHours.end" type="time" label="End" class="w-36" />
        </div>
      </section>

      <!-- Rules -->
      <section class="space-y-3">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Rules</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <UiInput v-model.number="s.warnPercent" type="number" min="50" max="95" label="Warn when SLA time used (%)" />
          <UiInput v-model.number="s.autoCloseDays" type="number" min="0" max="60" label="Auto-close resolved after (days, 0 = never)" />
          <label class="flex items-center gap-2 text-sm text-crm-text-secondary sm:mt-7"><input v-model="s.pauseOnHold" type="checkbox" /> Pause SLA while on hold</label>
          <UiInput v-model.number="s.defaultWarrantyMonths" type="number" min="0" max="120" label="Default warranty (months, when a product has none)" />
        </div>
      </section>

      <!-- AMC contracts -->
      <section class="space-y-3">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">AMC contracts</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <UiInput v-model="reminderText" label="Renewal reminders (days before end)" placeholder="60, 30, 7" data-reminder-days />
          <UiInput v-model.number="s.amc.expiringDays" type="number" min="1" max="180" label="Show as expiring within (days)" />
          <UiInput v-model.number="s.amc.ppmLeadDays" type="number" min="0" max="60" label="Create visit tickets (days ahead)" />
          <UiInput v-model.number="s.amc.usageAlertPercent" type="number" min="50" max="100" label="Alert when calls used (%)" />
        </div>
        <p class="text-xs text-crm-muted">Unused calls do not carry over when a contract is renewed.</p>
      </section>

      <!-- Per type -->
      <section class="space-y-3">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Ticket types</h3>
        <div v-for="type in TICKET_TYPES" :key="type.value" class="rounded-xl border border-crm-border p-4 space-y-3" :class="!s.activeTypes.includes(type.value) ? 'opacity-60' : ''">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm font-semibold text-crm-text">{{ type.label }} <span v-if="!s.activeTypes.includes(type.value)" class="text-xs font-normal text-crm-muted">(with AMC contracts)</span></p>
            <UiSelect v-model="s.defaultPriority[type.value]" :options="PRIORITIES" class="w-36" />
          </div>
          <div>
            <p class="text-xs text-crm-muted mb-1">Categories</p>
            <div class="flex flex-wrap gap-2 items-center">
              <span v-for="c in s.categories[type.value]" :key="c" class="inline-flex items-center gap-1 text-xs bg-crm-raised rounded-full px-2.5 py-1">{{ c }}<button type="button" class="text-crm-muted hover:text-crm-danger" :aria-label="`Remove ${c}`" @click="removeCategory(type.value, c)">×</button></span>
              <input v-model="newCategory[type.value]" placeholder="Add category" maxlength="100" class="text-xs border border-crm-border rounded-lg px-2 py-1 w-36" @keydown.enter.prevent="addCategory(type.value)" />
            </div>
          </div>
          <div>
            <p class="text-xs text-crm-muted mb-1">Auto-assign new tickets (round-robin) to</p>
            <div class="flex flex-wrap gap-2">
              <label v-for="u in users" :key="u.id" class="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border cursor-pointer" :class="s.autoAssign[type.value].includes(u.id) ? 'border-crm-accent bg-indigo-50/60' : 'border-crm-border'">
                <input type="checkbox" :checked="s.autoAssign[type.value].includes(u.id)" @change="toggleAssign(type.value, u.id)" /> {{ u.name }}
              </label>
              <span v-if="!users.length" class="text-xs text-crm-muted">No eligible users in this branch.</span>
            </div>
          </div>
        </div>
      </section>

      <div class="flex items-center gap-3">
        <UiButton :loading="saving" data-save-service @click="save">Save service settings</UiButton>
        <p v-if="saveError" role="alert" class="text-sm text-crm-danger">{{ saveError }}</p>
      </div>

      <SettingsServiceRules />

      <SettingsEmailIntake />

      <!-- Canned replies -->
      <section class="space-y-3">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Saved replies</h3>
        <div v-for="r in canned" :key="r.id" class="rounded-lg border border-crm-border p-3 flex justify-between gap-3">
          <div class="min-w-0"><p class="text-sm font-semibold text-crm-text">{{ r.title }}</p><p class="text-xs text-crm-muted whitespace-pre-line break-words">{{ r.body }}</p></div>
          <div class="flex gap-2 shrink-0"><UiButton size="xs" variant="ghost" @click="editCanned(r)">Edit</UiButton><UiButton size="xs" variant="ghost" @click="removeCanned(r)">Delete</UiButton></div>
        </div>
        <div class="rounded-lg border border-dashed border-crm-border p-3 space-y-2">
          <UiInput v-model="cannedForm.title" label="Title" maxlength="150" />
          <textarea v-model="cannedForm.body" rows="3" maxlength="5000" class="w-full border border-crm-border rounded-lg p-3 text-sm" placeholder="Reply text" />
          <div class="flex gap-2"><UiButton size="sm" :disabled="!cannedForm.title.trim() || !cannedForm.body.trim()" @click="saveCanned">{{ cannedForm.id ? 'Update reply' : 'Add reply' }}</UiButton><UiButton v-if="cannedForm.id" size="sm" variant="secondary" @click="resetCanned">Cancel</UiButton></div>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { TICKET_TYPES, PRIORITIES } from '~/utils/tickets';

const api = useApi(); const toast = useToast();
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const s = ref(null); const users = ref([]); const canned = ref([]);
const loading = ref(true); const error = ref(''); const saving = ref(false); const saveError = ref('');
const hoursForm = reactive({}); const newCategory = reactive({}); const reminderText = ref('');
const cannedForm = reactive({ id: '', title: '', body: '' });

const workingDayHours = computed(() => {
  if (!s.value) return 9;
  const [a, b] = [s.value.businessHours.start, s.value.businessHours.end].map(x => { const [h, m] = x.split(':').map(Number); return h * 60 + m; });
  return Math.round((b - a) / 6) / 10;
});

async function load() {
  loading.value = true; error.value = '';
  try {
    const [settings, people, replies] = await Promise.all([api.get('/tickets/settings'), api.get('/tickets/assignees'), api.get('/tickets/canned-replies')]);
    s.value = settings; users.value = people; canned.value = replies;
    reminderText.value = settings.amc.reminderDays.join(', ');
    for (const p of PRIORITIES) hoursForm[p.value] = { response: settings.sla[p.value].response / 60, resolution: settings.sla[p.value].resolution / 60 };
  } catch (err) { error.value = err.data?.message || 'Could not load service settings'; }
  finally { loading.value = false; }
}

function toggleDay(i) { const d = s.value.businessHours.days; s.value.businessHours.days = d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort(); }
function addCategory(type) { const c = (newCategory[type] || '').trim(); if (c && !s.value.categories[type].includes(c)) s.value.categories[type].push(c); newCategory[type] = ''; }
function removeCategory(type, c) { s.value.categories[type] = s.value.categories[type].filter(x => x !== c); }
function toggleAssign(type, id) { const l = s.value.autoAssign[type]; s.value.autoAssign[type] = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; }

async function save() {
  saveError.value = ''; saving.value = true;
  try {
    const sla = {};
    for (const p of PRIORITIES) sla[p.value] = { response: Math.round(Number(hoursForm[p.value].response) * 60), resolution: Math.round(Number(hoursForm[p.value].resolution) * 60), allHours: !!s.value.sla[p.value].allHours };
    const { activeTypes, ...rest } = s.value;
    const reminderDays = reminderText.value.split(/[ ,]+/).filter(Boolean).map(Number);
    const amc = { ...rest.amc, reminderDays, expiringDays: Number(rest.amc.expiringDays), ppmLeadDays: Number(rest.amc.ppmLeadDays), usageAlertPercent: Number(rest.amc.usageAlertPercent) };
    const saved = await api.put('/tickets/settings', { ...rest, amc, sla, warnPercent: Number(rest.warnPercent), autoCloseDays: Number(rest.autoCloseDays), defaultWarrantyMonths: Number(rest.defaultWarrantyMonths) });
    s.value = { ...saved, activeTypes }; reminderText.value = saved.amc.reminderDays.join(', ');
    toast.showSuccess('Service settings saved');
  } catch (err) { saveError.value = err.data?.message || 'Could not save'; }
  finally { saving.value = false; }
}

function resetCanned() { Object.assign(cannedForm, { id: '', title: '', body: '' }); }
function editCanned(r) { Object.assign(cannedForm, { id: r.id, title: r.title, body: r.body }); }
async function saveCanned() {
  try {
    const payload = { title: cannedForm.title, body: cannedForm.body };
    if (cannedForm.id) await api.put(`/tickets/canned-replies/${cannedForm.id}`, payload); else await api.post('/tickets/canned-replies', payload);
    canned.value = await api.get('/tickets/canned-replies'); resetCanned();
  } catch { /* toast shown */ }
}
async function removeCanned(r) {
  if (!confirm(`Delete saved reply "${r.title}"?`)) return;
  try { await api.del(`/tickets/canned-replies/${r.id}`); canned.value = canned.value.filter(x => x.id !== r.id); } catch { /* toast shown */ }
}

onMounted(load);
</script>
