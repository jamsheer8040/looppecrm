<template>
  <div data-record-picker>
    <label :for="id" class="block text-sm font-medium text-crm-text-secondary mb-1">Link to a record (optional)</label>
    <div v-if="modelValue" class="flex items-center gap-2 rounded-lg border border-crm-border bg-crm-raised px-3 py-2 text-sm" data-record-picked>
      <span class="shrink-0 text-xs text-crm-muted">{{ NAMES[modelValue.type] }}</span>
      <span class="min-w-0 flex-1 truncate font-medium text-crm-text" :title="modelValue.label">{{ modelValue.label }}</span>
      <button type="button" class="shrink-0 rounded p-1 text-crm-muted hover:text-crm-text" aria-label="Remove the link" :disabled="disabled" @click="clear"><X class="w-3.5 h-3.5" /></button>
    </div>
    <template v-else>
      <UiInput :id="id" v-model="text" placeholder="Customer name, quote number, order number..." autocomplete="off" maxlength="100" :disabled="disabled" @keydown.enter.prevent="results.length && !searching && pick(results[0])">
        <template #leading><Search class="w-4 h-4" /></template>
      </UiInput>
      <ul v-if="results.length" class="mt-1 max-h-52 overflow-y-auto rounded-lg border border-crm-border bg-white py-1" :class="searching ? 'opacity-60' : ''" data-record-results>
        <li v-for="r in results" :key="`${r.type}-${r.id}`">
          <button type="button" class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-crm-raised focus:bg-crm-raised focus:outline-none" :disabled="disabled" @click="pick(r)">
            <span class="w-20 shrink-0 text-xs text-crm-muted">{{ NAMES[r.type] }}</span><span class="min-w-0 truncate text-crm-text" :title="r.label">{{ r.label }}</span>
          </button>
        </li>
      </ul>
      <p v-if="message" class="mt-1 text-xs text-crm-muted" role="status">{{ message }}</p>
    </template>
  </div>
</template>

<script setup>
import { Search, X } from 'lucide-vue-next';
// Finds an existing record to link. "pending" is true while text is typed but nothing is picked.
defineProps({ modelValue: Object, disabled: Boolean });
const emit = defineEmits(['update:modelValue', 'update:pending']);
const NAMES = { customer: 'Customer', lead: 'Lead', deal: 'Deal', quote: 'Quote', order: 'Order', contract: 'AMC', ticket: 'Ticket', poc: 'POC', purchase: 'Purchase' };
const id = `record-${useId()}`;
const text = ref(''); const results = ref([]); const searching = ref(false); const done = ref(false); const failed = ref(false);
const message = computed(() => {
  const n = text.value.trim().length;
  if (!n) return '';
  if (n < 2) return 'Type at least 2 letters.';
  if (failed.value) return 'The search did not work. Type again to retry, or clear the box.';
  if (results.value.length) return 'Pick one from the list, or clear the box to add the flag without a link.';
  return done.value ? 'Nothing found. Try another name or number, or clear the box.' : 'Searching...';
});
let timer, latest = 0;
watch(text, value => {
  const q = value.trim(), turn = ++latest;
  clearTimeout(timer); done.value = false; failed.value = false;
  emit('update:pending', Boolean(q));
  if (q.length < 2) { results.value = []; searching.value = false; return; }
  searching.value = true;
  timer = setTimeout(async () => {
    let found = [], error = false;
    try { found = await useApi().get(`/flags/records?q=${encodeURIComponent(q)}`); } catch { error = true; }
    if (turn !== latest) return; // a newer search is already running
    results.value = found; failed.value = error; done.value = true; searching.value = false;
  }, 300);
});
function pick(r) { emit('update:modelValue', r); text.value = ''; }
function clear() { emit('update:modelValue', null); }
onBeforeUnmount(() => { clearTimeout(timer); latest++; });
</script>
