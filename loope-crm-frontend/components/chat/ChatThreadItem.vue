<template>
  <div 
    class="flex items-center gap-3 p-4 border-l-[3px] cursor-pointer transition-all hover:bg-crm-raised/50"
    :class="[
      isActive ? 'bg-indigo-50/50 border-l-crm-accent' : 'border-l-transparent'
    ]"
    @click="$emit('select', thread.id)"
  >
    <div class="relative shrink-0">
      <UiAvatar :name="displayName" size="md" />
      <span v-if="unreadCount > 0" class="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center bg-crm-accent text-white text-[10px] font-black rounded-full border-2 border-white">
        {{ unreadCount }}
      </span>
    </div>

    <div class="flex-1 min-w-0">
      <div class="flex items-center justify-between gap-2 mb-0.5">
        <div class="flex flex-col">
          <h4 class="text-sm font-bold text-crm-text truncate">{{ displayName }}</h4>
        </div>

        <span class="text-[10px] text-crm-muted whitespace-nowrap">{{ formatTime(thread.lastMessageAt) }}</span>
      </div>
      <p class="text-xs text-crm-muted truncate leading-tight">
        <span v-if="latestMessage?.direction === 'OUTBOUND'" class="text-crm-accent font-medium mr-1">You:</span>
        {{ latestMessage?.content || 'No messages yet' }}
      </p>
    </div>
  </div>
</template>

<script setup>
const auth = useAuthStore();
const props = defineProps({
  thread: {
    type: Object,
    required: true
  },
  isActive: Boolean
});

defineEmits(['select']);

const displayName = computed(() => {
  if (props.thread.lead) {
    return `${props.thread.lead.firstName} ${props.thread.lead.lastName}`;
  }
  return props.thread.phone || 'Unknown';
});

const latestMessage = computed(() => {
  return props.thread.messages?.[0] || null;
});

const unreadCount = computed(() => {
  // Simplification: the backend doesn't return unread per thread yet in getThreads
  // But we could add it. For now, we'll assume unread if status !== READ and direction === INBOUND
  // Note: threads from getThreads only have the latest message, so this is just a hint.
  return (latestMessage.value?.direction === 'INBOUND' && latestMessage.value?.status !== 'READ') ? 1 : 0;
});

const formatTime = (date) => {
  if (!date) return '';
  const d = new Date(date);
  const now = new Date();
  
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  
  // If yesterday
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  
  // If this week
  if (now.getTime() - d.getTime() < 7 * 24 * 60 * 60 * 1000) {
    return d.toLocaleDateString([], { weekday: 'short' });
  }
  
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
</script>
