<template>
  <div>
    <ul class="divide-y divide-crm-border/60">
      <li v-for="f in items" :key="`${f.person?.id || ''}${f.key}`" class="px-5 py-3.5" :data-flag="f.kind">
        <div class="flex flex-col lg:flex-row lg:items-center gap-3">
          <div class="flex gap-3 min-w-0 flex-1">
            <Flag class="w-4 h-4 mt-0.5 shrink-0" :class="COLOR[f.band] || 'text-crm-muted'" aria-hidden="true" />
            <div class="min-w-0">
              <p class="text-sm font-semibold text-crm-text break-words">
                <NuxtLink v-if="path(f)" :to="path(f)" class="hover:text-crm-accent">{{ f.title }}</NuxtLink>
                <template v-else>{{ f.title }}</template>
              </p>
              <p class="text-xs text-crm-text-secondary mt-0.5 break-words">
                <span v-if="f.person" class="font-semibold">{{ f.person.name }} · </span>
                <span :class="f.band === 'NOW' && !f.hiddenUntil ? 'font-semibold text-rose-600' : 'font-medium'">{{ f.hiddenUntil ? `Back ${shortDay(f.hiddenUntil)}` : flagDue(f.due) }}</span>
                <template v-if="f.detail"> · {{ f.detail }}</template>
                <template v-if="f.amount"> · {{ money(withVat(f.amount, codeOf(f)), codeOf(f)) }} {{ rate === null ? 'before VAT' : 'incl. VAT' }}</template>
                <template v-if="mode === 'waiting' && f.kind === 'MANUAL'"> · With {{ f.to.name }}</template>
                <template v-else-if="f.kind === 'MANUAL' && !f.person && f.from.id !== auth.user?.id"> · From {{ f.from.name }}</template>
                <template v-if="f.snoozes"> · Snoozed {{ f.snoozes }} {{ f.snoozes === 1 ? 'time' : 'times' }}</template>
              </p>
              <p v-if="f.note" class="text-xs text-crm-muted mt-1 break-words whitespace-pre-line">{{ f.note }}</p>
              <p v-if="f.response" class="text-xs text-amber-700 mt-1 break-words">{{ f.kind === 'FLAG_CONFIRM' ? 'They wrote: ' : '' }}{{ f.response }}</p>
            </div>
          </div>
          <div v-if="form.key !== rowId(f)" class="flex flex-wrap gap-2 shrink-0 pl-7 lg:pl-0">
            <NuxtLink v-if="!primary(f) && path(f)" :to="path(f)" class="inline-flex items-center justify-center h-7 px-3 text-xs rounded-lg font-medium bg-crm-accent text-white hover:bg-crm-accent-hover transition-colors">Open</NuxtLink>
            <UiButton v-for="a in shown(f)" :key="a" size="sm" :variant="a === primary(f) ? 'primary' : QUIET.includes(a) ? 'ghost' : 'secondary'" :disabled="!!busy" :loading="busy === `${rowId(f)}${a}`" :data-act="a" @click="start(f, a)">{{ label(a, f) }}</UiButton>
          </div>
        </div>

        <!-- Snooze, or a note or reason -->
        <form v-if="form.key === rowId(f)" class="mt-3 ml-7 space-y-3 rounded-lg bg-crm-raised p-3" @submit.prevent="run(f, form.action)">
          <template v-if="form.action === 'snooze'">
            <p class="text-xs font-semibold text-crm-text">Remind me again on</p>
            <FlagsDayPicker v-model="form.until" :disabled="!!busy" />
          </template>
          <div v-else>
            <label :for="`note-${rowId(f)}`" class="block text-xs font-semibold text-crm-text mb-1">{{ FORMS[form.action].text }}</label>
            <textarea :id="`note-${rowId(f)}`" v-model="form.note" rows="2" maxlength="500" :disabled="!!busy" class="w-full rounded-lg border border-crm-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-crm-accent" />
            <p v-if="form.action === 'done' && RETURNS[f.kind]" class="mt-1 text-xs text-crm-muted">{{ RETURNS[f.kind] }}</p>
          </div>
          <div class="flex gap-2">
            <UiButton type="submit" size="sm" :loading="!!busy" :disabled="form.action === 'snooze' ? !form.until : FORMS[form.action].required && !form.note.trim()">{{ form.action === 'snooze' ? 'Snooze' : FORMS[form.action].button }}</UiButton>
            <UiButton type="button" variant="ghost" size="sm" :disabled="!!busy" @click="form.key = ''">Back</UiButton>
          </div>
        </form>
      </li>
    </ul>
    <FlagsDialog v-if="handing" :model-value="true" :source="handing" @update:model-value="handing = null" @saved="$emit('changed')" />
    <LeadsFollowUpModal v-model="followUp" :lead="leads.currentLead" @saved="after('Follow-up saved')" />
  </div>
</template>

