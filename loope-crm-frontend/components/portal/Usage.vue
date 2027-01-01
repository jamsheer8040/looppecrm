<template>
  <div class="space-y-2 text-xs" data-portal-usage>
    <div v-for="r in rows" :key="r.key" :data-usage-row="r.key">
      <div class="flex justify-between"><span class="text-crm-muted">{{ r.label }}</span><span class="font-semibold">{{ r.text }}</span></div>
      <div v-if="r.percent != null" class="h-2 bg-crm-raised rounded-full mt-1 overflow-hidden"><div class="h-full bg-crm-accent" :style="{ width: `${r.percent}%` }" /></div>
    </div>
    <div v-if="usage.ppmPlanned">
      <div class="flex justify-between"><span class="text-crm-muted">Preventive visits</span><span class="font-semibold">{{ usage.ppmDone }} of {{ usage.ppmPlanned }} done</span></div>
      <div class="h-2 bg-crm-raised rounded-full mt-1 overflow-hidden"><div class="h-full bg-emerald-500" :style="{ width: `${pct(usage.ppmDone, usage.ppmPlanned)}%` }" /></div>
    </div>
  </div>
</template>
<script setup>
import { computed } from 'vue';
import { allowanceRows } from '~/utils/contracts';
const props = defineProps({ usage: { type: Object, required: true } });
const rows = computed(() => allowanceRows(props.usage));
const pct = (n, of) => of ? Math.min(100, Math.round(n * 100 / of)) : 0;
</script>
