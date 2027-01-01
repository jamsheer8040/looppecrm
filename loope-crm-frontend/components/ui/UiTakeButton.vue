<template>
  <UiButton size="xs" :loading="busy" data-take @click.stop.prevent="take"><slot>Take</slot></UiButton>
</template>

<script setup>
// Takes an unassigned record for the signed-in user. type: lead, customer, deal, quote or order.
const props = defineProps({ type: { type: String, required: true }, id: { type: String, required: true } });
const emit = defineEmits(['taken']);
const toast = useToast();
const busy = ref(false);
async function take() {
  busy.value = true;
  try {
    await useApi().post(`/take/${props.type}/${props.id}`);
    toast.showSuccess('Assigned to you');
  } catch (err) { toast.showError(err?.data?.message || 'Could not take this. Refresh and try again.'); }
  finally { busy.value = false; emit('taken'); }
}
</script>
