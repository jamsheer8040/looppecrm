<template>
  <span class="inline-flex flex-col" :class="align === 'right' ? 'items-end text-right' : 'items-start'" data-vat-amount>
    <span class="whitespace-nowrap"><slot :total="money(withVat(amount))">{{ money(withVat(amount)) }}</slot></span>
    <span class="text-[10px] font-medium text-crm-muted whitespace-nowrap">{{ rate === null ? 'before VAT' : `incl. ${rate}% VAT ${money(vatOf(amount))}` }}</span>
    <span v-if="quote?.currency" class="text-[10px] font-semibold text-indigo-600 whitespace-nowrap" data-quoted-in>Quoted {{ quotedAmount }}</span>
  </span>
</template>

<script setup>
// amount is before VAT, as stored on quotes and orders.
// branchId: the record's branch, whose currency the amount is in (taken from the quote when given).
// quote: pass a quotation to also show what the customer was quoted in another currency.
const props = defineProps({ amount: { type: [Number, String], default: 0 }, align: { type: String, default: 'left' }, quote: { type: Object, default: null }, branchId: { type: String, default: '' } });
const { rate, vatOf, withVat, money } = useVat(() => useCurrencyStore().codeFor(props.branchId || props.quote?.branchId));
const quotedAmount = computed(() => useCurrencyStore().formatIn(props.quote.currency, Number(props.quote.currencyTotal || 0) * (1 + (rate.value || 0) / 100)));
</script>
