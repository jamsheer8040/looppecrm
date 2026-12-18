export default defineNuxtRouteMiddleware(() => {
  const authStore = useAuthStore();
  if (authStore.user?.role !== 'ADMIN') {
    return navigateTo('/dashboard');
  }
});
