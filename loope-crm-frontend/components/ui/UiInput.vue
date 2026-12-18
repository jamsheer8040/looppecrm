<template>
  <div class="w-full">
    <label v-if="label" :for="id" class="block text-sm font-medium text-crm-text-secondary mb-1">
      {{ label }}
    </label>
    <div class="relative">
      <div v-if="$slots.leading" class="absolute left-3 top-1/2 -translate-y-1/2 text-crm-muted pointer-events-none">
        <slot name="leading" />
      </div>
      <input
        v-bind="$attrs"
        :id="id"
        :type="type"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :class="[
          'w-full bg-white border rounded-lg py-2 px-3 text-sm transition-all focus:ring-2 outline-none',
          error ? 'border-crm-danger focus:ring-crm-danger/10' : 'border-crm-border focus:border-crm-accent focus:ring-crm-accent/10',
          $slots.leading ? 'pl-10' : '',
          $slots.trailing ? 'pr-10' : '',
          disabled ? 'bg-crm-raised cursor-not-allowed opacity-70' : ''
        ]"
        @input="$emit('update:modelValue', $event.target.value)"
        @blur="$emit('blur')"
      />
      <!-- Trailing content may be interactive (e.g. a show-password button), so it must receive clicks. -->
      <div v-if="$slots.trailing" class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted flex items-center">
        <slot name="trailing" />
      </div>
    </div>
    <p v-if="error" class="mt-1 text-xs text-crm-danger ml-1">
      {{ error }}
    </p>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: [String, Number],
  label: String,
  type: {
    type: String,
    default: 'text'
  },
  placeholder: String,
  error: String,
  id: String,
  disabled: Boolean
});

defineEmits(['update:modelValue', 'blur']);
</script>
