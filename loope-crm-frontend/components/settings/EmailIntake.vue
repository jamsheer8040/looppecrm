<template>
  <section class="space-y-3" data-email-intake>
    <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Email to ticket (Microsoft 365)</h3>
    <details class="text-xs text-crm-muted rounded-lg bg-crm-raised/50 p-3">
      <summary class="cursor-pointer font-semibold text-crm-text">How to connect the support mailbox</summary>
      <ol class="list-decimal pl-5 mt-2 space-y-1">
        <li>In the Azure portal (Microsoft Entra ID) → App registrations → New registration, e.g. “Loope CRM mail intake”.</li>
        <li>API permissions → Microsoft Graph → Application permissions → <b>Mail.Read</b> → Grant admin consent.</li>
        <li>Certificates &amp; secrets → New client secret; copy the value.</li>
        <li>Recommended: limit the app to the support mailbox only with an Exchange application access policy.</li>
        <li>Enter the tenant ID, application (client) ID, secret and mailbox below, then <b>Test connection</b>.</li>
      </ol>
      <p class="mt-2">The CRM only reads the inbox; it never moves, marks or deletes mail. New emails become support tickets; replies in the same conversation, or with the ticket number in the subject, are added to the ticket.</p>
    </details>

    <div v-if="cfg" class="space-y-3">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <UiInput v-model="form.tenantId" label="Directory (tenant) ID" placeholder="00000000-0000-0000-0000-000000000000" />
        <UiInput v-model="form.clientId" label="Application (client) ID" placeholder="00000000-0000-0000-0000-000000000000" />
        <UiInput v-model="form.clientSecret" type="password" :label="cfg.hasSecret ? 'Client secret (saved — enter a new one to replace)' : 'Client secret'" autocomplete="off" />
        <UiInput v-model="form.mailbox" type="email" label="Support mailbox" placeholder="support@yourcompany.com" />
        <UiSelect v-model="form.branchId" label="Branch for tickets from unknown senders" placeholder="Choose a branch" :options="branches" />
        <UiInput v-model.number="form.pollMinutes" type="number" min="1" max="60" label="Check every (minutes)" />
      </div>
      <label class="flex items-center gap-2 text-sm"><input v-model="form.acceptUnknownSenders" type="checkbox" /> Create tickets from senders who are not known customers</label>
      <label class="flex items-center gap-2 text-sm"><input v-model="form.enabled" type="checkbox" data-email-enabled /> Check the mailbox automatically</label>
      <div class="flex flex-wrap items-center gap-2">
        <UiButton size="sm" :loading="busy === 'save'" @click="save">Save</UiButton>
        <UiButton size="sm" variant="secondary" :loading="busy === 'test'" :disabled="!cfg.hasSecret" @click="test">Test connection</UiButton>
        <UiButton size="sm" variant="secondary" :loading="busy === 'run'" :disabled="!cfg.hasSecret" @click="run">Check now</UiButton>
        <span v-if="message" class="text-xs" :class="messageOk ? 'text-emerald-700' : 'text-crm-danger'" role="status">{{ message }}</span>
      </div>
      <p class="text-xs text-crm-muted">Last checked: {{ cfg.lastPolledAt ? dateTime(cfg.lastPolledAt) : 'never' }}<span v-if="cfg.lastError" class="text-crm-danger"> · last error: {{ cfg.lastError }}</span></p>

      <div v-if="log.length" class="rounded-lg border border-crm-border overflow-x-auto">
        <table class="w-full text-xs min-w-[640px]">
          <thead><tr class="text-left text-crm-muted"><th class="p-2">Received</th><th class="p-2">From</th><th class="p-2">Subject</th><th class="p-2">Result</th></tr></thead>
          <tbody>
            <tr v-for="e in log" :key="e.id" class="border-t border-crm-border/60">
              <td class="p-2">{{ dateTime(e.receivedAt) }}</td><td class="p-2">{{ e.fromName || e.fromEmail }}</td><td class="p-2 truncate max-w-[240px]">{{ e.subject }}</td>
              <td class="p-2">{{ OUTCOME[e.outcome] || e.outcome }} <NuxtLink v-if="e.ticket" :to="`/tickets/${e.ticket.id}`" class="text-crm-accent hover:underline">{{ e.ticket.ticketNumber }}</NuxtLink><span v-if="e.note" class="text-crm-muted"> · {{ e.note }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import { dateTime } from '~/utils/tickets';
const api = useApi(); const toast = useToast();
const cfg = ref(null); const log = ref([]); const branches = ref([]); const busy = ref(''); const message = ref(''); const messageOk = ref(true);
const form = reactive({ tenantId: '', clientId: '', clientSecret: '', mailbox: '', branchId: '', pollMinutes: 5, acceptUnknownSenders: true, enabled: false });
const OUTCOME = { CREATED: 'New ticket', APPENDED: 'Added to', IGNORED: 'Ignored', DUPLICATE: 'Duplicate' };
async function load() {
  try {
    cfg.value = await api.get('/tickets/email-intake');
    Object.assign(form, { tenantId: cfg.value.tenantId, clientId: cfg.value.clientId, clientSecret: '', mailbox: cfg.value.mailbox, branchId: cfg.value.branchId, pollMinutes: cfg.value.pollMinutes, acceptUnknownSenders: cfg.value.acceptUnknownSenders, enabled: cfg.value.enabled });
    log.value = await api.get('/tickets/email-intake/log');
    const b = await api.get('/branches'); branches.value = (Array.isArray(b) ? b : b?.data || []).map(x => ({ label: x.name, value: x.id }));
  } catch { /* toast shown */ }
}
async function save() {
  busy.value = 'save'; message.value = '';
  try { const body = { ...form }; if (!body.clientSecret) delete body.clientSecret; cfg.value = await api.put('/tickets/email-intake', body); form.clientSecret = ''; toast.showSuccess('Email intake saved'); }
  catch (err) { message.value = err.data?.message || 'Could not save'; messageOk.value = false; } finally { busy.value = ''; }
}
async function test() {
  busy.value = 'test'; message.value = '';
  try { const r = await api.post('/tickets/email-intake/test'); message.value = `Connected — ${r.messagesLast24h} email(s) in the last 24 hours`; messageOk.value = true; }
  catch (err) { message.value = err.data?.message || 'Connection failed'; messageOk.value = false; } finally { busy.value = ''; }
}
async function run() {
  busy.value = 'run'; message.value = '';
  try { const r = await api.post('/tickets/email-intake/run'); message.value = `Checked: ${r.CREATED || 0} new, ${r.APPENDED || 0} replies, ${r.IGNORED || 0} ignored`; messageOk.value = true; await load(); }
  catch (err) { message.value = err.data?.message || 'Check failed'; messageOk.value = false; } finally { busy.value = ''; }
}
onMounted(load);
</script>
