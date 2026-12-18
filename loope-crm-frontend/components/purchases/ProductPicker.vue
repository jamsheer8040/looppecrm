<template>
  <div ref="root" class="relative flex-1 min-w-0" @focusout="leave" @click="event => { if (event.target.tagName === 'INPUT') open = true; }">
    <input :id="id" v-model="query" role="combobox" aria-label="Search and select product" :aria-expanded="open" :aria-controls="`${id}-list`" :aria-activedescendant="open && active >= 0 ? `${id}-${active}` : undefined" aria-autocomplete="list" autocomplete="off" placeholder="Search and select product…" class="w-full border border-crm-border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/30" @focus="open = true" @input="search" @keydown="keyboard" />
    <div v-if="open" :id="`${id}-list`" role="listbox" aria-label="Products" class="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-lg border border-crm-border bg-white shadow-lg">
      <p v-if="loading" role="status" class="p-3 text-sm text-crm-muted">Searching products…</p>
      <template v-else><button v-for="(item, index) in options" :id="`${id}-${index}`" :key="item.value" type="button" role="option" :aria-selected="active === index" class="block w-full text-left px-4 py-3 text-sm hover:bg-crm-accent/10" :class="active === index ? 'bg-crm-accent/10' : ''" @mousedown.prevent @click="choose(item)" @mousemove="active = index">{{ item.label }}</button><p v-if="!options.length" class="p-3 text-sm text-crm-muted">No matching products.</p></template>
    </div>
  </div>
</template>
<script setup>
const props = defineProps({ options: { type: Array, default: () => [] }, loading: Boolean });
const emit = defineEmits(['search', 'select']); const id = useId();
const root = ref(null), query = ref(''), open = ref(false), active = ref(-1);
function search() { open.value = true; active.value = -1; emit('search', query.value); }
function choose(item) { emit('select', item.value); query.value = ''; open.value = false; active.value = -1; emit('search', ''); }
function leave(event) { if (!root.value?.contains(event.relatedTarget)) open.value = false; }
function keyboard(event) {
  if (event.key === 'Escape') { open.value = false; return; }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open.value = true; if (props.options.length) active.value = (active.value + (event.key === 'ArrowDown' ? 1 : -1) + props.options.length) % props.options.length; }
  if (event.key === 'Enter' && open.value && active.value >= 0 && !props.loading) { event.preventDefault(); const item = props.options[active.value]; if (item) choose(item); }
}
watch(() => props.options, () => { active.value = -1; });
</script>
