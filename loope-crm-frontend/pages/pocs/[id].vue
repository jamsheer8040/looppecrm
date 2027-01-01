<template>
  <div class="space-y-6 pb-12">
    <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }} <button type="button" class="underline" @click="load">Refresh</button></p>
    <p v-if="!poc && !error" role="status" class="text-sm text-crm-muted">Loading POC…</p>
    <template v-if="poc">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div><NuxtLink to="/pocs" class="text-xs text-crm-accent">← All POCs</NuxtLink><h1 class="text-2xl font-bold text-crm-text mt-2 break-words">{{ poc.title }}</h1><p class="text-sm text-crm-muted mt-1">{{ statusLabel }} · {{ poc.customer?.name || poc.lead?.company }}</p></div>
        <div class="flex flex-wrap gap-3"><UiFlag type="poc" size="md" :id="poc.id" :label="poc.title" /><template v-if="canEdit">
          <UiButton v-if="poc.status !== 'COMPLETED'" variant="secondary" @click="showEdit = true">Edit POC</UiButton>
          <UiButton v-if="poc.status === 'PLANNED'" :loading="saving" @click="start">Start POC</UiButton>
          <UiButton v-if="poc.status === 'IN_PROGRESS'" @click="showComplete = true">Complete POC</UiButton>
        </template></div>
      </div>
      <TicketsLinked field="pocId" :id="poc.id" :label="poc.title" :offer="{ type: 'POC', text: 'Create POC Ticket', prompt: 'Schedule engineer work for this POC with a ticket.' }" />
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <UiCard title="POC Information" class="lg:col-span-2">
          <dl class="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
            <div><dt class="text-xs text-crm-muted mb-1">Customer / Prospect</dt><dd>{{ poc.customer?.name || poc.lead?.company }}</dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Vendor</dt><dd>{{ poc.vendor?.name }}</dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Expected Start</dt><dd>{{ day(poc.plannedStartDate) }}</dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Planned End</dt><dd>{{ day(poc.plannedEndDate) }}</dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Actual Start</dt><dd>{{ format(poc.startedAt) }}</dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Actual Completion</dt><dd>{{ format(poc.completedAt) }}</dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Assigned To</dt><dd><UiAssigneePicker :person="poc.assignedTo" :can-change="canEdit && poc.status !== 'COMPLETED' && auth.hasPermission('pocs', 'assign') && ['SUPER', 'ADMIN', 'MANAGER'].includes(auth.user?.role)" :save="saveAssignee" /></dd></div>
            <div><dt class="text-xs text-crm-muted mb-1">Created By</dt><dd>{{ poc.createdBy?.name }}</dd></div>
          </dl>
          <p v-if="poc.description" class="text-sm whitespace-pre-wrap break-words text-crm-text-secondary mt-5">{{ poc.description }}</p>
          <NuxtLink v-if="sourceLink" :to="sourceLink" class="inline-block text-xs text-crm-accent mt-5">Source: {{ poc.sourceLabel }} →</NuxtLink>
          <p class="text-xs text-crm-muted mt-4">Dates use Dubai time. End-date reminders: one day before and on the due date.</p>
        </UiCard>
        <UiCard title="POC Timeline"><PocsProgress :poc="poc" /></UiCard>
      </div>
      <UiCard v-if="poc.status === 'COMPLETED'" title="Completion Outcome">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-5"><div><p class="text-xs text-crm-muted">Closing Probability</p><p class="text-2xl font-bold text-crm-accent mt-1">{{ poc.closingProbability }}%</p></div><div><p class="text-xs text-crm-muted">Expected Closing Date</p><p class="text-sm mt-2">{{ poc.closingDateUnspecified ? 'Unspecified' : day(poc.expectedClosingDate) }}</p></div></div>
        <p class="text-xs text-crm-muted mt-5">Customer Feedback</p><p class="text-sm whitespace-pre-wrap break-words mt-2">{{ poc.customerFeedback }}</p>
      </UiCard>
      <UiCard title="Comments & History">
        <div v-if="canEdit" class="space-y-3 mb-6"><textarea v-model="comment" placeholder="Add a comment on this POC…" rows="3" maxlength="5000" :disabled="commentSaving" class="w-full border border-crm-border rounded-lg p-3 text-sm" /><UiButton size="sm" :disabled="!comment.trim()" :loading="commentSaving" @click="addComment">Add Comment</UiButton></div>
        <div v-for="event in poc.events" :key="event.id" class="py-4 border-b border-crm-border last:border-0"><p class="text-sm whitespace-pre-wrap break-words">{{ event.message }}</p><p class="text-xs text-crm-muted mt-2">{{ event.actor?.name }} · {{ format(event.createdAt) }} · {{ event.kind }}</p></div>
      </UiCard>
      <PocsFormModal v-model="showEdit" :poc="poc" @saved="load" />
      <UiModal v-model="showComplete" title="Complete POC">
        <div class="space-y-4"><div><label class="text-sm text-crm-text-secondary">Customer Feedback (required)</label><textarea v-model="outcome.customerFeedback" maxlength="5000" rows="4" :disabled="saving" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" /></div>
          <UiInput v-model="outcome.closingProbability" label="Closing Probability (%)" type="number" min="0" max="100" step="1" :disabled="saving" />
          <label class="flex items-center gap-2 text-sm"><input v-model="outcome.closingDateUnspecified" type="checkbox" :disabled="saving" @change="outcome.expectedClosingDate = ''" />Expected closing date is unspecified</label>
          <UiInput v-if="!outcome.closingDateUnspecified" v-model="outcome.expectedClosingDate" label="Expected Closing Date (Dubai)" type="date" :min="dubaiToday()" :disabled="saving" />
          <p v-if="completeError" role="alert" class="text-sm text-crm-danger">{{ completeError }}</p>
        </div>
        <template #footer><UiButton variant="secondary" :disabled="saving" @click="showComplete = false">Cancel</UiButton><UiButton :loading="saving" @click="complete">Confirm Completion</UiButton></template>
      </UiModal>
    </template>
  </div>
