<template>
  <div v-if="isVisible" class="bg-amber-50 rounded-xl border border-amber-200 p-4 md:p-6 flex flex-col md:flex-row items-center justify-between gap-4">
    <div class="flex items-start gap-4">
      <div class="p-2 bg-amber-100 rounded-lg text-amber-600 mt-1">
        <AlertTriangle class="w-5 h-5" />
      </div>
      <div>
        <h4 class="text-base font-bold text-amber-900">Manager Approval Required</h4>
        <p class="text-sm text-amber-700 mt-1">
          This quote applies a global discount of <span class="font-bold">{{ Number(quote.discountPercent).toFixed(1) }}%</span>, which exceeds the standard 20% limit. Please review the line items and terms before approving.
        </p>
      </div>
    </div>
    
    <div class="flex items-center gap-3 w-full md:w-auto">
      <UiButton variant="secondary" class="flex-1 md:flex-none border-rose-200 text-rose-600 hover:bg-rose-50" @click="showRejectModal = true">
        <template #leading><XCircle class="w-4 h-4" /></template>
        Reject
      </UiButton>
      <UiButton class="flex-1 md:flex-none bg-green-600 hover:bg-green-700 text-white border-transparent" @click="handleApprove" :disabled="loading">
        <template #leading v-if="!loading"><CheckCircle2 class="w-4 h-4" /></template>
        <template #leading v-else><RefreshCw class="w-4 h-4 animate-spin" /></template>
        Approve Quote
      </UiButton>
    </div>

    <!-- Reject Reason Modal -->
    <UiModal v-model="showRejectModal" title="Reject Quote" size="md">
      <div class="space-y-4">
        <p class="text-sm text-crm-text-secondary">Please provide a reason for rejecting this quote. This will be visible to the sales agent who created it.</p>
        <textarea v-model="rejectReason" rows="3" placeholder="Reason for rejection..." class="w-full bg-white border border-crm-border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"></textarea>
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="showRejectModal = false">Cancel</UiButton>
        <UiButton class="bg-rose-600 hover:bg-rose-700 text-white border-transparent" :disabled="!rejectReason.trim() || loading" @click="handleReject">
          <template #leading v-if="loading"><RefreshCw class="w-4 h-4 animate-spin" /></template>
          Confirm Rejection
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script setup>
import { AlertTriangle, CheckCircle2, XCircle, RefreshCw } from 'lucide-vue-next';
import { ref, computed } from 'vue';

const props = defineProps({
  quote: {
    type: Object,
    required: true
  }
});

const emit = defineEmits(['processed']);
const quotesStore = useQuotesStore();
const authStore = useAuthStore();

const isVisible = computed(() => {
  if (!props.quote) return false;
  const isManager = ['ADMIN', 'MANAGER'].includes(authStore.user?.role);
  return isManager && props.quote.status === 'PENDING_APPROVAL';
});

const loading = ref(false);
const showRejectModal = ref(false);
const rejectReason = ref('');

const handleApprove = async () => {
  console.log('[QuoteApprovalBanner] Clicked Approve for quote:', props.quote.id);
  loading.value = true;
  try {
    const result = await quotesStore.approveQuote(props.quote.id);
    console.log('[QuoteApprovalBanner] Approval Success Result:', result);
    emit('processed');
  } catch (err) {
    console.error('[QuoteApprovalBanner] Approval Error:', err);
  } finally {
    loading.value = false;
  }
};

const handleReject = async () => {
  loading.value = true;
  try {
    await quotesStore.rejectQuote(props.quote.id, rejectReason.value);
    showRejectModal.value = false;
    emit('processed');
  } finally {
    loading.value = false;
  }
};
</script>
