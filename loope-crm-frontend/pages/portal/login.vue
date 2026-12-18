<template>
  <div class="max-w-sm mx-auto mt-10 bg-white border border-crm-border rounded-2xl p-6 space-y-4" data-portal-login>
    <div>
      <h1 class="text-xl font-bold text-crm-text">Sign in</h1>
      <p class="text-sm text-crm-muted mt-1">Track your service requests and maintenance contracts.</p>
    </div>
    <form class="space-y-3" @submit.prevent="signIn">
      <UiInput v-model="email" type="email" label="Email" autocomplete="username" />
      <UiInput v-model="password" type="password" label="Password" autocomplete="current-password" />
      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
      <UiButton class="w-full" :loading="busy">Sign in</UiButton>
    </form>
    <p class="text-xs text-crm-muted">Forgot your password or need access? Contact your account manager for a new link.</p>
  </div>
</template>

<script setup>
import { ref } from 'vue';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi();
const email = ref(''); const password = ref(''); const busy = ref(false); const error = ref('');
async function signIn() {
  error.value = ''; busy.value = true;
  try { const s = await api.post('/auth/login', { email: email.value, password: password.value }); portalToken.set(s.token); navigateTo('/portal'); }
  catch (err) { error.value = err.data?.message || 'Could not sign in'; }
  finally { busy.value = false; }
}
</script>