</template>
<script setup>
import { dubaiToday } from '~/utils/leadDates';
definePageMeta({ middleware: 'auth' });
const route = useRoute(); const auth = useAuthStore(); const api = useApi();
const poc = ref(null); const error = ref(''); const saving = ref(false); const showEdit = ref(false); const showComplete = ref(false); const completeError = ref('');
const comment = ref(''); const commentSaving = ref(false); let commentRequest = null;
const outcome = reactive({ customerFeedback: '', closingProbability: '', closingDateUnspecified: true, expectedClosingDate: '' });
const canEdit = computed(() => auth.hasPermission('pocs', 'edit'));
const statusLabel = computed(() => ({ PLANNED: 'Planned', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed' }[poc.value?.status]));
const sourceLink = computed(() => { const path = { LEAD: 'leads', DEAL: 'deals', QUOTE: 'quotes', SALES_ORDER: 'orders' }[poc.value?.sourceType]; return path && poc.value.sourceId ? `/${path}/${poc.value.sourceId}` : ''; });
const day = value => value?.slice(0, 10) || '—';
const format = value => value ? new Date(value).toLocaleString('en-GB', { timeZone: 'Asia/Dubai' }) : 'Not yet';
async function load() { error.value = ''; try { poc.value = await api.get(`/pocs/${route.params.id}`); } catch (err) { poc.value = null; error.value = err.data?.message || 'Could not load POC'; } }
async function saveAssignee(assignedToId) { poc.value = await api.patch(`/pocs/${poc.value.id}/assignee`, { assignedToId, expectedRevision: poc.value.revision }); }
async function start() { if (saving.value) return; saving.value = true; error.value = ''; try { poc.value = await api.post(`/pocs/${poc.value.id}/start`, { expectedRevision: poc.value.revision }); } catch (err) { error.value = err.data?.message || 'Could not start POC'; } finally { saving.value = false; } }
async function complete() {
  if (saving.value) return;
  if (!outcome.customerFeedback.trim() || outcome.closingProbability === '' || (!outcome.closingDateUnspecified && !outcome.expectedClosingDate)) { completeError.value = 'Enter feedback, closing probability and either a closing date or Unspecified.'; return; }
  saving.value = true; completeError.value = '';
  try { poc.value = await api.post(`/pocs/${poc.value.id}/complete`, { ...outcome, closingProbability: Number(outcome.closingProbability), expectedClosingDate: outcome.closingDateUnspecified ? null : outcome.expectedClosingDate, expectedRevision: poc.value.revision }); showComplete.value = false; }
  catch (err) { completeError.value = err.data?.message || 'Could not complete POC'; }
  finally { saving.value = false; }
}
async function addComment() {
  if (commentSaving.value || !comment.value.trim()) return;
  if (commentRequest && commentRequest.message !== comment.value.trim()) { error.value = 'Refresh the page before changing a comment that may already have been saved.'; return; }
  commentRequest ||= { message: comment.value.trim(), requestKey: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}` };
  commentSaving.value = true; error.value = '';
  try { await api.post(`/pocs/${poc.value.id}/comments`, commentRequest); comment.value = ''; commentRequest = null; await load(); }
  catch (err) { error.value = err.data?.message || 'Could not save comment'; if (err.status === 400) commentRequest = null; }
  finally { commentSaving.value = false; }
}
onMounted(load);
</script>
