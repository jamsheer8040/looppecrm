<template>
  <SettingsMastersStringMasterPanel
    title="Payment Terms"
    description="Manage reusable payment terms for quotation dropdowns."
    endpoint="/settings/payment-terms"
    item-label="Payment Term"
    placeholder="e.g. 100% Advance, Net 30, 50% Advance / 50% Delivery..."
    :max-length="120"
  />
</template>
