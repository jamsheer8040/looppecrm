<template>
  <div class="space-y-4 pb-16 max-w-2xl mx-auto" data-job>
    <NuxtLink to="/engineer" class="text-xs text-crm-muted hover:underline">← My Jobs</NuxtLink>
    <div v-if="loading && !v" class="space-y-3"><UiSkeleton class="h-32 w-full" /><UiSkeleton class="h-48 w-full" /></div>
    <p v-else-if="error && !v" role="alert" class="text-sm text-crm-danger">{{ error }}</p>

    <template v-else-if="v">
      <!-- Job -->
      <div class="bg-white border border-crm-border rounded-2xl p-4 space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-crm-muted">{{ v.ticket.ticketNumber }} · {{ typeLabel(v.ticket.type) }}</span>
          <span class="text-xs font-semibold px-2 py-0.5 rounded-full" :class="VISIT[v.status].cls" data-visit-status>{{ VISIT[v.status].label }}</span>
          <span class="text-xs font-semibold" :class="priorityMeta(v.ticket.priority).cls">{{ priorityMeta(v.ticket.priority).label }}</span>
        </div>
        <h1 class="text-lg font-bold text-crm-text">{{ v.ticket.title }}</h1>
        <p class="text-sm text-crm-text-secondary whitespace-pre-line">{{ v.ticket.description || 'No description.' }}</p>
        <p v-if="v.notes" class="text-xs text-amber-800 bg-amber-50 rounded-lg p-2 whitespace-pre-line">{{ v.notes }}</p>
        <dl class="text-sm grid grid-cols-1 gap-1.5 pt-2 border-t border-crm-border">
          <div><dt class="inline text-crm-muted">Customer: </dt><dd class="inline">{{ v.ticket.customer?.name || '—' }}</dd></div>
          <div v-if="v.ticket.siteAddress"><dt class="inline text-crm-muted">Site: </dt><dd class="inline">{{ v.ticket.siteAddress }}</dd>
            <a :href="`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v.ticket.siteAddress)}`" target="_blank" rel="noopener" class="ml-2 text-crm-accent text-xs underline">Map</a></div>
          <div v-if="v.ticket.contactName || v.ticket.contactPhone"><dt class="inline text-crm-muted">Contact: </dt><dd class="inline">{{ v.ticket.contactName }}</dd>
            <a v-if="v.ticket.contactPhone" :href="`tel:${v.ticket.contactPhone}`" class="ml-2 text-crm-accent underline">{{ v.ticket.contactPhone }}</a></div>
          <div v-if="equipment"><dt class="inline text-crm-muted">Equipment: </dt><dd class="inline">{{ equipment }}</dd></div>
          <div v-if="v.ticket.warrantyStatus"><dt class="inline text-crm-muted">Cover: </dt><dd class="inline">{{ WARRANTY[v.ticket.warrantyStatus] }}</dd></div>
          <div><dt class="inline text-crm-muted">Scheduled: </dt><dd class="inline">{{ dateTime(v.scheduledAt) }} ({{ v.durationMins }} min)</dd></div>
        </dl>
      </div>

      <!-- Check in -->
      <div v-if="v.status === 'SCHEDULED' && v.canWork" class="bg-white border border-crm-border rounded-2xl p-4 space-y-2">
        <UiButton class="w-full" :loading="busy" data-check-in @click="checkIn">Check in on site</UiButton>
        <p class="text-xs text-crm-muted text-center">Your location is recorded if you allow it.</p>
      </div>

      <!-- On site -->
      <template v-if="v.status === 'CHECKED_IN' || v.status === 'COMPLETED'">
        <div class="bg-white border border-crm-border rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between"><h2 class="text-sm font-bold text-crm-text">Photos</h2><span class="text-xs text-crm-muted">{{ v.attachments.length }} / 20</span></div>
          <div v-if="v.attachments.length" class="grid grid-cols-3 gap-2">
            <div v-for="p in v.attachments" :key="p.id" class="relative">
              <VisitsPhotoThumb :photo="p" />
              <button v-if="v.status === 'CHECKED_IN' && v.canWork" type="button" class="absolute right-1 top-1 bg-white/90 rounded-full w-6 h-6 text-xs" aria-label="Remove photo" @click="removePhoto(p)">✕</button>
            </div>
          </div>
          <div v-if="v.status === 'CHECKED_IN' && v.canWork" class="flex flex-wrap gap-2">
            <label v-for="k in [['BEFORE', 'Before photo'], ['AFTER', 'After photo']]" :key="k[0]" class="cursor-pointer text-sm px-3 py-2 rounded-lg border border-crm-border hover:border-crm-accent/50">
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" class="hidden" :data-photo="k[0]" @change="upload($event, k[0])" /> + {{ k[1] }}
            </label>
            <span v-if="uploading" class="text-xs text-crm-muted self-center">Uploading…</span>
          </div>
        </div>

        <div class="bg-white border border-crm-border rounded-2xl p-4 space-y-3">
          <h2 class="text-sm font-bold text-crm-text">Parts used</h2>
          <p v-if="!v.parts.length" class="text-xs text-crm-muted">None recorded.</p>
          <div v-for="p in v.parts" :key="p.id" class="flex items-center justify-between gap-2 text-sm border-b border-crm-border/60 pb-1.5">
            <span>{{ p.description }} × {{ Number(p.quantity) }}<span v-if="p.billable" class="ml-1 text-xs text-amber-700">billable</span></span>
            <button v-if="v.status === 'CHECKED_IN' && v.canWork" type="button" class="text-xs text-crm-muted hover:text-crm-danger" @click="removePart(p)">Remove</button>
          </div>
          <div v-if="v.status === 'CHECKED_IN' && v.canWork" class="grid grid-cols-12 gap-2 items-end">
            <UiInput v-model="part.description" label="Part" class="col-span-12 sm:col-span-7" data-part-name />
            <UiInput v-model="part.quantity" type="number" min="0.01" step="0.01" label="Qty" class="col-span-4 sm:col-span-2" />
            <label class="col-span-4 sm:col-span-2 flex items-center gap-1 text-xs pb-2"><input v-model="part.billable" type="checkbox" /> Billable</label>
            <UiButton class="col-span-4 sm:col-span-1" size="sm" variant="secondary" :disabled="!part.description.trim()" data-add-part @click="addPart">Add</UiButton>
          </div>
        </div>
      </template>

      <!-- Check out -->
      <div v-if="v.status === 'CHECKED_IN' && v.canWork" class="bg-white border border-crm-border rounded-2xl p-4 space-y-3" data-check-out-form>
        <h2 class="text-sm font-bold text-crm-text">Finish the visit</h2>
        <div><label class="text-sm text-crm-text-secondary">Work done</label><textarea v-model="out.workDone" rows="4" maxlength="5000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" data-work-done /></div>
        <div class="flex flex-wrap gap-2">
          <label class="flex items-center gap-2 text-sm px-3 py-2 rounded-lg border cursor-pointer" :class="out.outcome === 'RESOLVED' ? 'border-emerald-400 bg-emerald-50' : 'border-crm-border'"><input v-model="out.outcome" type="radio" value="RESOLVED" /> Issue resolved</label>
          <label class="flex items-center gap-2 text-sm px-3 py-2 rounded-lg border cursor-pointer" :class="out.outcome === 'FOLLOW_UP' ? 'border-amber-400 bg-amber-50' : 'border-crm-border'"><input v-model="out.outcome" type="radio" value="FOLLOW_UP" /> Another visit needed</label>
        </div>
        <UiInput v-model="out.signedByName" label="Customer name (signing)" data-signer />
        <VisitsSignaturePad v-model="out.signature" />
        <p v-if="checkoutError" role="alert" class="text-sm text-crm-danger">{{ checkoutError }}</p>
        <UiButton class="w-full" :loading="busy" :disabled="!out.workDone.trim() || !out.outcome" data-check-out @click="checkOut">Check out</UiButton>
      </div>

      <!-- Done -->
      <div v-if="v.status === 'COMPLETED'" class="bg-white border border-crm-border rounded-2xl p-4 space-y-2" data-visit-done>
        <p class="text-sm font-semibold" :class="v.outcome === 'RESOLVED' ? 'text-emerald-700' : 'text-amber-700'">{{ v.outcome === 'RESOLVED' ? 'Visit completed — issue resolved' : 'Visit completed — another visit needed' }}</p>
        <p class="text-sm text-crm-text-secondary whitespace-pre-line">{{ v.workDone }}</p>
        <p class="text-xs text-crm-muted">On site {{ dateTime(v.checkInAt) }} – {{ dateTime(v.checkOutAt) }}<span v-if="v.signedByName"> · signed by {{ v.signedByName }}</span></p>
        <UiButton variant="secondary" size="sm" :loading="downloading" @click="report">Service report (PDF)</UiButton>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { typeLabel, priorityMeta, dateTime } from '~/utils/tickets';
