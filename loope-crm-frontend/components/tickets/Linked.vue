<template>
  <div v-if="auth.hasPermission('tickets', 'view') && (items.length || offer)" class="bg-white border border-crm-border rounded-xl p-4 space-y-3" data-linked-tickets>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-sm font-bold text-crm-text">Service tickets</h3>
      <TicketsCreateButton v-if="offer && !hasOffered" :type="offer.type" :field="field" :id="id" :label="label" :text="offer.text" />
    </div>
    <!-- Offer shown until a ticket of that type exists, e.g. the installation for a confirmed order -->
    <p v-if="offer && !hasOffered" class="text-xs text-crm-text-secondary" data-ticket-offer>{{ offer.prompt }}</p>
    <NuxtLink v-for="t in items" :key="t.id" :to="`/tickets/${t.id}`" class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-crm-border px-3 py-2 hover:border-crm-accent/50">
      <span class="text-sm"><span class="font-semibold text-crm-text">{{ t.ticketNumber }}</span> <span class="text-crm-text-secondary">· {{ typeLabel(t.type) }} · {{ t.title }}</span></span>
      <span class="flex items-center gap-2"><span class="text-xs font-semibold px-2 py-0.5 rounded-full" :class="statusMeta(t.status).cls">{{ statusMeta(t.status).label }}</span><TicketsSlaBadge :ticket="t" :show-time="false" /></span>
    </NuxtLink>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { typeLabel, statusMeta } from '~/utils/tickets';
// field/id: the record the tickets belong to (salesOrderId, customerId, pocId…). offer: { type, text, prompt }.
const props = defineProps({ field: { type: String, required: true }, id: { type: String, required: true }, label: String, offer: { type: Object, default: null } });
const api = useApi(); const auth = useAuthStore();
const items = ref([]);
const hasOffered = computed(() => !!props.offer && items.value.some(t => t.type === props.offer.type && t.status !== 'CANCELLED'));
onMounted(async () => {
  if (!auth.hasPermission('tickets', 'view')) return;
  try { items.value = (await api.get('/tickets', { [props.field]: props.id, limit: 20 })).items; } catch { items.value = []; }
});
</script>
