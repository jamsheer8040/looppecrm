<template>
  <div ref="root" class="relative min-w-0" @focusout="leave">
    <label :for="id" class="block text-sm font-medium text-crm-text-secondary mb-1">Supplier</label>
    <input :id="id" v-model="query" role="combobox" aria-label="Supplier" :aria-expanded="open" :aria-controls="`${id}-list`" :aria-activedescendant="open && active >= 0 ? `${id}-${active}` : undefined" aria-autocomplete="list" autocomplete="off" placeholder="Search and select supplier…" class="w-full border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/30" @focus="open = true" @click="open = true" @input="search" @keydown="keyboard" />
    <div v-if="open" :id="`${id}-list`" role="listbox" aria-label="Suppliers" class="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-crm-border bg-white shadow-lg">
      <p v-if="loading" role="status" class="p-3 text-sm text-crm-muted">Searching suppliers…</p>
      <template v-else><button v-for="(item, index) in options" :id="`${id}-${index}`" :key="item.value" type="button" role="option" :aria-selected="item.value === modelValue" class="block w-full text-left px-3 py-2 text-sm hover:bg-crm-accent/10" :class="active === index ? 'bg-crm-accent/10' : ''" @mousedown.prevent @click="choose(item)" @mousemove="active = index">{{ item.label }}</button><p v-if="!options.length" class="p-3 text-sm text-crm-muted">No matching suppliers.</p></template>
    </div>
  </div>
</template>
<script setup>
const props = defineProps({ options: { type: Array, default: () => [] }, loading: Boolean, modelValue: String, selectedLabel: String });
const emit = defineEmits(['search', 'select']); const id = useId();
const root = ref(null), query = ref(props.selectedLabel || ''), open = ref(false), active = ref(-1);
function search() { open.value = true; active.value = -1; emit('search', query.value); }
function choose(item) { emit('select', item.value); query.value = item.label; open.value = false; active.value = -1; emit('search', ''); }
function close() { open.value = false; query.value = props.selectedLabel || ''; active.value = -1; emit('search', ''); }
function leave(event) { if (!root.value?.contains(event.relatedTarget)) close(); }
function keyboard(event) {
  if (event.key === 'Escape') { close(); return; }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open.value = true; if (props.options.length) active.value = (active.value + (event.key === 'ArrowDown' ? 1 : -1) + props.options.length) % props.options.length; }
  if (event.key === 'Enter' && open.value && active.value >= 0 && !props.loading) { event.preventDefault(); const item = props.options[active.value]; if (item) choose(item); }
}
watch(() => props.selectedLabel, label => { query.value = label || ''; });
watch(() => props.options, () => { active.value = -1; });
</script>