definePageMeta({ middleware: 'auth' });
const api = useApi(); const route = useRoute(); const toast = useToast();
const v = ref(null); const loading = ref(true); const error = ref(''); const busy = ref(false); const uploading = ref(false); const downloading = ref(false); const checkoutError = ref('');
const part = reactive({ description: '', quantity: 1, billable: false });
const out = reactive({ workDone: '', outcome: '', signedByName: '', signature: '' });
const VISIT = { SCHEDULED: { label: 'Scheduled', cls: 'bg-sky-50 text-sky-700' }, CHECKED_IN: { label: 'On site', cls: 'bg-amber-50 text-amber-700' }, COMPLETED: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-700' }, CANCELLED: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500' } };
const WARRANTY = { IN_WARRANTY: 'In warranty', OUT_OF_WARRANTY: 'Out of warranty (billable)', AMC: 'AMC contract' };
const equipment = computed(() => { const t = v.value?.ticket; return t ? [t.contractAsset?.description || t.product?.name, t.contractAsset?.serialNumber || t.serialNumber, t.contractAsset?.location].filter(Boolean).join(' · ') : ''; });

async function load() {
  try { v.value = await api.get(`/visits/${route.params.id}`); error.value = ''; }
  catch (err) { error.value = err.data?.message || 'Could not load this job'; }
  finally { loading.value = false; }
}
onMounted(load);

