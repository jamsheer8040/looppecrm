<template>
  <div class="w-full">
    <label v-if="label" :id="`${id}-label`" class="block text-sm font-medium text-crm-text-secondary mb-1" @click="button?.focus()">
      {{ label }}
    </label>
    <button
      ref="button" type="button" role="combobox" aria-haspopup="listbox" :disabled="disabled"
      :aria-expanded="open" :aria-controls="open ? `${id}-list` : undefined"
      :aria-activedescendant="open && active >= 0 ? `${id}-${active}` : undefined"
      :aria-label="ariaLabel" :aria-labelledby="!ariaLabel && label ? `${id}-label ${id}-value` : undefined"
      :class="$slots.trigger ? 'outline-none disabled:cursor-wait' : ['relative block w-full text-left border outline-none transition-all pr-9 focus:border-crm-accent focus:ring-2 focus:ring-crm-accent/10 disabled:bg-crm-raised disabled:cursor-not-allowed disabled:text-crm-muted', SIZES[size], open ? 'border-crm-accent ring-2 ring-crm-accent/10' : 'border-crm-border']"
      @click="toggle" @keydown="onKey" @blur="close"
    >
      <slot name="trigger">
        <span :id="`${id}-value`" class="block truncate" :class="selected ? '' : 'text-crm-muted'">{{ selected?.label ?? placeholder ?? '' }}&#8203;</span>
        <ChevronDown class="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted pointer-events-none transition-transform" :class="open ? 'rotate-180' : ''" aria-hidden="true" />
      </slot>
    </button>

    <!-- On the page body, so pop-ups and scrolling tables cannot cut the list off. -->
    <Teleport to="body">
      <Transition name="select-list">
        <ul
          v-if="open" :id="`${id}-list`" ref="menu" role="listbox" :aria-label="label || ariaLabel || placeholder || 'Options'"
          class="fixed z-[120] overflow-y-auto overscroll-contain rounded-xl border border-crm-border bg-white p-1 text-sm text-crm-text shadow-dropdown"
          :style="position" @mousedown.prevent
        >
          <li
            v-for="(option, i) in options" :id="`${id}-${i}`" :key="`${i}-${option.value}`" role="option" :aria-selected="i === selectedIndex" :aria-disabled="option.disabled || undefined"
            class="flex items-center justify-between gap-3 rounded-lg px-3 py-2 transition-colors"
            :class="[option.disabled ? 'text-crm-muted cursor-not-allowed' : 'cursor-pointer', i === selectedIndex ? 'text-crm-accent font-semibold' : '', i === active ? 'bg-crm-accent/10' : i === selectedIndex ? 'bg-crm-accent/5' : '']"
            @mousemove="active = i" @click="choose(i)"
          >
            <span class="min-w-0 break-words">{{ option.label }}</span>
            <Check v-if="i === selectedIndex" class="w-4 h-4 shrink-0" aria-hidden="true" />
          </li>
          <li v-if="!options.length" role="presentation" class="px-3 py-2 text-crm-muted">Nothing to choose from</li>
        </ul>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ChevronDown, Check } from 'lucide-vue-next';

const props = defineProps({
  modelValue: [String, Number],
  options: {
    type: Array,
    default: () => []
  },
  label: String,
  placeholder: String,
  disabled: Boolean,
  ariaLabel: String,
  size: { type: String, default: 'md' } // xs, md
});
const emit = defineEmits(['update:modelValue', 'open']);

const SIZES = { xs: 'bg-white rounded-lg pl-2.5 py-1.5 text-xs', md: 'bg-white rounded-lg pl-3 py-2 text-sm' };
const id = useId();
const button = ref(null); const menu = ref(null);
const open = ref(false); const active = ref(-1); const position = ref({});
// Values are compared and sent as text, as a normal form dropdown does.
const text = v => String(v ?? '');
const selectedIndex = computed(() => props.options.findIndex(o => text(o.value) === text(props.modelValue)));
const selected = computed(() => props.options[selectedIndex.value]);

