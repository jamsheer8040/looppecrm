<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    class="relative inline-flex h-7 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
    :class="modelValue ? 'bg-indigo-600' : 'bg-slate-300'"
    @click="toggle"
  >
    <span class="sr-only">Toggle</span>
    <span
      class="pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition duration-200"
      :class="modelValue ? 'translate-x-7' : 'translate-x-0'"
    />
  </button>
</template>

<script setup>
const props = defineProps({
  modelValue: { type: Boolean, default: false }
});

const emit = defineEmits(['update:modelValue', 'change']);

function toggle() {
  const next = !props.modelValue;
  emit('update:modelValue', next);
  emit('change', next);
}
</script>
