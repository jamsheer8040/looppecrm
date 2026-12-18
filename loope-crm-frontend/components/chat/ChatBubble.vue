<template>
  <div 
    class="flex w-full mb-4 px-4"
    :class="message.direction === 'OUTBOUND' ? 'justify-end' : 'justify-start'"
  >
    <div 
      class="max-w-[75%] lg:max-w-[60%] flex gap-2"
      :class="message.direction === 'OUTBOUND' ? 'flex-row-reverse' : 'flex-row'"
    >
      <!-- Avatar for Inbound -->
      <div v-if="message.direction === 'INBOUND'" class="mt-auto pb-1">
        <UiAvatar :name="name" size="xs" />
      </div>

      <div class="flex flex-col" :class="message.direction === 'OUTBOUND' ? 'items-end' : 'items-start'">
        <!-- Bubble Content -->
        <div 
          class="px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm"
          :class="[
            message.direction === 'OUTBOUND' 
              ? 'bg-crm-accent text-white rounded-tr-none' 
              : 'bg-white border border-crm-border text-crm-text rounded-tl-none'
          ]"
        >
          {{ message.content }}
        </div>

        <!-- Meta Info -->
        <div class="flex items-center gap-1.5 mt-1.5 px-1">
          <span class="text-[10px] text-crm-muted font-bold tracking-tight uppercase">
            {{ formatTime(message.sentAt) }}
          </span>
          
          <!-- Status Checkmarks (Outbound Only) -->
          <div v-if="message.direction === 'OUTBOUND'" class="flex items-center">
            <template v-if="message.status === 'READ'">
              <CheckCheck class="w-3.5 h-3.5 text-crm-accent" />
            </template>
            <template v-else-if="message.status === 'DELIVERED'">
              <CheckCheck class="w-3.5 h-3.5 text-crm-muted" />
            </template>
            <template v-else-if="message.status === 'FAILED'">
              <AlertCircle class="w-3.5 h-3.5 text-crm-danger" />
            </template>
            <template v-else>
              <Check class="w-3.5 h-3.5 text-crm-muted" />
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Check, CheckCheck, AlertCircle } from 'lucide-vue-next';

const props = defineProps({
  message: {
    type: Object,
    required: true
  },
  name: String
});

const formatTime = (date) => {
  if (!date) return '';
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
</script>
