<template>
  <div class="max-w-2xl space-y-4" data-portal-new-ticket>
    <NuxtLink to="/portal/tickets" class="text-xs text-crm-muted hover:underline">← My requests</NuxtLink>
    <h1 class="text-2xl font-bold">Raise a request</h1>
    <div class="bg-white border border-crm-border rounded-2xl p-5 space-y-4">
      <div v-if="activeContracts.length" class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button v-for="o in kinds" :key="o.value" type="button" class="text-left rounded-lg border p-3" :class="type === o.value ? 'border-crm-accent bg-indigo-50/60 ring-2 ring-crm-accent/20' : 'border-crm-border'" :data-kind="o.value" @click="type = o.value">
          <span class="text-sm font-semibold">{{ o.label }}</span><span class="block text-xs text-crm-muted">{{ o.hint }}</span>
        </button>
      </div>
      <template v-if="type === 'AMC_CALL'">
        <UiSelect v-model="contractId" label="Contract" :options="activeContracts.map(c => ({ label: `${c.contractNumber} · ${c.title}`, value: c.id }))" />
        <div v-if="contract" class="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="How should we help?">
          <button v-for="m in modes" :key="m.value" type="button" class="text-left rounded-lg border p-3" :aria-pressed="callMode === m.value" :class="callMode === m.value ? 'border-crm-accent bg-indigo-50/60 ring-2 ring-crm-accent/20' : 'border-crm-border'" :data-mode="m.value" @click="callMode = m.value">
            <span class="text-sm font-semibold">{{ m.label }}</span><span class="block text-xs text-crm-muted">{{ m.hint }}</span>
            <span class="block text-xs mt-1" :class="m.usedUp ? 'text-amber-700 font-semibold' : 'text-crm-text-secondary'">{{ m.text }}</span>
          </button>
        </div>
        <p v-if="chosenMode?.usedUp" class="text-xs text-amber-700 font-semibold" data-portal-allowance>Everything included in your contract for this is used — this call will be charged.</p>
        <UiSelect v-if="assets.length" v-model="assetId" label="Equipment (optional)" placeholder="Not sure / general" :options="assets.map(a => ({ label: [a.description, a.serialNumber, a.location].filter(Boolean).join(' · '), value: a.id }))" />
      </template>
      <UiInput v-model="title" label="Subject" maxlength="200" placeholder="e.g. Camera 4 shows no picture" />
      <div><label class="text-sm text-crm-text-secondary">What is happening?</label><textarea v-model="description" rows="5" maxlength="5000" class="w-full border border-crm-border rounded-lg p-3 text-sm mt-1" /></div>
      <UiSelect v-model="priority" label="How urgent is it?" :options="urgency" />
      <div>
        <label class="text-sm text-crm-text-secondary">Photos (optional, up to 5)</label>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple class="block mt-1 text-sm" data-portal-photos @change="pick" />
        <p v-if="photos.length" class="text-xs text-crm-muted mt-1">{{ photos.length }} photo{{ photos.length === 1 ? '' : 's' }} selected</p>
      </div>
      <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }}</p>
      <UiButton :loading="busy" :disabled="!title.trim() || !description.trim() || (type === 'AMC_CALL' && !contractId)" data-portal-submit @click="submit">Send request</UiButton>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { allowanceRows } from '~/utils/contracts';
definePageMeta({ layout: 'portal', middleware: 'portal' });
const api = usePortalApi(); const route = useRoute();
const kinds = [{ value: 'SUPPORT', label: 'Support / complaint', hint: 'A problem with something we supplied' }, { value: 'AMC_CALL', label: 'Maintenance call', hint: 'Under your maintenance contract' }];
const urgency = [{ label: 'Low — when convenient', value: 'LOW' }, { label: 'Normal', value: 'MEDIUM' }, { label: 'Urgent — affects our work', value: 'HIGH' }, { label: 'Critical — system down', value: 'CRITICAL' }];
const contracts = ref([]); const type = ref('SUPPORT'); const contractId = ref(''); const contract = ref(null); const assetId = ref('');
const callMode = ref('REMOTE');
const modes = computed(() => {
  if (!contract.value) return [];
  const rows = allowanceRows(contract.value.usage);
  return [{ value: 'REMOTE', label: 'Remote help', hint: 'By phone or online' }, { value: 'ONSITE', label: 'Onsite visit', hint: 'An engineer comes to you' }].map(m => {
    const r = rows.find(x => x.key === m.value) || rows[0];
    return { ...m, usedUp: r.usedUp, text: r.limited ? r.text : 'Unlimited' };
  });
});
const chosenMode = computed(() => modes.value.find(m => m.value === callMode.value));
const title = ref(''); const description = ref(''); const priority = ref('MEDIUM'); const photos = ref([]);
const busy = ref(false); const error = ref('');
const activeContracts = computed(() => contracts.value.filter(c => ['ACTIVE', 'EXPIRING'].includes(c.status)));
const assets = computed(() => contract.value?.assets || []);
onMounted(async () => {
  try { contracts.value = await api.get('/contracts'); } catch { contracts.value = []; }
  const q = String(route.query.contract || '');
  if (activeContracts.value.length) { type.value = 'AMC_CALL'; contractId.value = activeContracts.value.some(c => c.id === q) ? q : activeContracts.value[0].id; }
});
watch(contractId, async id => { contract.value = null; assetId.value = ''; if (id) try { contract.value = await api.get(`/contracts/${id}`); } catch { contract.value = null; } });
function pick(e) { photos.value = [...(e.target.files || [])].slice(0, 5); }
async function submit() {
  error.value = ''; busy.value = true;
  try {
    const body = { type: type.value, title: title.value, description: description.value, priority: priority.value, ...(type.value === 'AMC_CALL' ? { contractId: contractId.value, callMode: callMode.value, ...(assetId.value ? { contractAssetId: assetId.value } : {}) } : {}) };
    const t = await api.post('/tickets', body);
    for (const f of photos.value) { const fd = new FormData(); fd.append('photo', f); try { await api.post(`/tickets/${t.id}/photos`, fd); } catch { /* the request is saved; a photo may be skipped */ } }
    navigateTo(`/portal/tickets/${t.id}?new=1`);
  } catch (err) { error.value = err.data?.message || 'Could not send the request'; }
  finally { busy.value = false; }
}
</script>
