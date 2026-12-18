<template>
  <div class="space-y-2">
    <label class="block text-sm font-medium text-crm-text-secondary mb-2">Stage Color</label>
    <!-- Swatch grid: 4 columns × 3 rows -->
    <div class="grid grid-cols-6 gap-2">
      <button
        v-for="swatch in swatches"
        :key="swatch.hex"
        type="button"
        :title="swatch.name"
        @click="$emit('update:modelValue', swatch.hex)"
        :style="{ backgroundColor: swatch.hex }"
        :class="[
          'w-7 h-7 rounded-full cursor-pointer transition-all duration-150 border-2',
          modelValue === swatch.hex
            ? 'border-slate-700 scale-110 ring-2 ring-offset-1 ring-current shadow-md'
            : 'border-transparent hover:scale-110 hover:border-slate-400'
        ]"
      />
    </div>
    <!-- Selected color name -->
    <p class="text-xs text-crm-muted mt-1 h-4">
      <template v-if="selectedName">{{ selectedName }}</template>
    </p>
    <!-- Error -->
    <p v-if="error" class="text-xs text-crm-danger">{{ error }}</p>
  </div>
</template>

<script setup>
const props = defineProps({
  modelValue: String,
  error: String
});

defineEmits(['update:modelValue']);

const swatches = [
  { hex: '#6366F1', name: 'Indigo' },
  { hex: '#8B5CF6', name: 'Violet' },
  { hex: '#EC4899', name: 'Pink' },
  { hex: '#EF4444', name: 'Red' },
  { hex: '#F59E0B', name: 'Amber' },
  { hex: '#10B981', name: 'Emerald' },
  { hex: '#14B8A6', name: 'Teal' },
  { hex: '#3B82F6', name: 'Blue' },
  { hex: '#0EA5E9', name: 'Sky' },
  { hex: '#64748B', name: 'Slate' },
  { hex: '#A855F7', name: 'Purple' },
  { hex: '#F97316', name: 'Orange' },
];

const selectedName = computed(() => swatches.find(s => s.hex === props.modelValue)?.name || '');
</script>
