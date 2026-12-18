<template>
  <section class="space-y-3" data-service-rules>
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-crm-border">
      <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider">Routing rules</h3>
      <UiButton size="sm" variant="secondary" data-add-rule @click="open()">Add rule</UiButton>
    </div>
    <p class="text-xs text-crm-muted">Checked in order when a ticket is raised (by staff, the portal, email or WhatsApp). Rules can raise the priority, fill the category, pick an assignee when none was chosen, add an internal note and notify people. They never lower a priority someone chose.</p>
    <p v-if="!rules.length" class="text-sm text-crm-muted">No rules yet.</p>
    <div v-for="(r, i) in rules" :key="r.id" class="rounded-lg border border-crm-border p-3 flex flex-wrap items-start justify-between gap-3" :class="r.isActive ? '' : 'opacity-60'" data-rule-row>
      <div class="min-w-0">
        <p class="text-sm font-semibold text-crm-text">{{ i + 1 }}. {{ r.name }}<span v-if="r.stopProcessing" class="ml-2 text-xs text-crm-muted">(stops here)</span></p>
        <p class="text-xs text-crm-muted mt-0.5"><b>When</b> {{ describeConditions(r.conditions) }}</p>
        <p class="text-xs text-crm-muted"><b>Then</b> {{ describeActions(r.actions) }}</p>
      </div>
      <div class="flex items-center gap-2 text-xs shrink-0">
        <button type="button" :disabled="i === 0" class="px-1.5 disabled:opacity-30" aria-label="Move up" @click="move(i, -1)">↑</button>
        <button type="button" :disabled="i === rules.length - 1" class="px-1.5 disabled:opacity-30" aria-label="Move down" @click="move(i, 1)">↓</button>
        <button type="button" class="text-crm-accent hover:underline" @click="toggle(r)">{{ r.isActive ? 'Turn off' : 'Turn on' }}</button>
        <button type="button" class="text-crm-accent hover:underline" @click="open(r)">Edit</button>
        <button type="button" class="text-crm-muted hover:text-crm-danger" @click="remove(r)">Delete</button>
      </div>
    </div>

    <UiModal v-model="show" :title="editing ? 'Edit rule' : 'Add rule'" size="lg">
      <div class="space-y-4" data-rule-form>
        <UiInput v-model="f.name" label="Rule name" maxlength="150" placeholder="e.g. Outages are critical" />
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-crm-muted mb-2">When (leave empty to match any)</p>
          <div class="space-y-2">
            <ChipPicker label="Ticket type" :options="TICKET_TYPES.map(t => ({ value: t.value, label: t.label }))" v-model="f.types" />
            <ChipPicker label="Raised through" :options="SOURCE_OPTIONS" v-model="f.sources" />
            <ChipPicker label="Priority chosen" :options="PRIORITIES" v-model="f.priorities" />
            <UiInput v-model="f.keywords" label="Title or description contains any of (comma separated)" placeholder="down, outage, not working" data-rule-keywords />
          </div>
        </div>
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-crm-muted mb-2">Then</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <UiSelect v-model="f.priority" label="Raise priority to at least" placeholder="No change" :options="[{ label: 'No change', value: '' }, ...PRIORITIES]" data-rule-priority />
            <UiInput v-model="f.category" label="Set category (when empty)" />
            <UiSelect v-model="f.assignToId" label="Assign to (when nobody chosen)" placeholder="No change" :options="[{ label: 'No change', value: '' }, ...people]" />
            <UiSelect v-model="f.notify" label="Also notify" placeholder="Nobody" :options="[{ label: 'Nobody', value: '' }, ...people]" />
          </div>
          <UiInput v-model="f.note" label="Add an internal note (optional)" class="mt-3" />
        </div>
        <label class="flex items-center gap-2 text-sm"><input v-model="f.stopProcessing" type="checkbox" /> Stop checking later rules when this one matches</label>
        <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
      </div>
      <template #footer><UiButton variant="secondary" :disabled="busy" @click="show = false">Cancel</UiButton><UiButton :loading="busy" data-save-rule @click="save">Save rule</UiButton></template>
    </UiModal>
  </section>
</template>

<script setup>
import { ref, reactive, onMounted, h } from 'vue';
import { TICKET_TYPES, PRIORITIES, typeLabel } from '~/utils/tickets';
const api = useApi(); const toast = useToast();
const SOURCE_OPTIONS = [{ value: 'PHONE', label: 'Phone' }, { value: 'EMAIL', label: 'Email' }, { value: 'WHATSAPP', label: 'WhatsApp' }, { value: 'WALK_IN', label: 'Walk-in' }, { value: 'PORTAL', label: 'Customer portal' }, { value: 'INTERNAL', label: 'Internal' }, { value: 'AUTO', label: 'Automatic' }];
const rules = ref([]); const people = ref([]); const show = ref(false); const editing = ref(null); const busy = ref(false); const error = ref('');
const blank = () => ({ name: '', types: [], sources: [], priorities: [], keywords: '', priority: '', category: '', assignToId: '', notify: '', note: '', stopProcessing: false });
const f = reactive(blank());
const nameOf = id => people.value.find(p => p.value === id)?.label?.split(' · ')[0] || 'someone';

