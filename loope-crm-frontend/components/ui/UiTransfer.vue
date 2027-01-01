<template>
  <div v-if="info.canRequest && isAgent || info.pending || info.history.length" class="space-y-2" data-transfer>
    <div v-if="info.pending" class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" data-transfer-pending>
      <p><span class="font-semibold">{{ info.pending.from.id === auth.user?.id ? 'You' : info.pending.from.name }}</span> asked {{ info.pending.to.name }} to take this over. It moves when they accept.</p>
      <p class="mt-1 break-words">Reason: {{ info.pending.reason }}</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <UiButton v-if="isManager" size="sm" :disabled="busy" @click="act('accept')">Accept for {{ info.pending.to.name }}</UiButton>
        <UiButton variant="secondary" size="sm" :disabled="busy" @click="act('cancel')">Cancel request</UiButton>
      </div>
    </div>
    <UiButton v-else-if="info.canRequest && isAgent" variant="secondary" size="sm" data-transfer-open @click="start">Transfer</UiButton>
    <details v-if="info.history.length" class="text-xs text-crm-muted">
      <summary class="cursor-pointer hover:text-crm-text">Transfer history ({{ info.history.length }})</summary>
      <ul class="mt-2 space-y-2">
        <li v-for="h in info.history" :key="h.id" class="break-words">
          <span class="font-semibold text-crm-text">{{ h.from.name }} to {{ h.to.name }}: {{ statusText(h) }}</span>
          <span class="block">{{ when(h.decidedAt || h.createdAt) }} · {{ h.reason }}</span>
          <span v-if="h.response" class="block">{{ h.status === 'DECLINED' ? 'Reply: ' : '' }}{{ h.response }}</span>
        </li>
      </ul>
    </details>

    <UiModal v-model="open" :title="`Transfer this ${name}`" size="sm">
      <form :id="formId" class="space-y-4" @submit.prevent="send">
        <UiSelect v-model="toId" label="Who should take over?" placeholder="Choose a colleague" :options="info.people.map(p => ({ label: p.name, value: p.id }))" :disabled="busy" />
        <div>
          <label :for="`${formId}-reason`" class="block text-xs font-semibold text-crm-text mb-1.5">Reason</label>
          <textarea :id="`${formId}-reason`" v-model="reason" rows="3" maxlength="500" :disabled="busy" class="w-full rounded-lg border border-crm-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent" placeholder="For example: this customer is in their area" />
        </div>
        <p class="text-xs text-crm-muted">{{ info.movesAccount ? 'The whole account moves: they become the account manager and get its open leads, deals, quotations, orders and contracts that are yours.' : `Only this ${name} moves${type === 'lead' ? ', with your open deals and quotations on it' : ''}.` }} It stays yours until they accept.</p>
        <p v-if="!info.people.length" class="text-xs text-rose-600">There is no other salesperson in this branch.</p>
      </form>
      <template #footer>
        <UiButton variant="secondary" size="sm" :disabled="busy" @click="open = false">Cancel</UiButton>
        <UiButton type="submit" :form="formId" size="sm" :loading="busy" :disabled="!toId || !reason.trim()">Send request</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script setup>
// Ask a colleague to take over a record you own. ownerId: who it belongs to now. Emits changed when the owner may be different.
const props = defineProps({ type: { type: String, required: true }, id: { type: String, required: true }, ownerId: String });
const emit = defineEmits(['changed']);
const auth = useAuthStore();
const toast = useToast();
const empty = () => ({ canRequest: false, people: [], pending: null, history: [], movesAccount: false });
const info = ref(empty());
const open = ref(false); const busy = ref(false); const toId = ref(''); const reason = ref('');
const formId = `transfer-${useId()}`;
const isAgent = computed(() => auth.user?.role === 'AGENT');
const isManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(auth.user?.role));
const name = computed(() => ({ quote: 'quotation', contract: 'AMC contract' }[props.type] || props.type));
const when = d => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dubai' }).format(new Date(d));
const statusText = h => h.status === 'ACCEPTED' ? (h.decidedBy && h.decidedBy.id !== h.to.id ? `accepted by ${h.decidedBy.name}` : 'accepted') : h.status === 'DECLINED' ? 'declined' : 'cancelled';

async function load() {
  // Only the owner and managers have anything to see here.
  if (!isManager.value && !(isAgent.value && props.ownerId === auth.user?.id)) { info.value = empty(); return; }
  const key = `${props.type}/${props.id}`;
  try { const data = await useApi().get(`/transfers/${key}`); if (key === `${props.type}/${props.id}`) info.value = data; } catch { info.value = empty(); }
}
watch(() => [props.type, props.id, props.ownerId, auth.user?.id], load, { immediate: import.meta.client });

function start() { toId.value = ''; reason.value = ''; open.value = true; }
// useApi shows the server's message when something is refused.
async function send() {
  if (busy.value || !toId.value || !reason.value.trim()) return;
  busy.value = true;
  try {
    await useApi().post(`/transfers/${props.type}/${props.id}`, { toId: toId.value, reason: reason.value });
    open.value = false;
    toast.showSuccess('Transfer request sent');
    await load();
  } catch { /* shown by useApi */ } finally { busy.value = false; }
}
async function act(action) {
  busy.value = true;
  try {
    await useApi().post(`/transfers/${info.value.pending.id}/${action}`);
    toast.showSuccess(action === 'accept' ? 'Transfer accepted' : 'Request cancelled');
  } catch { /* shown by useApi */ } finally { busy.value = false; }
  await load();
  if (action === 'accept') emit('changed');
}
</script>
