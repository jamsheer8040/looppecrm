import { defineStore } from 'pinia';

interface Notification {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  referenceType?: string;
  referenceId?: string;
}

interface Toast {
  id: number;
  type: string;
  message: string;
}

interface ToastPayload {
  type?: string;
  message?: string;
  duration?: number;
}

export const useUiStore = defineStore('ui', () => {
  const notifications = ref<Notification[]>([]);
  const unreadNotificationCount = ref(0);
  const unreadChatCount = ref(0);
  const toasts = ref<Toast[]>([]);
  const sidebarOpen = ref(true);
  const isNotificationsOpen = ref(false);
  const notificationsLoading = ref(false);

  const api = useApi();

  const addToast = (payload: ToastPayload) => {
    const id = Date.now();
    const type = payload.type || 'info';
    const message = payload.message || '';
    const duration = payload.duration || 3000;

    toasts.value.push({ id, type, message });

    setTimeout(() => {
      removeToast(id);
    }, duration);
  };

  const removeToast = (id: number) => {
    toasts.value = toasts.value.filter(t => t.id !== id);
  };

  const fetchNotifications = async () => {
    notificationsLoading.value = true;
    try {
      const res = await api.get('/notifications', {});
      notifications.value = res.notifications || res.data?.notifications || [];
      await fetchUnreadCount();
    } catch (err) {
      console.error('Failed to fetch notifications:', err);
    } finally {
      notificationsLoading.value = false;
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const res = await api.get('/notifications/unread-count', {});
      unreadNotificationCount.value = res.unreadCount || res.data?.unreadCount || 0;
    } catch (err) {
      console.error('Failed to fetch unread count:', err);
    }
  };

  const addNotification = (n: any) => {
    notifications.value.unshift(n);
    unreadNotificationCount.value++;
    
    // Auto-toast for background notifications
    addToast({
      type: 'info',
      message: n.message || 'New notification',
      duration: 5000
    });
  };

  const markAsRead = async (id: number) => {
    try {
      await api.patch(`/notifications/${id}/read`, {});
      const n = notifications.value.find(notif => notif.id === id);
      if (n && !n.isRead) {
        n.isRead = true;
        unreadNotificationCount.value = Math.max(0, unreadNotificationCount.value - 1);
      }
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all', {});
      notifications.value.forEach(n => n.isRead = true);
      unreadNotificationCount.value = 0;
    } catch (err) {
      console.error('Failed to mark all as read:', err);
    }
  };

  return {
    notifications,
    unreadNotificationCount,
    unreadChatCount,
    toasts,
    sidebarOpen,
    isNotificationsOpen,
    notificationsLoading,
    addToast,
    removeToast,
    fetchNotifications,
    addNotification,
    markAsRead,
    markAllRead
  };
});
