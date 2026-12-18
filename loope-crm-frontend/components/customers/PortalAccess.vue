<template>
  <div v-if="canManage" class="bg-white border border-crm-border rounded-2xl p-5 space-y-3" data-portal-access>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-bold text-crm-text">Customer portal access</h3>
        <p class="text-xs text-crm-muted">Contacts can track requests, see AMC usage and download service reports at /portal.</p>
      </div>
      <UiButton size="sm" variant="secondary" data-portal-invite-open @click="showInvite = !showInvite">Invite contact</UiButton>
    </div>

    <div v-if="showInvite" class="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end rounded-lg bg-crm-raised/50 p-3">
      <UiInput v-model="form.name" label="Name" data-portal-invite-name />
      <UiInput v-model="form.email" type="email" label="Email" data-portal-invite-email />
      <UiInput v-model="form.phone" label="Phone (optional)" />
      <UiButton size="sm" :loading="busy" :disabled="!form.name.trim() || !form.email.trim()" data-portal-invite @click="invite">Create invite link</UiButton>
    </div>

    <!-- A link is shown once: copy it and send it to the contact by email or WhatsApp. -->
    <div v-if="link" class="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-2" data-portal-link>
      <p class="text-sm text-emerald-900">Send this link to <b>{{ link.contact.name }}</b> ({{ link.contact.email }}). It lets them set a password and is valid for {{ link.expiresInDays }} days.</p>
      <div class="flex gap-2"><input :value="link.inviteUrl" readonly class="flex-1 text-xs border border-emerald-200 rounded px-2 py-1 bg-white" @focus="$event.target.select()" />
        <UiButton size="xs" variant="secondary" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</UiButton></div>
    </div>

    <p v-if="!contacts.length" class="text-sm text-crm-muted">No portal contacts yet.</p>
    <div v-for="c in contacts" :key="c.id" class="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-crm-border/60 py-2 last:border-0">
      <div>
        <span class="font-semibold" :class="c.isActive ? '' : 'line-through text-crm-muted'">{{ c.name }}</span>
        <span class="text-crm-muted"> · {{ c.email }}</span>
        <span class="ml-2 text-xs" :class="c.isActive ? (c.invitePending ? 'text-amber-700' : 'text-emerald-700') : 'text-crm-muted'">{{ !c.isActive ? 'Access off' : c.invitePending ? 'Invite not accepted yet' : c.lastLoginAt ? `Last signed in ${when(c.lastLoginAt)}` : 'Active' }}</span>
      </div>
      <div class="flex gap-3 text-xs">
        <button v-if="c.isActive" type="button" class="text-crm-accent hover:underline" @click="newLink(c)">{{ c.invitePending ? 'New invite link' : 'Password reset link' }}</button>
        <button type="button" class="text-crm-muted hover:text-crm-text" @click="toggle(c)">{{ c.isActive ? 'Turn off' : 'Turn on' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
const props = defineProps({ customerId: { type: String, required: true } });
const api = useApi(); const auth = useAuthStore();
const contacts = ref([]); const showInvite = ref(false); const busy = ref(false); const link = ref(null); const copied = ref(false);
const form = reactive({ name: '', email: '', phone: '' });
const canManage = computed(() => auth.hasPermission('customers', 'edit'));
const when = d => new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
async function load() { if (canManage.value) try { contacts.value = await api.get(`/portal-contacts/customer/${props.customerId}`); } catch { contacts.value = []; } }
async function invite() {
  busy.value = true;
  try { link.value = await api.post(`/portal-contacts/customer/${props.customerId}`, { name: form.name, email: form.email, ...(form.phone.trim() ? { phone: form.phone } : {}) }); Object.assign(form, { name: '', email: '', phone: '' }); showInvite.value = false; copied.value = false; await load(); }
  catch { /* toast shown */ } finally { busy.value = false; }
}
async function newLink(c) { try { link.value = await api.post(`/portal-contacts/${c.id}/link`); copied.value = false; await load(); } catch { /* toast shown */ } }
async function toggle(c) {
  if (c.isActive && !confirm(`Turn off portal access for ${c.name}? They will be signed out.`)) return;
  try { await api.patch(`/portal-contacts/${c.id}`, { isActive: !c.isActive }); await load(); } catch { /* toast shown */ }
}
async function copy() { try { await navigator.clipboard.writeText(link.value.inviteUrl); copied.value = true; } catch { copied.value = false; } }
onMounted(load);
</script>
