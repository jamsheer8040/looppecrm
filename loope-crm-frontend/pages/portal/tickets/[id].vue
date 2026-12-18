<template>
  <div class="space-y-4 max-w-3xl" data-portal-ticket-detail>
    <NuxtLink to="/portal/tickets" class="text-xs text-crm-muted hover:underline">← My requests</NuxtLink>
    <p v-if="error && !t" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
    <template v-if="t">
      <p v-if="route.query.new" class="text-sm rounded-lg bg-emerald-50 text-emerald-800 p-3">Thank you — we have received your request {{ t.ticketNumber }}. You will see updates here.</p>
      <div class="bg-white border border-crm-border rounded-2xl p-5 space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-crm-muted">{{ t.ticketNumber }}</span>
          <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700" data-portal-status>{{ t.statusLabel }}</span>
          <span v-if="t.contract" class="text-xs text-crm-muted">{{ t.contract.contractNumber }}</span>
          <span v-if="t.isBillable" class="text-xs text-amber-700">Chargeable</span>
        </div>
        <h1 class="text-xl font-bold">{{ t.title }}</h1>
        <p class="text-sm text-crm-text-secondary whitespace-pre-line">{{ t.description }}</p>
        <p v-if="t.equipment" class="text-xs text-crm-muted">Equipment: {{ [t.equipment.description, t.equipment.serialNumber, t.equipment.location].filter(Boolean).join(' · ') }}</p>
        <p class="text-xs text-crm-muted">Raised {{ when(t.createdAt) }}<span v-if="t.raisedBy"> by {{ t.raisedBy }}</span></p>
      </div>

      <!-- Resolved: confirm or reopen -->
      <div v-if="t.can.confirm || t.can.rate || t.can.reopen" class="bg-white border border-emerald-200 rounded-2xl p-5 space-y-3" data-portal-confirm>
        <p v-if="t.can.confirm" class="text-sm font-semibold">Is everything working now?</p>
        <p v-else-if="t.can.rate" class="text-sm font-semibold">How did we do?</p>
        <div v-if="t.can.confirm || t.can.rate" class="flex gap-1" role="radiogroup" aria-label="Rating">
          <button v-for="n in 5" :key="n" type="button" class="text-2xl" :class="n <= stars ? 'text-amber-400' : 'text-slate-300'" :aria-label="`${n} star${n > 1 ? 's' : ''}`" :data-star="n" @click="stars = n">★</button>
        </div>
        <textarea v-if="t.can.confirm || t.can.rate" v-model="feedback" rows="2" maxlength="2000" placeholder="Comments (optional)" class="w-full border border-crm-border rounded-lg p-3 text-sm" />
        <div class="flex flex-wrap gap-2">
          <UiButton v-if="t.can.confirm" size="sm" :loading="busy" data-portal-confirm-btn @click="confirmFix">Yes, close the request</UiButton>
          <UiButton v-else-if="t.can.rate" size="sm" :loading="busy" :disabled="!stars" @click="rate">Send rating</UiButton>
          <UiButton v-if="t.can.reopen" size="sm" variant="secondary" @click="showReopen = !showReopen">{{ t.can.confirm ? 'No, it is still not right' : 'Reopen' }}</UiButton>
        </div>
        <div v-if="showReopen" class="space-y-2">
          <textarea v-model="reopenReason" rows="2" maxlength="2000" placeholder="What is still wrong?" class="w-full border border-crm-border rounded-lg p-3 text-sm" data-portal-reopen-reason />
          <UiButton size="sm" variant="secondary" :loading="busy" :disabled="!reopenReason.trim()" data-portal-reopen @click="reopen">Reopen the request</UiButton>
        </div>
      </div>
      <p v-if="t.csatRating" class="text-sm text-crm-muted">You rated this {{ '★'.repeat(t.csatRating) }}<span v-if="t.csatComment"> — “{{ t.csatComment }}”</span> · thank you.</p>

      <!-- Visits -->
      <div v-if="t.visits.length" class="bg-white border border-crm-border rounded-2xl p-5 space-y-3">
        <h2 class="text-sm font-bold">Engineer visits</h2>
        <div v-for="v in t.visits" :key="v.id" class="text-sm border-b border-crm-border/60 pb-2 last:border-0">
          <p><span class="font-semibold">{{ when(v.scheduledAt, true) }}</span> · {{ v.engineer }} · {{ VISIT[v.status] }}</p>
          <p v-if="v.workDone" class="text-xs text-crm-text-secondary mt-1 whitespace-pre-line">{{ v.workDone }}</p>
          <button v-if="v.report" type="button" class="text-xs text-crm-accent hover:underline mt-1" @click="portalDownload(`/visits/${v.id}/report.pdf`, `Service_Report_${t.ticketNumber}.pdf`)">Download service report</button>
        </div>
      </div>

      <!-- Photos -->
      <div v-if="t.photos.length || t.can.reply" class="bg-white border border-crm-border rounded-2xl p-5 space-y-3">
        <h2 class="text-sm font-bold">Photos</h2>
        <div v-if="t.photos.length" class="grid grid-cols-3 sm:grid-cols-5 gap-2"><PortalPhoto v-for="p in t.photos" :key="p.id" :photo="p" /></div>
        <label v-if="t.can.reply" class="inline-block cursor-pointer text-sm text-crm-accent hover:underline"><input type="file" accept="image/jpeg,image/png,image/webp" class="hidden" @change="addPhoto" /> + Add a photo</label>
      </div>

      <!-- Conversation -->
      <div class="bg-white border border-crm-border rounded-2xl p-5 space-y-3" data-portal-messages>
        <h2 class="text-sm font-bold">Messages</h2>
        <p v-if="!t.comments.length" class="text-sm text-crm-muted">No messages yet.</p>
        <div v-for="c in t.comments" :key="c.id" class="rounded-lg p-3 text-sm" :class="c.from === 'customer' ? 'bg-indigo-50/60 ml-8' : 'bg-slate-50 mr-8'">
          <p class="text-xs text-crm-muted">{{ c.name }} · {{ when(c.createdAt, true) }}</p>
          <p class="whitespace-pre-line mt-1">{{ c.body }}</p>
        </div>
        <div v-if="t.can.reply" class="space-y-2">
          <textarea v-model="message" rows="3" maxlength="5000" placeholder="Write a message" class="w-full border border-crm-border rounded-lg p-3 text-sm" data-portal-message />
          <UiButton size="sm" :loading="sending" :disabled="!message.trim()" data-portal-send @click="send">Send</UiButton>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi(); const route = useRoute();
