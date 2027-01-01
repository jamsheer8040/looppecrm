<template>
  <div class="flex flex-wrap items-center gap-2">
    <button
      v-for="c in choices" :key="c.label" type="button" :disabled="disabled" :aria-pressed="modelValue === c.value"
      class="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-crm-accent"
      :class="modelValue === c.value ? 'border-crm-accent bg-indigo-50 text-crm-accent' : 'border-crm-border bg-white text-crm-text hover:bg-crm-raised'"
      @click="$emit('update:modelValue', c.value)"
    >{{ c.label }}</button>
    <input
      type="date" :value="modelValue" :min="inDays(allowToday ? 0 : 1)" :max="inDays(max)" :disabled="disabled" :aria-label="label"
      class="!w-auto rounded-lg border border-crm-border bg-white px-2 py-1 text-xs text-crm-text focus:outline-none focus:ring-1 focus:ring-crm-accent"
      @input="$emit('update:modelValue', $event.target.value)"
    />
  </div>
</template>

<script setup>
import { inDays, nextMonday } from '~/utils/flagDates';
const props = defineProps({ modelValue: String, allowToday: Boolean, disabled: Boolean, max: { type: Number, default: 90 }, label: { type: String, default: 'Another date' } });
defineEmits(['update:modelValue']);
const choices = computed(() => {
  const list = [...(props.allowToday ? [{ label: 'Today', value: inDays(0) }] : []), { label: 'Tomorrow', value: inDays(1) }, { label: 'In 3 days', value: inDays(3) }, { label: 'Next Monday', value: nextMonday() }];
  // On some days two of these are the same date.
  return list.filter((c, i) => list.findIndex(x => x.value === c.value) === i);
});
</script>
