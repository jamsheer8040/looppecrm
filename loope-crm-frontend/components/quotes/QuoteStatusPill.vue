<template>
  <span v-if="hasOrder" class="inline-flex items-center">
    <span
      class="inline-flex items-center rounded-full p-[1px] shrink-0 select-none shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      :class="orderId && clickable ? 'cursor-pointer hover:brightness-95 transition-all' : ''"
      style="background: linear-gradient(90deg, rgba(165, 180, 252, 0.55) 0%, rgba(165, 180, 252, 0.55) 50%, rgba(52, 211, 153, 0.85) 74%, #34d399 100%);"
      :title="orderNumber ? `Sales Order ${orderNumber}` : 'Sales Order Created'"
      data-quote-so-created
      @click="onSoClick"
    >
      <span
        class="inline-flex items-center rounded-full font-bold uppercase tracking-wider leading-none"
        :class="size === 'md' ? 'text-[11px]' : 'text-[10px]'"
        style="background: linear-gradient(90deg, #e8edff 0%, #e5ebff 52%, #a7f3d0 69%, #dcfce7 82%, #ecfdf5 100%);"
      >
        <span
          class="text-[#4f5cd6]"
          :class="size === 'md' ? 'py-1 pl-3 pr-2' : 'py-0.5 pl-2.5 pr-1.5'"
        >{{ statusLabel }}</span>
        <span
          class="text-[#146c43] font-extrabold"
          :class="size === 'md' ? 'py-1 pl-1.5 pr-3' : 'py-0.5 pl-1 pr-2.5'"
        >SO</span>
      </span>
    </span>
  </span>

  <span v-else class="inline-flex items-center gap-1.5 flex-wrap">
    <UiBadge :status="quote.status" :size="size">{{ statusLabel }}</UiBadge>
    <span
      v-if="quote.sentAt"
      class="rounded-full bg-sky-50 px-2 py-0.5 font-bold text-sky-700 border border-sky-100 uppercase tracking-wider shrink-0"
      :class="size === 'md' ? 'text-[11px]' : 'text-[10px]'"
      :title="sentTitle"
      data-quote-sent
    >
      Sent
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  quote: { type: Object, required: true },
  size: { type: String, default: 'sm' },
  clickable: { type: Boolean, default: true }
});

const router = useRouter();

const hasOrder = computed(() => Boolean(props.quote?.orderedAt) || (props.quote?.salesorder && props.quote.salesorder.length > 0));
const orderId = computed(() => props.quote?.salesorder?.[0]?.id || '');
const orderNumber = computed(() => props.quote?.salesorder?.[0]?.orderNumber || '');
const statusLabel = computed(() => String(props.quote?.status || '').replace(/_/g, ' '));
const sentTitle = computed(() => {
  if (!props.quote?.sentAt) return '';
  const d = new Date(props.quote.sentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return props.quote?.sentBy?.name ? `Marked Sent by ${props.quote.sentBy.name} on ${d}` : `Marked Sent ${d}`;
});

const onSoClick = (e) => {
  if (!props.clickable || !orderId.value) return;
  e.stopPropagation();
  router.push(`/orders/${orderId.value}`);
};
</script>