const t = ref(null); const error = ref('');
const message = ref(''); const sending = ref(false); const busy = ref(false);
const stars = ref(0); const feedback = ref(''); const showReopen = ref(false); const reopenReason = ref('');
const VISIT = { SCHEDULED: 'scheduled', CHECKED_IN: 'on site now', COMPLETED: 'completed' };
const when = (d, time = false) => d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) }) : '';
async function load() { try { t.value = await api.get(`/tickets/${route.params.id}`); } catch (err) { error.value = err.data?.message || 'Could not load the request'; } }
onMounted(load);
async function send() { sending.value = true; try { await api.post(`/tickets/${t.value.id}/comments`, { body: message.value }); message.value = ''; await load(); } catch (err) { error.value = err.data?.message || 'Could not send'; } finally { sending.value = false; } }
async function addPhoto(e) { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const fd = new FormData(); fd.append('photo', f); try { await api.post(`/tickets/${t.value.id}/photos`, fd); await load(); } catch (err) { error.value = err.data?.message || 'Could not add the photo'; } }
async function confirmFix() { busy.value = true; try { t.value = await api.post(`/tickets/${t.value.id}/confirm`, stars.value ? { rating: stars.value, comment: feedback.value || undefined } : {}); } catch (err) { error.value = err.data?.message || 'Could not confirm'; } finally { busy.value = false; } }
async function rate() { busy.value = true; try { t.value = await api.post(`/tickets/${t.value.id}/rate`, { rating: stars.value, comment: feedback.value || undefined }); } catch (err) { error.value = err.data?.message || 'Could not send the rating'; } finally { busy.value = false; } }
async function reopen() { busy.value = true; try { t.value = await api.post(`/tickets/${t.value.id}/reopen`, { reason: reopenReason.value }); showReopen.value = false; reopenReason.value = ''; } catch (err) { error.value = err.data?.message || 'Could not reopen'; } finally { busy.value = false; } }
</script>
