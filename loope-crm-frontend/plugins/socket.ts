import { io } from 'socket.io-client';

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const authStore = useAuthStore();
  const uiStore = useUiStore();
  
  let socket: any = null;

  const connect = () => {
    if (!authStore.token) return;

    const socketUrl = config.public.socketUrl;

    socket = io(socketUrl, {
      auth: { token: authStore.token },
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 16000
    });

    socket.on('connect', () => {
      console.log('[Socket] Connected');
    });

    socket.on('notification:new', (data) => {
      uiStore.addNotification(data);
    });

    socket.on('disconnect', (reason) => {
      console.warn('[Socket] Disconnected:', reason);
    });

    socket.on('reconnect_attempt', (attempt) => {
      console.log('[Socket] Reconnecting...', attempt);
    });

    socket.on('reconnect_failed', () => {
      uiStore.addToast({ type: 'danger', message: 'Real-time connection lost' });
    });

    socket.on('reconnect', () => {
      uiStore.addToast({ type: 'success', message: 'Real-time connection restored' });
    });
  };

  // Watch for auth changes to connect/disconnect
  watch(() => authStore.token, (newToken) => {
    if (newToken) {
      connect();
    } else if (socket) {
      socket.disconnect();
      socket = null;
    }
  }, { immediate: true });

  return {
    provide: {
      socket: () => socket
    }
  };
});
