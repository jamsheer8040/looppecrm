// Customer portal pages need a portal session (not a staff session).
export default defineNuxtRouteMiddleware(to => {
  if (import.meta.server) return;
  if (['/portal/login', '/portal/accept'].includes(to.path)) return;
  if (!portalToken.get()) return navigateTo('/portal/login');
});
