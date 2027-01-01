<template>
  <UiModal :model-value="modelValue" title="Import leads" size="xl" @update:model-value="close">
    <div class="space-y-4" data-lead-import>
      <!-- 1. Choose the file -->
      <template v-if="!result">
        <label
          class="block border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors focus-within:border-crm-accent"
          :class="dragging ? 'border-crm-accent bg-indigo-50/50' : 'border-crm-border hover:border-crm-accent/50'"
          @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop"
        >
          <input ref="input" type="file" accept=".xlsx,.csv,.txt,.tsv" class="sr-only" :disabled="busy" data-import-file @change="choose($event.target.files[0])" />
          <span class="block text-sm font-semibold text-crm-text">{{ file ? file.name : 'Choose an Excel or CSV file' }}</span>
          <span class="block text-xs text-crm-muted mt-1">{{ file ? 'Click to choose another file' : 'or drop it here · up to 1,000 leads and 5 MB' }}</span>
        </label>
        <p v-if="!file" class="text-xs text-crm-text-secondary">
          Your columns are matched automatically. Only a name and a phone number are needed.
          <button type="button" class="text-crm-accent font-semibold hover:underline" data-import-template @click="downloadTemplate">Download the template</button>
        </p>
      </template>

      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
      <p v-if="busy && !check" class="text-sm text-crm-muted">Reading the file…</p>

      <!-- 2. Match columns and check -->
      <template v-if="check && !result">
        <UiSelect v-if="check.sheets.length > 1" :model-value="check.sheet" label="Sheet" :options="check.sheets.map(s => ({ label: s, value: s }))" :disabled="busy" @update:model-value="changeSheet" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <UiSelect v-model="source" label="Lead source" :options="sources" :disabled="busy" />
          <UiSelect v-if="check.canAssign" v-model="assignedToId" label="Assign to" :options="assigneeOptions" :disabled="busy" />
        </div>
        <p class="text-xs text-crm-muted !mt-1">Used where the file does not give its own source{{ check.canAssign ? ' or person' : '' }}.</p>

        <details :open="needsMapping" class="border border-crm-border rounded-xl">
          <summary class="px-4 py-3 text-sm font-semibold cursor-pointer">Columns <span class="font-normal text-crm-muted">· {{ mappedCount }} matched</span></summary>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 px-4 pb-4">
            <UiSelect v-for="f in check.fields" :key="f.key" :model-value="mapping[f.key] ?? NONE" :label="f.required ? `${f.label} (required)` : f.label" :options="columnOptions" :disabled="busy" :data-map="f.key" @update:model-value="v => changeColumn(f.key, v)" />
          </div>
        </details>
      </template>

      <!-- Counts and rows: before and after importing -->
      <template v-if="shown">
        <p v-if="result" class="text-sm font-semibold text-crm-text" role="status" data-import-done>
          {{ result.counts.created }} lead{{ result.counts.created === 1 ? '' : 's' }} imported{{ skipped.length ? ` · ${skipped.length} not imported` : '' }}
        </p>
        <div v-else class="flex flex-wrap gap-2 text-xs font-semibold" role="status" data-import-counts>
          <span class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">{{ shown.counts.ready }} ready</span>
          <span v-if="shown.counts.duplicates" class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700">{{ shown.counts.duplicates }} already in the CRM or repeated</span>
          <span v-if="shown.counts.errors" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700">{{ shown.counts.errors }} with a problem</span>
        </div>
        <div v-if="listed.length" class="border border-crm-border rounded-xl overflow-auto max-h-72" :class="busy ? 'opacity-50' : ''">
          <table class="w-full text-xs">
            <thead class="bg-crm-raised sticky top-0"><tr class="text-left text-crm-text-secondary">
              <th class="px-3 py-2">Row</th><th class="px-3 py-2">Lead</th><th class="px-3 py-2">Phone</th><th class="px-3 py-2">Assigned to</th><th class="px-3 py-2">Result</th>
            </tr></thead>
            <tbody>
              <tr v-for="r in listed" :key="r.row" class="border-t border-crm-border/60 align-top">
                <td class="px-3 py-2 text-crm-muted">{{ r.row }}</td><td class="px-3 py-2 font-medium">{{ r.company || '—' }}</td><td class="px-3 py-2 whitespace-nowrap">{{ r.phone || '—' }}</td><td class="px-3 py-2">{{ r.assignedTo }}</td>
                <td class="px-3 py-2"><span class="font-semibold" :class="STATUS[r.status].cls">{{ STATUS[r.status].label }}</span><span v-for="m in r.messages" :key="m" class="block text-crm-text-secondary">{{ m }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="ordered.length > listed.length" class="text-xs text-crm-muted">Showing {{ listed.length }} of {{ ordered.length }} rows, problems first.</p>
        <button v-if="skipped.length" type="button" class="text-xs text-crm-accent font-semibold hover:underline" data-import-skipped @click="downloadSkipped">Download the {{ skipped.length }} skipped row{{ skipped.length === 1 ? '' : 's' }} with reasons</button>
      </template>
    </div>

    <template #footer>
      <template v-if="result">
        <UiButton variant="secondary" @click="reset">Import another file</UiButton>
        <UiButton data-import-close @click="close(false)">Done</UiButton>
      </template>
      <template v-else>
        <UiButton variant="secondary" :disabled="saving" @click="close(false)">Cancel</UiButton>
        <UiButton :loading="saving" :disabled="busy || !check?.counts.ready" data-import-save @click="save">{{ check?.counts.ready ? `Import ${check.counts.ready} lead${check.counts.ready === 1 ? '' : 's'}` : 'Import' }}</UiButton>
      </template>
    </template>
  </UiModal>
</template>

<script setup>
const props = defineProps({ modelValue: Boolean });
const emit = defineEmits(['update:modelValue', 'imported']);
const api = useApi(); const authStore = useAuthStore();
const NONE = '-1'; // select value for "not in my file"
const STATUS = {
  READY: { label: 'Ready', cls: 'text-emerald-700' }, CREATED: { label: 'Imported', cls: 'text-emerald-700' },
  DUPLICATE: { label: 'Skipped', cls: 'text-amber-700' }, ERROR: { label: 'Problem', cls: 'text-rose-700' }
};
const input = ref(null); const file = ref(null); const dragging = ref(false);
const check = ref(null); const result = ref(null); const mapping = ref({}); const sheet = ref('');
const source = ref(''); const assignedToId = ref(''); const sources = ref([]); const people = ref([]);
const error = ref(''); const checking = ref(false); const saving = ref(false);
const busy = computed(() => checking.value || saving.value);
let latest = 0;

const shown = computed(() => result.value || check.value);
const ORDER = { ERROR: 0, DUPLICATE: 1, READY: 2, CREATED: 2 };
const ordered = computed(() => [...(shown.value?.rows || [])].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.messages.length > 0) - (a.messages.length > 0) || a.row - b.row));
const listed = computed(() => ordered.value.slice(0, 100));
const skipped = computed(() => (shown.value?.rows || []).filter(r => ['ERROR', 'DUPLICATE'].includes(r.status)).sort((a, b) => a.row - b.row));
const mappedCount = computed(() => Object.keys(mapping.value).length);
const needsMapping = computed(() => mapping.value.phone === undefined || !['company', 'contactName', 'firstName', 'lastName'].some(k => mapping.value[k] !== undefined));
const columnOptions = computed(() => [{ label: 'Not in my file', value: NONE }, ...(check.value?.columns || []).map(c => ({ label: [c.header || `Column ${c.index + 1}`, c.sample && `e.g. ${c.sample}`].filter(Boolean).join(' · '), value: c.index }))]);
const assigneeOptions = computed(() => [{ label: `Me (${authStore.user?.name || 'myself'})`, value: '' }, { label: 'Unassigned', value: 'unassigned' }, ...people.value.filter(u => u.id !== authStore.user?.id && u.role !== 'EXTERNAL_ENGINEER').map(u => ({ label: u.name, value: u.id }))]);

