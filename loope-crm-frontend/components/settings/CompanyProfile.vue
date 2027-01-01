<template>
  <div class="space-y-8 max-w-4xl" data-company-settings>
    <div>
      <h2 class="text-2xl font-bold text-crm-text">Company Settings</h2>
      <p class="text-sm text-crm-muted mt-1">Shown on quotations, purchase orders and other documents.</p>
    </div>

    <div v-if="loading" class="space-y-3"><UiSkeleton class="h-24 w-full" /><UiSkeleton class="h-48 w-full" /></div>
    <p v-else-if="loadError" class="text-sm text-crm-danger">{{ loadError }} <button class="underline" @click="load">Retry</button></p>

    <form v-else class="space-y-10" @submit.prevent="save">
      <!-- Logo -->
      <section class="space-y-4">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Logo</h3>
        <div class="flex flex-wrap items-center gap-6">
          <div class="w-48 h-24 rounded-xl border border-crm-border bg-white flex items-center justify-center p-3">
            <img :src="logoSrc" alt="Company logo" class="max-w-full max-h-full object-contain" data-company-logo />
          </div>
          <div class="space-y-2">
            <div class="flex flex-wrap gap-2">
              <UiButton type="button" variant="secondary" size="sm" :loading="uploading" @click="fileInput?.click()">Upload logo</UiButton>
              <UiButton v-if="profile.logoFile" type="button" variant="ghost" size="sm" class="text-rose-600 hover:bg-rose-50" @click="removeLogo">Use default</UiButton>
            </div>
            <p class="text-xs text-crm-muted">PNG or JPEG, up to 2 MB. A wide logo with a transparent background looks best.</p>
            <input ref="fileInput" type="file" accept="image/png,image/jpeg" class="hidden" @change="uploadLogo" />
          </div>
        </div>
      </section>

      <!-- Company details -->
      <section class="space-y-4">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Company Details</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UiInput v-model="form.name" label="Company Name" required />
          <UiInput v-model="form.trn" label="TRN (Tax Registration Number)" />
          <UiInput v-model="form.address" label="Address (document header)" placeholder="Al Garhoud, Dubai, UAE" />
          <UiInput v-model="form.officeAddress" label="Full Office Address (document footer)" />
          <UiInput v-model="form.phone" label="Phone" />
          <UiInput v-model="form.email" label="Email" type="email" />
          <UiInput v-model="form.website" label="Website" placeholder="www.example.com" />
        </div>
      </section>

      <!-- Bank details -->
      <section class="space-y-4">
        <div class="pb-2 border-b border-crm-border">
          <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider">Bank Details</h3>
          <p class="text-xs text-crm-muted mt-1">When filled in, quotations show a Bank Details box for payment.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UiInput v-model="form.bankName" label="Bank Name" />
          <UiInput v-model="form.bankAccountName" label="Account Name" />
          <UiInput v-model="form.bankAccountNumber" label="Account Number" />
          <UiInput v-model="form.bankIban" label="IBAN" />
          <UiInput v-model="form.bankSwift" label="SWIFT / BIC" />
          <UiInput v-model="form.bankBranch" label="Branch" />
        </div>
      </section>

      <!-- Document defaults -->
      <section class="space-y-4">
        <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider pb-2 border-b border-crm-border">Document Defaults</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UiInput v-model.number="form.vatRate" label="VAT Rate (%)" type="number" min="0" max="100" step="0.01" />
          <UiInput v-model="form.defaultPaymentTerms" label="Default Payment Terms" placeholder="30 Days" />
        </div>
        <div>
          <label class="block text-sm font-medium text-crm-text-secondary mb-1" for="quote-terms">Quotation Terms &amp; Conditions</label>
          <textarea id="quote-terms" v-model="form.quoteTerms" rows="5" maxlength="4000"
            class="w-full bg-white border border-crm-border rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
            placeholder="One term per line. Leave empty to use the standard terms (payment terms, VAT, cheques in favour of the company)."></textarea>
        </div>
      </section>

      <p v-if="saveError" class="text-sm text-crm-danger" role="alert">{{ saveError }}</p>
      <div class="flex justify-end">
        <UiButton type="submit" :loading="saving">Save Company Settings</UiButton>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';

const api = useApi();
const toast = useToast();
const fields = ['name', 'trn', 'address', 'officeAddress', 'phone', 'email', 'website', 'bankName', 'bankAccountName', 'bankAccountNumber', 'bankIban', 'bankSwift', 'bankBranch', 'vatRate', 'defaultPaymentTerms', 'quoteTerms'];
const loading = ref(true);
const loadError = ref('');
const saving = ref(false);
const saveError = ref('');
const uploading = ref(false);
const fileInput = ref(null);
const profile = ref({});
const form = reactive(Object.fromEntries(fields.map(f => [f, ''])));
const logoVersion = ref(Date.now());
const logoSrc = computed(() => `${useRuntimeConfig().public.apiBase}/company-logo?v=${logoVersion.value}`);

function apply(data) {
  profile.value = data || {};
  for (const f of fields) form[f] = data?.[f] ?? '';
}

async function load() {
  loading.value = true; loadError.value = '';
  try { apply(await api.get('/settings/company')); }
  catch (err) { loadError.value = err.data?.message || 'Could not load company settings.'; }
  finally { loading.value = false; }
}

async function save() {
  saving.value = true; saveError.value = '';
  try {
    apply(await api.put('/settings/company', { ...form, vatRate: Number(form.vatRate) }));
    useState('company-vat-rate').value = Number(form.vatRate);
    toast.showSuccess('Company settings saved');
  } catch (err) {
    saveError.value = err.data?.message || 'Could not save company settings.';
  } finally { saving.value = false; }
}

async function uploadLogo(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { toast.showError('The logo must be 2 MB or smaller'); return; }
  const fd = new FormData(); fd.append('logo', file);
  uploading.value = true;
  try { apply(await api.put('/settings/company/logo', fd)); logoVersion.value = Date.now(); toast.showSuccess('Logo updated'); }
  catch (err) { toast.showError(err.data?.message || 'Could not upload the logo'); }
  finally { uploading.value = false; }
}

async function removeLogo() {
  try { apply(await api.del('/settings/company/logo')); logoVersion.value = Date.now(); toast.showSuccess('Default logo restored'); }
  catch (err) { toast.showError(err.data?.message || 'Could not remove the logo'); }
}

onMounted(load);
</script>
