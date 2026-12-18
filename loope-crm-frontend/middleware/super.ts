export default defineNuxtRouteMiddleware(() => {
  const auth = useAuthStore()
  if (!auth.isSuperAdmin) return navigateTo('/dashboard')
})