watch(() => props.modelValue, async open => {
  if (!open) return;
  reset();
  api.get('/lead-sources').then(r => { sources.value = r?.data || r || []; }).catch(() => { sources.value = []; });
  if (['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role) && authStore.hasPermission('leads', 'assign')) {
    api.get('/users', { limit: 200, status: 'ACTIVE' }).then(r => { people.value = (r?.data || r || []).sort((a, b) => a.name.localeCompare(b.name)); }).catch(() => { people.value = []; });
  }
});
watch([source, assignedToId], (now, before) => { if (check.value && before[0]) run(); });

function reset() {
  latest++; file.value = null; check.value = null; result.value = null; mapping.value = {}; sheet.value = ''; source.value = ''; assignedToId.value = ''; error.value = ''; checking.value = false;
}
function close(open) { if (!open && !saving.value) emit('update:modelValue', false); }
function onDrop(e) { dragging.value = false; if (!busy.value) choose(e.dataTransfer.files[0]); }
function choose(chosen) {
  if (input.value) input.value.value = ''; // the same file can be chosen again after it is corrected
  if (!chosen) return;
  reset(); file.value = chosen;
  if (chosen.size > 5 * 1024 * 1024) { error.value = 'The file is larger than 5 MB. Copy only the leads into a new file.'; return; }
  run();
}
function changeSheet(name) { sheet.value = name; mapping.value = {}; check.value = { ...check.value, sheet: name }; run(true); }
function changeColumn(key, value) {
  const next = { ...mapping.value };
  if (value === NONE) delete next[key]; else next[key] = Number(value);
  mapping.value = next; run();
}
const send = options => {
  const body = new FormData(); body.append('options', JSON.stringify(options)); body.append('file', file.value);
  return api.post('/leads/import', body);
};
const options = () => ({ ...(sheet.value ? { sheet: sheet.value } : {}), ...(source.value ? { source: source.value } : {}), ...(assignedToId.value ? { assignedToId: assignedToId.value } : {}) });
const problem = err => err?.data?.message || (err?.data || err?.status ? 'Could not read this file.' : 'The file changed or could not be sent. Choose it again.');

// Checks the file without saving. Only the newest answer is used.
async function run(match = !check.value) {
  const turn = ++latest; checking.value = true; error.value = '';
  try {
    const r = await send({ ...options(), ...(match ? {} : { mapping: mapping.value }) });
    if (turn !== latest) return;
    mapping.value = r.mapping; sheet.value = r.sheet; check.value = r;
    if (!source.value) source.value = r.source;
  } catch (err) { if (turn === latest) { error.value = problem(err); check.value = match ? null : check.value && { ...check.value, rows: [], counts: { ready: 0 } }; } }
  finally { if (turn === latest) checking.value = false; }
}
async function save() {
  if (busy.value) return;
  saving.value = true; error.value = '';
  try { result.value = await send({ ...options(), mapping: mapping.value, save: true }); emit('imported'); }
  catch (err) { error.value = `${problem(err)} If some leads were saved, importing the file again skips them.`; }
  finally { saving.value = false; }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function downloadTemplate() {
  try { download(await api.getBlob('/leads/import/template'), 'Lead_Import_Template.xlsx'); } catch { error.value = 'Could not download the template.'; }
}
function downloadSkipped() {
  // Text that Excel would run as a formula is kept as plain text; phone numbers may start with +.
  const cell = v => { const s = String(v ?? ''); return `"${(/^[=@\t\r]|^[+-](?![\d\s().-]+$)/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const rows = [['Row in file', 'Lead Name', 'Phone', 'Reason'], ...skipped.value.map(r => [r.row, r.company, r.phone, r.messages.join('; ')])];
  download(new Blob(['\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }), 'Leads_not_imported.csv');
}
</script>
