export default defineNuxtRouteMiddleware((to) => {
  const authStore = useAuthStore();

  // Allow auth routes
  if (to.path.startsWith('/auth/')) {
    return;
  }

  // Check auth
  if (!authStore.isAuthenticated) {
    return navigateTo('/auth/login');
  }
});
