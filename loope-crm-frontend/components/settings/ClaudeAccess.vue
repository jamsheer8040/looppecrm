<template>
  <div class="space-y-6 pt-6" data-claude-access>
    <div class="flex items-center gap-2 pb-2 border-b border-crm-border">
      <Sparkles class="w-4 h-4 text-crm-accent" aria-hidden="true" />
      <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider">Claude Access</h3>
    </div>

    <p class="text-sm text-crm-text-secondary">
      Connect Claude (web, desktop or phone) to ask questions about your CRM data. Access is <strong>read-only</strong>:
      Claude sees only what your account can see and cannot change anything.
    </p>

    <div v-if="loading" class="space-y-2"><UiSkeleton class="h-4 w-2/3" /><UiSkeleton class="h-10 w-full" /></div>
    <p v-else-if="error" class="text-sm text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>
    <template v-else>
      <div v-if="connectorUrl" class="rounded-xl bg-crm-raised/60 p-4 space-y-2">
        <p class="text-xs font-bold text-crm-muted uppercase tracking-wider">Connector address</p>
        <div class="flex items-center gap-2">
          <code class="flex-1 min-w-0 break-all text-sm text-crm-text bg-white border border-crm-border rounded-lg px-3 py-2" data-connector-url>{{ connectorUrl }}</code>
          <UiButton variant="secondary" size="sm" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</UiButton>
        </div>
        <p class="text-xs text-crm-text-secondary">In Claude, open <strong>Settings → Connectors → Add custom connector</strong>, paste this address, then sign in with your CRM account when asked.</p>
      </div>
      <p v-else class="text-sm text-crm-warning">The connector address is not set up on the server yet (PUBLIC_API_ORIGIN). Ask your administrator.</p>

      <div>
        <p class="text-xs font-bold text-crm-muted uppercase tracking-wider mb-2">Your connections</p>
        <p v-if="!connections.length" class="text-sm text-crm-muted">Claude is not connected to your account.</p>
        <ul v-else class="divide-y divide-crm-border border border-crm-border rounded-xl">
          <li v-for="item in connections" :key="item.id" class="flex items-center justify-between gap-3 px-4 py-3" data-claude-connection>
            <div class="min-w-0">
              <p class="text-sm font-semibold text-crm-text truncate">{{ item.clientName }}</p>
              <p class="text-xs text-crm-muted">Connected {{ formatDate(item.createdAt) }} · Last used {{ item.lastUsedAt ? formatDate(item.lastUsedAt) : 'not yet' }} · Read-only</p>
            </div>
            <UiButton variant="ghost" size="sm" class="text-rose-600 hover:bg-rose-50 shrink-0" :loading="removing === item.id" @click="disconnect(item)">Disconnect</UiButton>
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { Sparkles } from 'lucide-vue-next';

const api = useApi();
const toast = useToast();
const loading = ref(true);
const error = ref('');
const connectorUrl = ref(null);
const connections = ref([]);
const removing = ref(null);
const copied = ref(false);

const formatDate = d => new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function load() {
  loading.value = true; error.value = '';
  try {
    const response = await api.get('/claude-access');
    const data = response.data || response;
    connectorUrl.value = data.connectorUrl;
    connections.value = data.connections || [];
  } catch (err) {
    error.value = err.data?.message || 'Could not load Claude connections.';
  } finally {
    loading.value = false;
  }
}

async function copy() {
  try {
    await navigator.clipboard.writeText(connectorUrl.value);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
  } catch {
    toast.showError('Copy failed. Select the address and copy it manually.');
  }
}

async function disconnect(item) {
  removing.value = item.id;
  try {
    await api.del(`/claude-access/${item.id}`);
    connections.value = connections.value.filter(c => c.id !== item.id);
    toast.showSuccess('Claude disconnected');
  } catch (err) {
    toast.showError(err.data?.message || 'Could not disconnect Claude');
  } finally {
    removing.value = null;
  }
}

onMounted(load);
</script>
