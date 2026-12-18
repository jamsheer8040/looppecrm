<template>
  <div class="bg-white border border-crm-border rounded-xl shadow-sm overflow-hidden">
    <div class="px-5 py-4 border-b border-crm-border flex items-center justify-between">
      <h3 class="text-sm font-semibold text-crm-text">Recent Webhook Events</h3>
      <button 
        @click="fetchLog" 
        class="text-crm-muted hover:text-crm-accent transition-colors p-1 rounded-lg hover:bg-crm-raised"
        :disabled="loading"
      >
        <RefreshCw :class="['w-4 h-4', loading ? 'animate-spin' : '']" />
      </button>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full text-left border-collapse">
        <thead class="bg-crm-raised/50 border-b border-crm-border">
          <tr>
            <th class="px-5 py-3 text-[10px] font-bold text-crm-muted uppercase tracking-widest">Time</th>
            <th class="px-5 py-3 text-[10px] font-bold text-crm-muted uppercase tracking-widest">Direction</th>
            <th class="px-5 py-3 text-[10px] font-bold text-crm-muted uppercase tracking-widest">Phone / Lead</th>
            <th class="px-5 py-3 text-[10px] font-bold text-crm-muted uppercase tracking-widest">Type</th>
            <th class="px-5 py-3 text-[10px] font-bold text-crm-muted uppercase tracking-widest">Preview</th>
            <th class="px-5 py-3 text-[10px] font-bold text-crm-muted uppercase tracking-widest">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-crm-border/50">
          <tr v-if="logs.length === 0" class="h-32">
            <td colspan="6" class="px-5 py-10 text-center">
              <div class="flex flex-col items-center gap-2 text-crm-muted">
                <BellOff class="w-8 h-8 opacity-20" />
                <p class="text-xs font-medium">No webhook events yet</p>
                <p class="text-[10px]">Events appear here once messages are sent or received.</p>
              </div>
            </td>
          </tr>
          <tr 
            v-for="log in logs" 
            :key="log.id"
            :class="[
              'hover:bg-crm-raised/20 transition-colors',
              log.direction === 'INBOUND' ? 'border-l-4 border-l-blue-400' : 'border-l-4 border-l-indigo-400'
            ]"
          >
            <td class="px-5 py-3 whitespace-nowrap">
              <span class="text-[10px] font-medium text-crm-muted">{{ formatTime(log.time) }}</span>
            </td>
            <td class="px-5 py-3">
              <span 
                :class="[
                  'px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider',
                  log.direction === 'INBOUND' ? 'bg-blue-50 text-blue-600' : 'bg-indigo-50 text-indigo-600'
                ]"
              >
                {{ log.direction }}
              </span>
            </td>
            <td class="px-5 py-3">
              <div class="flex flex-col">
                <span class="text-xs font-bold text-crm-text">{{ log.leadName }}</span>
                <span class="text-[10px] text-crm-muted font-mono">{{ log.phone }}</span>
              </div>
            </td>
            <td class="px-5 py-3">
              <span class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">{{ log.type }}</span>
            </td>
            <td class="px-5 py-3 max-w-[200px]">
              <p class="text-xs text-crm-text truncate">{{ log.messagePreview }}</p>
            </td>
            <td class="px-5 py-3">
              <span 
                :class="[
                  'inline-flex items-center gap-1.5 text-[10px] font-bold',
                  log.status === 'READ' ? 'text-emerald-500' : 
                  log.status === 'FAILED' ? 'text-rose-500' : 'text-slate-400'
                ]"
              >
                <span :class="['w-1.5 h-1.5 rounded-full', log.status === 'READ' ? 'bg-emerald-500' : log.status === 'FAILED' ? 'bg-rose-500' : 'bg-slate-400']"></span>
                {{ log.status }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup>
import { RefreshCw, BellOff } from 'lucide-vue-next';
import { useIntervalFn } from '@vueuse/core';

const props = defineProps({
  logs: { type: Array, default: () => [] }
});

const emit = defineEmits(['refresh']);
const loading = ref(false);

const fetchLog = async () => {
  loading.value = true;
  emit('refresh');
  setTimeout(() => { loading.value = false; }, 1000);
};

// Auto-refresh every 30 seconds
useIntervalFn(() => {
  emit('refresh');
}, 30000);

const formatTime = (date) => {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  }).format(new Date(date));
};
</script>
