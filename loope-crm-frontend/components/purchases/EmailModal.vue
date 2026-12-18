<template>
  <UiModal :model-value="!!purchaseId" :title="`Email ${number || 'Purchase Order'}`" size="lg" @update:model-value="value => { if (!value && !busy) $emit('close'); }">
    <div class="space-y-4"><p v-if="loading" role="status">Preparing email…</p><UiInput v-model="form.from" label="From" readonly/><UiInput v-model="form.to" label="To (Supplier Email)" type="email" placeholder="Enter supplier email"/><UiInput v-model="form.subject" label="Subject" maxlength="200"/><label class="block text-sm text-crm-text-secondary">Message<textarea v-model="form.body" rows="10" maxlength="10000" class="w-full mt-1 p-3 rounded-lg border border-crm-border text-crm-text"/></label><p class="text-sm text-crm-muted">Attachment: {{ number }}.pdf</p><p class="text-xs text-crm-muted">Open Email App uses the Windows helper to prepare the message with the PDF attached. The From account must be configured in Outlook.</p><p v-if="notice" role="status" class="text-sm text-emerald-700">{{ notice }}</p><p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p></div>
    <template #footer><UiButton variant="secondary" :disabled="busy" @click="$emit('close')">Close</UiButton><UiButton variant="secondary" :disabled="loading || failed || busy" @click="download">Download Email Draft</UiButton><UiButton :disabled="loading || failed" :loading="busy" @click="openEmail">Open Email App</UiButton></template>
  </UiModal>
</template>
<script setup>
const props = defineProps({ purchaseId: String }); defineEmits(['close']); const api = useApi();
const form = reactive({ from: '', to: '', subject: '', body: '' }), number = ref(''), loading = ref(false), busy = ref(false), failed = ref(false), error = ref(''), notice = ref('');
let request = 0;
watch(() => props.purchaseId, async id => {
  const current = ++request; error.value = ''; notice.value = ''; failed.value = false; number.value = ''; Object.assign(form, { from: '', to: '', subject: '', body: '' });
  if (!id) return; loading.value = true;
  try { const data = await api.get(`/purchases/${id}/email-preview`); if (current === request) { Object.assign(form, { from: data.from, to: data.to, subject: data.subject, body: data.body }); number.value = data.number; } }
  catch (e) { if (current === request) { failed.value = true; error.value = e.data?.message || 'Could not prepare email'; } }
  finally { if (current === request) loading.value = false; }
});
async function download() {
  if (busy.value || loading.value || failed.value) return; busy.value = true; error.value = ''; notice.value = '';
  try { const blob = await api.postBlob(`/purchases/${props.purchaseId}/email-draft`, { to: form.to.trim(), subject: form.subject, body: form.body }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${number.value}.eml`; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); notice.value = 'Draft downloaded with the PO PDF attached. Open it in your email app to send.'; }
  catch (e) { error.value = e.data?.message || 'Could not prepare the email draft. Check the recipient, subject and message.'; }
  finally { busy.value = false; }
}
onBeforeUnmount(() => { request++; });
async function openEmail() {
  if (busy.value || loading.value || failed.value) return; busy.value = true; error.value = ''; notice.value = '';
  try { const result = await api.post(`/purchases/${props.purchaseId}/email-handoff`, { to: form.to.trim(), subject: form.subject, body: form.body });
    if (!/^loope-po-email:\/\/open\/[a-f0-9]{64}$/.test(result.launchUrl)) throw new Error('Invalid helper response');
    window.location.href = result.launchUrl;
    notice.value = 'Approve the browser prompt to open the Loope Email Helper. If no app opens, install the helper on this computer or use Download Email Draft.';
  } catch (e) { error.value = e.data?.message || 'Could not open the email app. Check the recipient and the Windows helper installation.'; }
  finally { busy.value = false; }
}
</script>

