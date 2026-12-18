<template>
  <div class="flex h-[calc(100vh-3.5rem)] bg-crm-bg overflow-hidden border-t border-crm-border">
    <!-- LEFT PANEL: Thread List -->
    <div class="w-[320px] bg-white border-r border-crm-border flex flex-col shrink-0">
      <div class="p-4 border-b border-crm-border bg-crm-raised/30">
        <div class="relative">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted" />
          <input 
            v-model="searchQuery"
            type="text" 
            placeholder="Search conversations..." 
            class="w-full bg-white border border-crm-border rounded-xl pl-9 pr-4 py-2 text-sm focus:ring-2 focus:ring-crm-accent/10 focus:border-crm-accent transition-all"
          />
        </div>
      </div>



      <div class="flex-1 overflow-y-auto scrollbar-thin">
        <div v-if="chatStore.loadingThreads" class="p-4 space-y-3">
          <UiSkeleton v-for="i in 6" :key="i" width="100%" height="60px" />
        </div>
        <div v-else-if="!filteredThreads.length" class="p-8 text-center">
           <MessageCircle class="w-12 h-12 text-crm-raised mx-auto mb-2" />
           <p class="text-xs text-crm-muted font-bold uppercase tracking-tight">No conversations found</p>
        </div>
        <template v-else>
          <ChatThreadItem 
            v-for="thread in filteredThreads" 
            :key="thread.id" 
            :thread="thread"
            :is-active="chatStore.currentThreadId === thread.id"
            @select="handleThreadSelect"
          />
        </template>
      </div>
    </div>

    <!-- RIGHT PANEL: Conversation -->
    <div class="flex-1 flex flex-col relative bg-[#F4F6FA] dark:bg-slate-900">
      <template v-if="chatStore.currentThread">
        <!-- Header -->
        <ChatHeader :thread="chatStore.currentThread" />

        <!-- Message List -->
        <div 
          ref="messageContainer"
          class="flex-1 overflow-y-auto p-4 flex flex-col scroll-smooth scrollbar-thin"
          @scroll="handleScroll"
        >
          <div v-if="chatStore.loadingMessages && !messages.length" class="flex-1 flex items-center justify-center">
             <RefreshCw class="w-8 h-8 text-crm-accent animate-spin" />
          </div>
          
          <template v-else>
            <!-- Load More Trigger -->
            <div v-if="chatStore.hasMoreMessages" class="py-4 flex justify-center">
               <UiButton variant="ghost" size="xs" :loading="chatStore.loadingMessages" @click="loadMore">
                 Load older messages
               </UiButton>
            </div>

            <!-- Grouped Messages -->
            <div v-for="(group, date) in groupedMessages" :key="date" class="space-y-1">
               <!-- Date Divider -->
               <div class="flex justify-center my-6">
                 <span class="px-3 py-1 bg-white border border-crm-border rounded-full text-[10px] font-black uppercase tracking-widest text-crm-muted shadow-sm">
                   {{ date }}
                 </span>
               </div>

               <ChatBubble 
                v-for="msg in group" 
                :key="msg.id" 
                :message="msg" 
                :name="chatStore.currentThread.lead?.firstName"
               />
            </div>
          </template>
        </div>

        <!-- Footer / Input -->
        <ChatInputBar 
          :loading="chatStore.sending" 
          @send="handleSend"
        />
      </template>

      <!-- Empty State -->
      <div v-else class="flex-1 flex flex-col items-center justify-center text-center p-12">
        <div class="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mb-6">
           <MessageCircle class="w-10 h-10 text-crm-accent" />
        </div>
        <h2 class="text-xl font-bold text-crm-text mb-2">WhatsApp Omnichannel</h2>
        <p class="text-crm-text-secondary max-w-sm">
          Select a lead conversation from the left to start messaging. 
          All chats are synchronized with WhatsApp Business API.
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Search, MessageCircle, RefreshCw } from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth',
  layout: 'default'
});

const chatStore = useChatStore();
const authStore = useAuthStore();
const searchQuery = ref('');
const messageContainer = ref(null);
const shouldScrollToBottom = ref(true);

const filteredThreads = computed(() => {
  if (!searchQuery.value) return chatStore.threads;
  const q = searchQuery.value.toLowerCase();
  return chatStore.threads.filter(t => 
    t.phone?.includes(q) || 
    t.lead?.firstName?.toLowerCase().includes(q) || 
    t.lead?.lastName?.toLowerCase().includes(q)
  );
});

// Group messages by date
const groupedMessages = computed(() => {
  const groups = {};
  chatStore.messages.forEach(msg => {
    const dateStr = formatDateLabel(msg.sentAt);
    if (!groups[dateStr]) groups[dateStr] = [];
    groups[dateStr].push(msg);
  });
  return groups;
});

onMounted(() => {
  loadThreads();
  chatStore.fetchUnreadCount();
});

const loadThreads = () => {
  chatStore.fetchThreads();
};


const handleThreadSelect = async (id) => {
  shouldScrollToBottom.value = true;
  await chatStore.fetchMessages(id);
  chatStore.markAsRead(id);
  scrollToBottom();
};

const handleSend = async (text) => {
  shouldScrollToBottom.value = true;
  await chatStore.sendMessage(text);
  scrollToBottom();
};

const loadMore = async () => {
  if (!chatStore.messages.length) return;
  const firstMsgId = chatStore.messages[0].id;
  const scrollHeightBefore = messageContainer.value.scrollHeight;
  
  await chatStore.fetchMessages(chatStore.currentThreadId, firstMsgId);
  
  // Maintain scroll position after prepending messages
  nextTick(() => {
    if (messageContainer.value) {
      messageContainer.value.scrollTop = messageContainer.value.scrollHeight - scrollHeightBefore;
    }
  });
};

const handleScroll = () => {
  if (!messageContainer.value) return;
  const { scrollTop, scrollHeight, clientHeight } = messageContainer.value;
  // If user scrolls up, stop auto-scrolling
  shouldScrollToBottom.value = scrollHeight - scrollTop - clientHeight < 100;
};

const scrollToBottom = () => {
  nextTick(() => {
    if (messageContainer.value && shouldScrollToBottom.value) {
      messageContainer.value.scrollTop = messageContainer.value.scrollHeight;
    }
  });
};

const formatDateLabel = (date) => {
  const d = new Date(date);
  const now = new Date();
  
  if (d.toDateString() === now.toDateString()) return 'Today';
  
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  
  return d.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
};

// Auto scroll on new messages
watch(() => chatStore.messages.length, () => {
  if (shouldScrollToBottom.value) {
    scrollToBottom();
  }
});
</script>

<style scoped>
.scrollbar-thin::-webkit-scrollbar {
  width: 4px;
}
.scrollbar-thin::-webkit-scrollbar-thumb {
  background: #E2E8F0;
  border-radius: 10px;
}
</style>
