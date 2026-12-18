<template>
  <UiButton v-if="auth.hasPermission('tickets', 'create')" variant="secondary" size="sm" data-create-ticket
    @click="navigateTo({ path: '/tickets', query: { create: type, [field]: id, label } })">
    {{ text || 'Create Ticket' }}
  </UiButton>
</template>
<script setup>
// type: INSTALLATION | SUPPORT | SITE_VISIT | POC; field: customerId | salesOrderId | leadId | dealId | pocId
defineProps({ type: { type: String, required: true }, field: { type: String, required: true }, id: { type: String, required: true }, label: String, text: String });
const auth = useAuthStore();
</script>
