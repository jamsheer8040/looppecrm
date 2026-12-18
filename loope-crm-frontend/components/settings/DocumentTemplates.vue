<template>
  <div class="space-y-8 max-w-5xl" data-document-templates>
    <div>
      <h2 class="text-2xl font-bold text-crm-text">Document Templates</h2>
      <p class="text-sm text-crm-muted mt-1">Choose the default layout for each document. Company details, logo and bank details come from Company Settings.</p>
    </div>

    <div v-if="loading" class="space-y-3"><UiSkeleton class="h-40 w-full" /><UiSkeleton class="h-40 w-full" /></div>
    <p v-else-if="error" class="text-sm text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>

    <section v-for="type in types" v-else :key="type.id" class="space-y-4" :data-document-type="type.id">
      <div class="pb-2 border-b border-crm-border flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider">{{ type.name }}</h3>
          <p class="text-xs text-crm-muted mt-1">{{ type.description }}</p>
        </div>
        <span class="text-xs text-crm-muted">{{ type.templates.length }} template{{ type.templates.length === 1 ? '' : 's' }}</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button v-for="t in type.templates" :key="t.id" type="button"
          class="text-left rounded-xl border p-3 transition-colors disabled:cursor-wait"
          :class="type.defaultTemplate === t.id ? 'border-crm-accent bg-indigo-50/60 ring-2 ring-crm-accent/20' : 'border-crm-border hover:border-crm-accent/50'"
          :aria-pressed="type.defaultTemplate === t.id" :disabled="saving === type.id" :data-template="`${type.id}:${t.id}`"
          @click="setDefault(type, t)">
          <DocumentsTemplatePreview :variant="t.id" :document-type="type.id" :company="companyProfile" :logo-url="logoUrl" class="mb-3" />
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-semibold text-crm-text">{{ t.name }}</span>
            <span v-if="type.defaultTemplate === t.id" class="inline-flex items-center gap-1 rounded-full bg-crm-accent/10 px-2 py-0.5 text-[10px] font-bold text-crm-accent"><CheckCircle2 class="w-3 h-3" />Default</span>
          </div>
          <p class="text-xs text-crm-muted mt-1">{{ t.description }}</p>
        </button>
      </div>
    </section>

    <p v-if="!loading && !error" class="text-xs text-crm-muted">New templates (for example a Proforma or Arabic layout) appear here when they are added.</p>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { CheckCircle2 } from 'lucide-vue-next';

const api = useApi();
const toast = useToast();
const types = ref([]);
const companyProfile = ref(null);
const logoUrl = ref('/api/company-logo');
const loading = ref(true);
const error = ref('');
const saving = ref('');

async function load() {
  loading.value = true; error.value = '';
  try {
    const [tpls, company] = await Promise.all([
      api.get('/document-templates'),
      api.get('/settings/company').catch(() => null)
    ]);
    types.value = tpls;
    companyProfile.value = company;
    logoUrl.value = `/api/company-logo?v=${Date.now()}`;
  }
  catch (err) { error.value = err.data?.message || 'Could not load document templates.'; }
  finally { loading.value = false; }
}

async function setDefault(type, template) {
  if (type.defaultTemplate === template.id) return;
  saving.value = type.id;
  try {
    types.value = await api.put(`/settings/document-templates/${type.id}`, { templateId: template.id });
    toast.showSuccess(`${template.name} is now the default ${type.name.toLowerCase()} template`);
  } catch (err) {
    toast.showError(err.data?.message || 'Could not save the default template');
  } finally { saving.value = ''; }
}

onMounted(load);
</script>
