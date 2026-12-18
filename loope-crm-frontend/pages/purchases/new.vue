<template><div class="space-y-6 pb-10"><NuxtLink to="/purchases" class="text-sm text-crm-accent">← Purchases</NuxtLink><h1 class="text-2xl font-bold">New Purchase Order</h1><UiCard><PurchasesOrderForm :sales-order-id="String(route.query.salesOrderId || '')" @saved="saved"/></UiCard></div></template>
<script setup>
definePageMeta({ middleware: 'auth' }); const route = useRoute(); const saved = item => navigateTo(`/purchases/${item.id}`);
</script>