// Location is optional: a refusal or timeout still lets the engineer continue.
const locate = () => new Promise(resolve => {
  if (!navigator.geolocation) return resolve({});
  navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
});

async function checkIn() {
  busy.value = true;
  try { await api.post(`/visits/${v.value.id}/check-in`, await locate()); toast.showSuccess('Checked in'); await load(); }
  catch { /* toast shown */ } finally { busy.value = false; }
}
async function upload(e, kind) {
  const file = e.target.files?.[0]; e.target.value = '';
  if (!file) return;
  uploading.value = true;
  try { const fd = new FormData(); fd.append('kind', kind); fd.append('photo', file); await api.post(`/visits/${v.value.id}/photos`, fd); await load(); }
  catch { /* toast shown */ } finally { uploading.value = false; }
}
async function removePhoto(p) { try { await api.del(`/visit-photos/${p.id}`); await load(); } catch { /* toast shown */ } }
async function addPart() {
  try { await api.post(`/visits/${v.value.id}/parts`, { description: part.description, quantity: Number(part.quantity) || 1, billable: part.billable }); Object.assign(part, { description: '', quantity: 1, billable: false }); await load(); }
  catch { /* toast shown */ }
}
async function removePart(p) { try { await api.del(`/visit-parts/${p.id}`); await load(); } catch { /* toast shown */ } }
async function checkOut() {
  checkoutError.value = '';
  if (out.signature && !out.signedByName.trim()) { checkoutError.value = 'Enter the name of the person signing'; return; }
  busy.value = true;
  try {
    await api.post(`/visits/${v.value.id}/check-out`, { ...(await locate()), workDone: out.workDone, outcome: out.outcome, ...(out.signedByName.trim() ? { signedByName: out.signedByName.trim() } : {}), ...(out.signature ? { signature: out.signature } : {}) });
    toast.showSuccess('Visit completed'); await load();
  } catch (err) { checkoutError.value = err.data?.message || 'Could not check out'; } finally { busy.value = false; }
}
async function report() {
  downloading.value = true;
  try {
    const blob = await api.getBlob(`/visits/${v.value.id}/report.pdf`);
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `Service_Report_${v.value.ticket.ticketNumber}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch { toast.showError('Could not download the report'); } finally { downloading.value = false; }
}
</script>
