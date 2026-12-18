<template>
  <div class="min-h-screen bg-slate-50 text-crm-text" data-portal>
    <header class="bg-white border-b border-crm-border">
      <div class="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <NuxtLink to="/portal" class="flex items-center gap-3">
          <img :src="logoUrl" alt="" class="h-9 w-auto object-contain" />
          <span class="text-sm font-semibold text-crm-muted border-l border-crm-border pl-3">Customer Portal</span>
        </NuxtLink>
        <nav v-if="me" class="flex items-center gap-1 text-sm">
          <NuxtLink to="/portal" class="px-3 py-1.5 rounded-lg hover:bg-crm-raised" exact-active-class="bg-crm-raised font-semibold">Home</NuxtLink>
          <NuxtLink to="/portal/tickets" class="px-3 py-1.5 rounded-lg hover:bg-crm-raised" active-class="bg-crm-raised font-semibold">My requests</NuxtLink>
          <NuxtLink to="/portal/contracts" class="px-3 py-1.5 rounded-lg hover:bg-crm-raised" active-class="bg-crm-raised font-semibold">Contracts</NuxtLink>
          <span class="hidden sm:inline text-xs text-crm-muted ml-3">{{ me.name }} · {{ me.customer.name }}</span>
          <button type="button" class="ml-2 px-3 py-1.5 rounded-lg text-crm-muted hover:text-crm-text" data-portal-signout @click="signOut">Sign out</button>
        </nav>
      </div>
    </header>
    <main class="max-w-5xl mx-auto px-4 py-6">
      <slot />
    </main>
  </div>
</template>

<script setup>
import { ref, watch, provide } from 'vue';
const api = usePortalApi(); const route = useRoute();
const me = ref(null);
const logoUrl = '/api/company-logo';
provide('portalMe', me);
// Load the signed-in contact (again after signing in, since the layout stays mounted).
watch(() => route.path, async path => {
  if (import.meta.server || ['/portal/login', '/portal/accept'].includes(path) || !portalToken.get() || me.value) return;
  try { me.value = await api.get('/me'); } catch { /* 401 handled by the client */ }
}, { immediate: true });
function signOut() { portalToken.clear(); me.value = null; navigateTo('/portal/login'); }
</script>
