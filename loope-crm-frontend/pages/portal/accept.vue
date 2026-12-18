<template>
  <div class="max-w-sm mx-auto mt-10 bg-white border border-crm-border rounded-2xl p-6 space-y-4" data-portal-accept>
    <p v-if="loading" class="text-sm text-crm-muted">Checking your link…</p>
    <p v-else-if="linkError" role="alert" class="text-sm text-crm-danger">{{ linkError }}</p>
    <template v-else>
      <div>
        <h1 class="text-xl font-bold text-crm-text">{{ info.setup ? 'Welcome' : 'Reset your password' }}, {{ info.name }}</h1>
        <p class="text-sm text-crm-muted mt-1">{{ info.customer }} · {{ info.email }}</p>
      </div>
      <form class="space-y-3" @submit.prevent="save">
        <UiInput v-model="password" type="password" label="Choose a password" autocomplete="new-password" />
        <UiInput v-model="confirm" type="password" label="Repeat the password" autocomplete="new-password" />
        <p class="text-xs text-crm-muted">At least 10 characters, with letters and a number.</p>
        <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
        <UiButton class="w-full" :loading="busy">Set password and sign in</UiButton>
      </form>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi(); const route = useRoute();
const info = ref(null); const loading = ref(true); const linkError = ref('');
const password = ref(''); const confirm = ref(''); const busy = ref(false); const error = ref('');
const token = String(route.query.token || '');
onMounted(async () => {
  try { info.value = await api.get('/auth/invite', { token }); }
  catch (err) { linkError.value = err.data?.message || 'This link is not valid.'; }
  finally { loading.value = false; }
});
async function save() {
  error.value = '';
  if (password.value !== confirm.value) { error.value = 'The passwords do not match'; return; }
  busy.value = true;
  try { const s = await api.post('/auth/accept', { token, password: password.value }); portalToken.set(s.token); navigateTo('/portal'); }
  catch (err) { error.value = err.data?.message || 'Could not set the password'; }
  finally { busy.value = false; }
}
</script>