function place() {
  if (!button.value) return;
  const r = button.value.getBoundingClientRect(); const gap = 4, edge = 8;
  const below = innerHeight - r.bottom - gap - edge, above = r.top - gap - edge;
  const wanted = Math.min(288, menu.value?.scrollHeight ?? 288);
  const up = below < wanted && above > below;
  const width = Math.max(r.width, Math.min(menu.value?.offsetWidth || 0, innerWidth - edge * 2));
  position.value = {
    left: `${Math.max(edge, Math.min(r.left, innerWidth - width - edge))}px`,
    ...(up ? { bottom: `${innerHeight - r.top + gap}px` } : { top: `${r.bottom + gap}px` }),
    minWidth: `${r.width}px`, maxWidth: `min(${Math.max(r.width, 420)}px, calc(100vw - 16px))`, maxHeight: `${Math.max(96, Math.min(288, up ? above : below))}px`
  };
}
async function show() {
  if (props.disabled || open.value) return;
  active.value = selectedIndex.value >= 0 ? selectedIndex.value : step(-1, 1);
  place(); open.value = true; emit('open');
  await nextTick(); place(); await nextTick(); reveal();
}
function close() { open.value = false; typed = ''; }
function toggle() { button.value.focus(); if (open.value) close(); else show(); }
function choose(i) {
  const option = props.options[i];
  if (!option || option.disabled) return;
  close();
  if (i !== selectedIndex.value) emit('update:modelValue', text(option.value));
}
function step(from, by) {
  for (let i = from + by; i >= 0 && i < props.options.length; i += by) if (!props.options[i].disabled) return i;
  return from;
}
const reveal = () => menu.value?.children[active.value]?.scrollIntoView({ block: 'nearest' });

let typed = '', typedAt = 0;
function find(key) { // typing letters jumps to the matching option
  typed = Date.now() - typedAt > 700 ? key : typed + key; typedAt = Date.now();
  const repeat = [...typed].every(c => c === typed[0]); const term = (repeat ? typed[0] : typed).toLowerCase();
  const n = props.options.length; const start = active.value + (repeat ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const i = (Math.max(0, start) + k) % n;
    if (!props.options[i].disabled && text(props.options[i].label).toLowerCase().startsWith(term)) return i;
  }
  return active.value;
}
function onKey(e) {
  if (e.ctrlKey || e.metaKey) return;
  const typing = e.key.length === 1 && (e.key !== ' ' || (typed && Date.now() - typedAt < 700));
  if (!open.value) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) || typing) { e.preventDefault(); show(); if (typing) active.value = find(e.key); }
    return;
  }
  if (e.key === 'Tab') return close();
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); } // closes the list only, not the pop-up around it
  if (typing) active.value = find(e.key);
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return choose(active.value); }
  else if (e.key === 'ArrowDown') active.value = step(active.value, 1);
  else if (e.key === 'ArrowUp') active.value = step(active.value, -1);
  else if (e.key === 'Home') active.value = step(-1, 1);
  else if (e.key === 'End') active.value = step(props.options.length, -1);
  else return;
  e.preventDefault(); nextTick(reveal);
}

const onScroll = e => { if (!menu.value?.contains(e.target)) place(); };
function listen(on) {
  const f = on ? 'addEventListener' : 'removeEventListener';
  window[f]('scroll', onScroll, true); window[f]('resize', place);
}
watch(open, listen);
watch(() => props.disabled, off => { if (off) close(); });
watch(() => props.options.length, async () => { if (open.value) { await nextTick(); place(); } });
onBeforeUnmount(() => listen(false));
</script>

<style scoped>
.select-list-enter-active { transition: opacity 0.1s ease-out; }
.select-list-leave-active { transition: opacity 0.08s ease-in; }
.select-list-enter-from, .select-list-leave-to { opacity: 0; }
</style>
