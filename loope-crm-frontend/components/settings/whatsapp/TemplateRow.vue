<template>
  <tr class="hover:bg-crm-raised/30 transition-colors">
    <td class="px-4 py-4">
      <div class="flex flex-col">
        <span class="text-xs font-bold text-crm-text">{{ trigger.label }}</span>
        <span class="text-[10px] text-crm-muted">{{ trigger.description }}</span>
      </div>
    </td>
    <td class="px-4 py-4">
      <input 
        type="text" 
        v-model="modelValue.templateName" 
        class="w-full bg-white border border-crm-border rounded-lg px-3 py-1.5 text-xs focus:ring-1 focus:ring-crm-accent outline-none"
        placeholder="e.g. welcome_lead_1"
      />
    </td>
    <td class="px-4 py-4">
      <select 
        v-model="modelValue.language"
        class="w-full bg-white border border-crm-border rounded-lg px-2 py-1.5 text-xs focus:ring-1 focus:ring-crm-accent outline-none"
      >
        <option v-for="lang in languages" :key="lang.value" :value="lang.value">
          {{ lang.name }}
        </option>
      </select>
    </td>
    <td class="px-4 py-4 text-center">
      <div 
        :class="[
          'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider',
          isConfigured ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'
        ]"
      >
        {{ isConfigured ? 'Set' : 'No Set' }}
      </div>
    </td>
    <td class="px-4 py-4 text-right">
      <UiButton 
        variant="ghost" 
        size="xs" 
        @click="$emit('test', trigger.id)"
        :disabled="!isConfigured"
      >
        Test
      </UiButton>
    </td>
  </tr>
</template>

<script setup>
const props = defineProps({
  trigger: Object,
  modelValue: Object
});

const emit = defineEmits(['update:modelValue', 'test']);

const languages = [
  { name: 'English (US)', value: 'en_US' },
  { name: 'Arabic', value: 'ar' },
  { name: 'Hindi', value: 'hi' },
  { name: 'French', value: 'fr' },
  { name: 'Spanish', value: 'es' },
  { name: 'Portuguese', value: 'pt_BR' }
];

const isConfigured = computed(() => !!props.modelValue?.templateName);
</script>
