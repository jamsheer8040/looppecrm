<template>
  <div class="space-y-2 text-xs" data-portal-usage>
    <div>
      <div class="flex justify-between"><span class="text-crm-muted">Calls</span>
        <span class="font-semibold">{{ usage.callsAllowed == null ? `${usage.callsUsed} used · unlimited` : `${usage.callsRemaining} of ${usage.callsAllowed} remaining` }}</span></div>
      <div v-if="usage.callsAllowed" class="h-2 bg-crm-raised rounded-full mt-1 overflow-hidden flex">
        <div class="h-full bg-crm-accent" :style="{ width: `${pct(usage.callsUsed, usage.callsAllowed)}%` }" />
        <div class="h-full bg-crm-accent/40" :style="{ width: `${Math.min(pct(usage.callsOpen, usage.callsAllowed), 100 - pct(usage.callsUsed, usage.callsAllowed))}%` }" />
      </div>
    </div>
    <div v-if="usage.ppmPlanned">
      <div class="flex justify-between"><span class="text-crm-muted">Preventive visits</span><span class="font-semibold">{{ usage.ppmDone }} of {{ usage.ppmPlanned }} done</span></div>
      <div class="h-2 bg-crm-raised rounded-full mt-1 overflow-hidden"><div class="h-full bg-emerald-500" :style="{ width: `${pct(usage.ppmDone, usage.ppmPlanned)}%` }" /></div>
    </div>
  </div>
</template>
<script setup>
defineProps({ usage: { type: Object, required: true } });
const pct = (n, of) => of ? Math.min(100, Math.round(n * 100 / of)) : 0;
</script>
