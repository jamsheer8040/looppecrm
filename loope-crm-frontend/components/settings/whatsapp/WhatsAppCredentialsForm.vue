<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <h3 class="text-lg font-bold text-crm-text">Meta WhatsApp Cloud API</h3>
      <div v-if="connectionStatus.isConfigured" class="flex items-center gap-2">
        <div :class="['w-2.5 h-2.5 rounded-full', connectionStatus.connected ? 'bg-emerald-500' : 'bg-rose-500 animate-pulse']"></div>
        <span :class="['text-xs font-bold uppercase tracking-wider', connectionStatus.connected ? 'text-emerald-600' : 'text-rose-600']">
          {{ connectionStatus.connected ? 'Active' : 'Connection Error' }}
        </span>
      </div>
    </div>

    <!-- Info Banner -->
    <div v-if="showInfo" class="flex items-start gap-3 bg-indigo-50 border border-indigo-100 rounded-xl p-4">
      <Info class="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
      <div class="flex-1">
        <p class="text-xs text-indigo-900 leading-relaxed font-medium">
          These credentials are from your Meta for Developers dashboard. Changes take effect immediately and will restart the WhatsApp connection.
        </p>
      </div>
      <button @click="showInfo = false" class="text-indigo-400 hover:text-indigo-600">
        <X class="w-4 h-4" />
      </button>
    </div>

    <form @submit.prevent="handleSubmit" class="space-y-4">
      <UiCard class="p-6">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- Phone Number ID -->
          <div class="space-y-2">
            <label class="text-sm font-bold text-crm-text">Phone Number ID</label>
            <div class="relative">
              <input 
                :type="reveal.phoneId ? 'text' : 'password'" 
                v-model="form.phoneNumberId" 
                class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-crm-accent outline-none"
                placeholder="•••••••••••••••"
                required
              />
              <button 
                type="button" 
                @click="reveal.phoneId = !reveal.phoneId"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted hover:text-crm-text"
              >
                <component :is="reveal.phoneId ? EyeOff : Eye" class="w-4 h-4" />
              </button>
            </div>
            <p class="text-[10px] text-crm-muted">Found in Meta for Developers → Your App → WhatsApp → API Setup</p>
          </div>

          <!-- WABA ID -->
          <div class="space-y-2">
            <label class="text-sm font-bold text-crm-text">Business Account ID (WABA ID)</label>
            <div class="relative">
              <input 
                :type="reveal.wabaId ? 'text' : 'password'" 
                v-model="form.wabaId" 
                class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-crm-accent outline-none"
                placeholder="•••••••••••••••"
                required
              />
              <button 
                type="button" 
                @click="reveal.wabaId = !reveal.wabaId"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted hover:text-crm-text"
              >
                <component :is="reveal.wabaId ? EyeOff : Eye" class="w-4 h-4" />
              </button>
            </div>
            <p class="text-[10px] text-crm-muted">Found in Meta Business Manager → Business Settings → WhatsApp Accounts</p>
          </div>

          <!-- Access Token -->
          <div class="md:col-span-2 space-y-2">
            <label class="text-sm font-bold text-crm-text">Permanent Access Token</label>
            <div class="relative">
              <textarea 
                :type="reveal.token ? 'text' : 'password'" 
                v-model="form.accessToken" 
                rows="3"
                class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-crm-accent outline-none resize-none"
                placeholder="•••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••••"
                required
              ></textarea>
              <button 
                type="button" 
                @click="reveal.token = !reveal.token"
                class="absolute right-3 top-4 text-crm-muted hover:text-crm-text"
              >
                <component :is="reveal.token ? EyeOff : Eye" class="w-4 h-4" />
              </button>
            </div>
            <div class="flex items-center gap-1.5 p-2 bg-rose-50 border border-rose-100 rounded-lg max-w-fit">
              <AlertTriangle class="w-3.5 h-3.5 text-rose-600" />
              <p class="text-[10px] font-bold text-rose-700">Never share this token. It grants full API access.</p>
            </div>
            <p class="text-[10px] text-crm-muted">Generate a permanent token from Meta Business Manager → System Users</p>
          </div>

          <!-- Verify Token -->
          <div class="space-y-2">
            <label class="text-sm font-bold text-crm-text">Webhook Verify Token</label>
            <div class="flex gap-2">
              <input 
                type="text" 
                v-model="form.verifyToken" 
                class="flex-1 bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-crm-accent outline-none font-mono"
                placeholder="Enter secret string"
                required
              />
              <UiButton type="button" variant="secondary" size="sm" @click="generateVerifyToken">
                <RefreshCw class="w-4 h-4" />
              </UiButton>
            </div>
            <p class="text-[10px] text-crm-muted">A secret string you define — must match what you enter in Meta webhook config</p>
          </div>

          <!-- API Version -->
          <div class="space-y-2">
            <label class="text-sm font-bold text-crm-text">Graph API Version</label>
            <select 
              v-model="form.apiVersion" 
              class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-crm-accent outline-none"
            >
              <option v-for="v in ['v17.0', 'v18.0', 'v19.0', 'v20.0']" :key="v" :value="v">{{ v }}</option>
            </select>
          </div>
        </div>

        <div class="mt-8 flex justify-end">
          <UiButton type="submit" :loading="configStore.loading">
            Save Credentials
          </UiButton>
        </div>
      </UiCard>
    </form>

    <!-- Danger Zone -->
    <div class="mt-8 border border-rose-100 rounded-2xl overflow-hidden">
      <div class="bg-rose-50/50 p-6 border-b border-rose-100 flex items-center justify-between">
        <div>
          <h4 class="text-sm font-bold text-rose-900">Disconnect WhatsApp</h4>
          <p class="text-xs text-rose-700 mt-1">Removes all credentials and stops all WhatsApp messaging and webhook processing.</p>
        </div>
        <UiButton variant="danger" size="sm" @click="showDisconnect = true">
          Disconnect
        </UiButton>
      </div>
    </div>

    <!-- Disconnect Modal -->
    <SettingsWhatsappDisconnectWhatsAppModal v-model="showDisconnect" />
  </div>
</template>

<script setup>
import { Info, X, Eye, EyeOff, AlertTriangle, RefreshCw } from 'lucide-vue-next';

const configStore = useWhatsAppConfigStore();
const { connectionStatus } = storeToRefs(configStore);

const showInfo = ref(true);
const showDisconnect = ref(false);
const reveal = ref({ phoneId: false, wabaId: false, token: false });

const form = ref({
  phoneNumberId: '',
  wabaId: '',
  accessToken: '',
  verifyToken: '',
  apiVersion: 'v19.0'
});

const generateVerifyToken = () => {
  form.value.verifyToken = crypto.randomUUID().replace(/-/g, '').substring(0, 16);
};

const handleSubmit = async () => {
  try {
    await configStore.saveCredentials(form.value);
    // Connection test is auto-triggered by page
  } catch (err) {
    console.error('Save failed', err);
  }
};

onMounted(async () => {
  // We could fetch existing partial credentials here if the backend supports it
  // For now, we'll keep it as a clean entry form
});
</script>