// Small multi-select of chips.
const ChipPicker = (props, { emit }) => h('div', [
  h('p', { class: 'text-xs text-crm-text-secondary mb-1' }, props.label),
  h('div', { class: 'flex flex-wrap gap-1.5' }, props.options.map(o => h('button', {
    type: 'button', class: ['text-xs px-2.5 py-1 rounded-full border', props.modelValue.includes(o.value) ? 'border-crm-accent bg-indigo-50 text-crm-accent' : 'border-crm-border text-crm-text-secondary'],
    onClick: () => emit('update:modelValue', props.modelValue.includes(o.value) ? props.modelValue.filter(v => v !== o.value) : [...props.modelValue, o.value])
  }, o.label)))
]);
ChipPicker.props = ['label', 'options', 'modelValue']; ChipPicker.emits = ['update:modelValue'];

function describeConditions(c = {}) {
  const parts = [];
  if (c.types?.length) parts.push(`type is ${c.types.map(typeLabel).join(' or ')}`);
  if (c.sources?.length) parts.push(`raised via ${c.sources.map(s => SOURCE_OPTIONS.find(o => o.value === s)?.label || s).join(' or ')}`);
  if (c.priorities?.length) parts.push(`priority is ${c.priorities.join(' or ').toLowerCase()}`);
  if (c.keywords?.length) parts.push(`text mentions “${c.keywords.join('”, “')}”`);
  if (c.customerIds?.length) parts.push(`${c.customerIds.length} chosen customer(s)`);
  return parts.length ? parts.join(' and ') : 'any ticket';
}
function describeActions(a = {}) {
  const parts = [];
  if (a.priority) parts.push(`priority at least ${a.priority.toLowerCase()}`);
  if (a.category) parts.push(`category ${a.category}`);
  if (a.assignToId) parts.push(`assign to ${nameOf(a.assignToId)}`);
  if (a.notifyUserIds?.length) parts.push(`notify ${a.notifyUserIds.map(nameOf).join(', ')}`);
  if (a.note) parts.push('add a note');
  return parts.join(', ');
}

async function load() {
  try { [rules.value, people.value] = await Promise.all([api.get('/tickets/rules'), api.get('/tickets/assignees').then(l => l.map(u => ({ label: `${u.name} · ${u.role.toLowerCase()}`, value: u.id })))]); }
  catch { rules.value = []; }
}
function open(r = null) {
  editing.value = r; error.value = '';
  Object.assign(f, blank(), r ? { name: r.name, types: r.conditions.types || [], sources: r.conditions.sources || [], priorities: r.conditions.priorities || [], keywords: (r.conditions.keywords || []).join(', '),
    priority: r.actions.priority || '', category: r.actions.category || '', assignToId: r.actions.assignToId || '', notify: r.actions.notifyUserIds?.[0] || '', note: r.actions.note || '', stopProcessing: r.stopProcessing } : {});
  show.value = true;
}
function payload(extra = {}) {
  const keywords = f.keywords.split(',').map(k => k.trim()).filter(Boolean);
  return { name: f.name, isActive: editing.value ? editing.value.isActive : true, stopProcessing: f.stopProcessing,
    conditions: { types: f.types, sources: f.sources, priorities: f.priorities, ...(keywords.length ? { keywords } : {}), ...(editing.value?.conditions?.customerIds ? { customerIds: editing.value.conditions.customerIds } : {}) },
    actions: { ...(f.priority ? { priority: f.priority } : {}), ...(f.category.trim() ? { category: f.category.trim() } : {}), ...(f.assignToId ? { assignToId: f.assignToId } : {}), ...(f.notify ? { notifyUserIds: [f.notify] } : {}), ...(f.note.trim() ? { note: f.note.trim() } : {}) }, ...extra };
}
async function save() {
  error.value = ''; busy.value = true;
  try { if (editing.value) await api.put(`/tickets/rules/${editing.value.id}`, payload()); else await api.post('/tickets/rules', payload()); show.value = false; toast.showSuccess('Rule saved'); await load(); }
  catch (err) { error.value = err.data?.message || 'Could not save the rule'; } finally { busy.value = false; }
}
async function toggle(r) {
  try { await api.put(`/tickets/rules/${r.id}`, { name: r.name, conditions: r.conditions, actions: r.actions, stopProcessing: r.stopProcessing, isActive: !r.isActive }); await load(); } catch { /* toast shown */ }
}
async function remove(r) { if (!confirm(`Delete the rule "${r.name}"?`)) return; try { await api.del(`/tickets/rules/${r.id}`); await load(); } catch { /* toast shown */ } }
async function move(i, d) {
  const ids = rules.value.map(r => r.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
  try { rules.value = await api.put('/tickets/rules/order', { ids }); } catch { /* toast shown */ }
}
onMounted(load);
</script>
