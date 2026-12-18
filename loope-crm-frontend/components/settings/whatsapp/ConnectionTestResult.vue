<template>
  <div v-if="result" class="animate-in fade-in slide-in-from-top-4 duration-300">
    <UiCard :class="['p-6 border-l-4', result.success ? 'border-l-emerald-500 bg-emerald-50/10' : 'border-l-rose-500 bg-rose-50/10']">
      <div class="flex items-start gap-4">
        <div :class="['w-10 h-10 rounded-full flex items-center justify-center shrink-0', result.success ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600']">
          <component :is="result.success ? CheckCircle2 : XCircle" class="w-6 h-6" />
        </div>
        
        <div class="flex-1 min-w-0">
          <h4 :class="['text-lg font-bold', result.success ? 'text-emerald-900' : 'text-rose-900']">
            {{ result.success ? 'Connection Successful' : 'Connection Failed' }}
          </h4>
          
          <div v-if="result.success && result.details" class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="p-3 bg-white border border-crm-border rounded-xl">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-1">Phone Number</p>
              <p class="text-sm font-semibold text-crm-text">{{ result.details.phoneNumber }}</p>
            </div>
            <div class="p-3 bg-white border border-crm-border rounded-xl">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-1">Business Name</p>
              <p class="text-sm font-semibold text-crm-text">{{ result.details.verifiedName || 'Meta Business App' }}</p>
            </div>
            <div class="p-3 bg-white border border-crm-border rounded-xl">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-1">Response Time</p>
              <p class="text-sm font-semibold text-crm-text">{{ result.details.responseTime }}</p>
            </div>
            <div class="p-3 bg-white border border-crm-border rounded-xl">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-1">Graph API Version</p>
              <p class="text-sm font-semibold text-crm-text">v19.0</p>
            </div>
          </div>

          <div v-if="!result.success && result.error" class="mt-4 p-4 bg-white border border-rose-100 rounded-xl">
            <div class="flex items-center gap-2 mb-2">
              <span class="px-2 py-0.5 bg-rose-50 text-rose-600 text-[10px] font-bold rounded uppercase">Error Code: {{ result.error.code || 'UNKNOWN' }}</span>
            </div>
            <p class="text-xs text-rose-800 leading-relaxed">{{ result.error.message || 'An unexpected error occurred while connecting to Meta Graph API.' }}</p>
            
            <div class="mt-4 space-y-2">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Troubleshooting Tips:</p>
              <ul class="text-[10px] text-crm-muted space-y-1 list-disc list-inside">
                <li>Check your Access Token is not expired or revoked.</li>
                <li>Verify Phone Number ID matches your Meta account.</li>
                <li>Ensure your Meta App is in "Live" mode (not Development).</li>
                <li>Confirm token has <code class="bg-crm-raised px-1 rounded text-rose-600">whatsapp_business_messaging</code> permission.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </UiCard>
  </div>
</template>

<script setup>
import { CheckCircle2, XCircle } from 'lucide-vue-next';

defineProps({
  result: Object
});
</script>