<script setup>
import { Flag } from 'lucide-vue-next';
import { flagDue, inDays, shortDay } from '~/utils/flagDates';
// mode: mine, waiting, snoozed or team.
const props = defineProps({ items: { type: Array, default: () => [] }, mode: { type: String, default: 'mine' } });
const emit = defineEmits(['changed']);
const { rate, money, withVat } = useVat();
const codeOf = f => useCurrencyStore().codeFor(f.record?.branchId);
const auth = useAuthStore(); const flags = useFlagsStore(); const leads = useLeadsStore(); const toast = useToast();
const COLOR = { NOW: 'text-rose-600', TODAY: 'text-amber-500', SOON: 'text-blue-500' };
const LABEL = { followUp: 'Yes, I did', done: 'Yes, I did', snooze: 'Snooze', handover: 'Hand over', giveBack: "Can't do it", confirm: 'Confirm done', sendBack: 'Send back', nudge: 'Remind', nudgePerson: 'Remind', takeBack: 'Take back',
  acceptLead: 'Accept', refuseLead: "Can't take it", acceptTransfer: 'Accept', declineTransfer: 'Decline', acceptTransferFor: 'Accept for', cancelTransfer: 'Cancel request', wake: 'Bring back now' };
const PRIMARY = ['followUp', 'done', 'confirm', 'acceptLead', 'acceptTransfer', 'nudge', 'nudgePerson', 'acceptTransferFor', 'wake'];
const QUIET = ['handover', 'giveBack'];
const FORMS = {
  done: { text: 'What happened? (optional)', button: 'Save' }, giveBack: { text: "Why can't you do it?", button: 'Send', required: true }, sendBack: { text: 'What is still missing?', button: 'Send back', required: true },
  refuseLead: { text: "Why can't you take it?", button: 'Send', required: true }, declineTransfer: { text: 'Reason for declining', button: 'Send decline', required: true }
};
const RETURNS = { QUOTE: 'It comes back in 3 days if the quotation is still open.', CONTRACT: 'It comes back in 7 days if the contract is not renewed.', ORDER: 'It comes back in 3 days if the order has not moved.' };
const DONE = { done: 'Done', confirm: 'Confirmed', sendBack: 'Sent back', giveBack: 'Sent back', nudge: 'Reminder sent', nudgePerson: 'Reminder sent', takeBack: 'Back with you', acceptLead: 'Lead accepted', refuseLead: 'Your manager was told', acceptTransfer: 'Transfer accepted', acceptTransferFor: 'Transfer accepted', declineTransfer: 'Request declined', cancelTransfer: 'Request cancelled', wake: 'Back in your list' };

const busy = ref(''); const handing = ref(null); const followUp = ref(false);
const form = reactive({ key: '', action: '', note: '', until: '' });
const rowId = f => `${f.person?.id || ''}${f.key}`;
const shown = f => props.mode === 'snoozed' ? ['wake'] : f.can;
const primary = f => shown(f).find(a => PRIMARY.includes(a));
const label = (a, f) => a === 'acceptTransferFor' ? `Accept for ${f.to.name}` : LABEL[a];
// A transfer cannot be opened until it is accepted; tasks have no page of their own.
const path = f => !f.record ? null : f.record.type === 'task' ? '/tasks' : `/${f.record.type}s/${f.record.id}`;

async function start(f, action) {
  if (action === 'handover') { handing.value = f; return; }
  if (action === 'followUp') {
    busy.value = `${rowId(f)}${action}`;
    try { await leads.fetchLeadById(f.record.id); if (leads.currentLead?.id === f.record.id) followUp.value = true; } catch { /* shown by useApi */ } finally { busy.value = ''; }
    return;
  }
  if (action === 'snooze' || (FORMS[action] && f.kind !== 'TASK')) { Object.assign(form, { key: rowId(f), action, note: '', until: inDays(1) }); return; }
  await run(f, action);
}
async function run(f, action) {
  if (busy.value) return;
  busy.value = `${rowId(f)}${action}`;
  const note = form.note, api = useApi();
  const calls = {
    snooze: () => api.post('/flags/snooze', { key: f.key, until: form.until }), wake: () => api.post('/flags/wake', { key: f.key }), done: () => api.post('/flags/done', { key: f.key, note }),
    confirm: () => api.post(`/flags/${f.id}/confirm`), sendBack: () => api.post(`/flags/${f.id}/send-back`, { reason: note }), giveBack: () => api.post(`/flags/${f.id}/give-back`, { reason: note }),
    nudge: () => api.post(`/flags/${f.id}/nudge`), takeBack: () => api.post(`/flags/${f.id}/take-back`), nudgePerson: () => api.post('/flags/nudge-person', { key: f.key, userId: f.person.id }),
    acceptLead: () => api.post(`/flags/leads/${f.record.id}/accept`), refuseLead: () => api.post(`/flags/leads/${f.record.id}/refuse`, { reason: note }),
    acceptTransfer: () => api.post(`/transfers/${f.id}/accept`), acceptTransferFor: () => api.post(`/transfers/${f.id}/accept`), declineTransfer: () => api.post(`/transfers/${f.id}/decline`, { reason: note }), cancelTransfer: () => api.post(`/transfers/${f.id}/cancel`)
  };
  try {
    const result = await calls[action]();
    form.key = '';
    after(action === 'snooze' ? `Snoozed until ${shortDay(form.until)}` : action === 'done' && result?.confirmBy ? `Sent to ${result.confirmBy} to confirm` : action === 'done' && result?.until ? `Noted. Back ${shortDay(result.until)} if nothing changes` : action === 'confirm' && result?.sourceOpen ? 'Confirmed. The original is back in your list to finish' : DONE[action]);
  } catch { await flags.load(); } finally { busy.value = ''; }
}
async function after(message) { toast.showSuccess(message); await flags.load(); emit('changed'); }
</script>
