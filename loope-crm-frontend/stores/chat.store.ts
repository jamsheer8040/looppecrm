import { defineStore } from 'pinia';

export const useChatStore = defineStore('chat', () => {
  const api = useApi();
  const socket = useNuxtApp().$socket();

  const threads = ref([]);
  const currentThreadId = ref(null);
  const messages = ref([]);
  const loadingThreads = ref(false);
  const loadingMessages = ref(false);
  const sending = ref(false);
  const hasMoreMessages = ref(true);

  const currentThread = computed(() => {
    return threads.value.find(t => t.id === currentThreadId.value) || null;
  });

  const fetchThreads = async (params = {}) => {
    loadingThreads.value = true;
    try {
      const response = await api.get('/chat/threads', params);
      threads.value = response.data || response || [];
    } catch (err) {
      console.error('Fetch Threads Error:', err);
    } finally {
      loadingThreads.value = false;
    }
  };

  const fetchMessages = async (threadId, before = null) => {
    if (!before) {
      loadingMessages.value = true;
      messages.value = [];
    }
    
    try {
      const params = { limit: 50 };
      if (before) params.before = before;

      const response = await api.get(`/chat/threads/${threadId}`, params);
      const threadData = response.data || response;
      const newMessages = threadData.messages || [];

      if (newMessages.length < 50) {
        hasMoreMessages.value = false;
      } else {
        hasMoreMessages.value = true;
      }

      if (before) {
        messages.value = [...newMessages, ...messages.value];
      } else {
        messages.value = newMessages;
        currentThreadId.value = threadId;
      }
      
      return newMessages;
    } catch (err) {
      console.error('Fetch Messages Error:', err);
    } finally {
      loadingMessages.value = false;
    }
  };

  const sendMessage = async (text) => {
    if (!currentThreadId.value || !text.trim()) return;
    
    sending.value = true;
    try {
      const response = await api.post(`/chat/threads/${currentThreadId.value}/messages`, { text });
      const newMessage = response.data || response;
      // Socket will also handle this, but adding locally for speed
      if (!messages.value.some(m => m.id === newMessage.id)) {
        messages.value.push(newMessage);
      }
      // Update thread preview
      updateThreadPreview(currentThreadId.value, newMessage);
      return newMessage;
    } catch (err) {
      console.error('Send Message Error:', err);
    } finally {
      sending.value = false;
    }
  };

  const markAsRead = async (threadId) => {
    try {
      await api.patch(`/chat/threads/${threadId}/read`);
      const thread = threads.value.find(t => t.id === threadId);
      if (thread) {
        // Find unread inbox messages and mark read locally
        // Wait, the backend does this. We just need to update the unread count in ui store.
        fetchUnreadCount();
      }
    } catch (err) {
      console.error('Mark as read error:', err);
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const response = await api.get('/chat/unread-count');
      const ui = useUiStore();
      ui.unreadChatCount = (response.data || response).unreadCount || 0;
    } catch (err) {
      console.error('Fetch unread count error:', err);
    }
  };

  const updateThreadPreview = (threadId, message) => {
    const index = threads.value.findIndex(t => t.id === threadId);
    if (index !== -1) {
      const thread = threads.value.splice(index, 1)[0];
      thread.messages = [message];
      thread.lastMessageAt = message.createdAt;
      threads.value.unshift(thread);
    } else {
      // If thread not in list, fetch all to be sure
      fetchThreads();
    }
  };

  // Socket Listeners
  if (socket) {
    socket.on('chat:message_received', (payload) => {
      const { threadId, message } = payload;
      if (currentThreadId.value === threadId) {
        if (!messages.value.some(m => m.id === message.id)) {
          messages.value.push(message);
        }
        markAsRead(threadId); // Mark read if active
      }
      updateThreadPreview(threadId, message);
      fetchUnreadCount();
    });

    socket.on('chat:message_sent', (payload) => {
      const { threadId, message } = payload;
      if (currentThreadId.value === threadId) {
        const index = messages.value.findIndex(m => m.id === message.id);
        if (index === -1) {
          messages.value.push(message);
        } else {
          messages.value[index] = { ...messages.value[index], ...message };
        }
      }
      updateThreadPreview(threadId, message);
    });

    socket.on('chat:message_status_updated', (payload) => {
      const { threadId, messageId, status } = payload;
      if (currentThreadId.value === threadId) {
        const msg = messages.value.find(m => m.id === messageId);
        if (msg) msg.status = status;
      }
    });

    socket.on('chat:new_thread', () => {
      fetchThreads();
      fetchUnreadCount();
    });
  }

  return {
    threads,
    currentThreadId,
    currentThread,
    messages,
    loadingThreads,
    loadingMessages,
    sending,
    hasMoreMessages,
    fetchThreads,
    fetchMessages,
    sendMessage,
    markAsRead,
    fetchUnreadCount
  };
});
