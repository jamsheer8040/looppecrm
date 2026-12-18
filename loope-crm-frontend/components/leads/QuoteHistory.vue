<template>
  <UiCard title="Quote History" class="self-start min-w-0" data-quote-history>
    <p v-if="!canView" class="py-8 text-center text-sm text-crm-muted">You do not have access to quotations.</p>
    <p v-else-if="loading && !quotes.length" class="py-8 text-center text-sm text-crm-muted" role="status">Loading quotations…</p>
    <div v-else-if="error" class="py-6 text-center">
      <p role="alert" class="text-sm text-crm-danger">{{ error }}</p>
      <UiButton variant="ghost" size="sm" class="mt-3" @click="load(false)">Retry</UiButton>
    </div>
    <p v-else-if="!quotes.length" class="py-10 text-center text-sm text-crm-muted leading-relaxed">No quotations available for this lead.</p>
    <div v-else class="divide-y divide-crm-border">
      <NuxtLink v-for="quote in quotes" :key="quote.id" :to="`/quotes/${quote.id}`" class="block py-4 first:pt-0 last:pb-0 group" data-quote-history-entry>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm font-semibold text-crm-text group-hover:text-crm-accent break-all">{{ quote.quoteNumber }}</span>
          <QuotesQuoteStatusPill :quote="quote" size="sm" :clickable="false" />
        </div>
        <p class="text-xs text-crm-muted mt-2">{{ formatDate(quote.createdAt) }}</p>
        <p class="text-xs text-crm-text-secondary mt-2 break-words">{{ quote.deal?.title }}</p>
        <p class="text-sm font-semibold text-crm-text mt-2">{{ formatAmount(quote) }}</p>
      </NuxtLink>
    </div>
    <UiButton v-if="!error && quotes.length < total" variant="ghost" size="sm" class="mt-4" :loading="loading" @click="load(true)">Show more quotes</UiButton>
  </UiCard>
</template>
<script setup>
const props = defineProps({ leadId: String, revision: Number });
const auth = useAuthStore(); const api = useApi();
const canView = computed(() => auth.hasPermission('quotes', 'view'));
const quotes = ref([]); const total = ref(0); const page = ref(0); const loading = ref(false); const error = ref('');
let request = 0;
async function load(append = false) {
  const current = ++request;
  if (!props.leadId || !canView.value) { quotes.value = []; total.value = 0; loading.value = false; return; }
  const target = append ? page.value + 1 : 1;
  loading.value = true; error.value = '';
  if (!append) { quotes.value = []; total.value = 0; }
  try {
    const result = await api.get('/quotes', { leadId: props.leadId, page: target, limit: 5 });
    if (current !== request) return;
    quotes.value = append ? [...quotes.value, ...result.data.filter(q => !quotes.value.some(existing => existing.id === q.id))] : result.data;
    total.value = result.pagination.total; page.value = target;
  } catch (err) { if (current === request) error.value = err.data?.message || 'Could not load quotations.'; }
  finally { if (current === request) loading.value = false; }
}
watch(() => [props.leadId, props.revision, canView.value], () => load(false), { immediate: true });
onBeforeUnmount(() => { request++; });
const formatDate = value => new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const currencyStore = useCurrencyStore();
function formatAmount(quote) {
  return currencyStore.formatCurrency(quote.totalAmount, null, 2);
}
</script>
