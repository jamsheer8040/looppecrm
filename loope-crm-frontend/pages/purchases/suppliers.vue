<template>
  <div class="space-y-6 pb-10">
    <NuxtLink to="/purchases" class="text-sm text-crm-accent">← Purchases</NuxtLink>
    <div class="flex justify-between gap-4"><h1 class="text-2xl font-bold">Supplier Master</h1><UiButton v-if="canManage" @click="open()">New Supplier</UiButton></div>
    <UiInput v-model="search" placeholder="Search suppliers…" @update:model-value="changed" />
    <p v-if="error" role="alert" class="text-crm-danger">{{ error }}</p><p v-if="loading">Loading suppliers…</p>
    <div v-else class="grid md:grid-cols-2 gap-4"><UiCard v-for="supplier in items" :key="supplier.id"><div class="flex justify-between gap-3"><h2 class="font-semibold">{{ supplier.name }}</h2><span v-if="!supplier.isActive" class="text-xs text-crm-muted">Inactive</span></div><p class="text-sm mt-2">{{ supplier.contactName || 'No contact person' }}</p><p class="text-sm text-crm-muted break-words">{{ supplier.email }} {{ supplier.phone }}</p><p class="text-sm whitespace-pre-line mt-2">{{ supplier.address }}</p><UiButton v-if="canManage" class="mt-4" size="sm" variant="secondary" @click="open(supplier)">Edit Supplier</UiButton></UiCard><p v-if="!items.length && !error" class="text-crm-muted">No suppliers found.</p></div>
    <div v-if="total > 20" class="flex items-center justify-end gap-4"><UiButton :disabled="page === 1" variant="secondary" @click="page--; load()">Previous</UiButton><span>{{ page }} / {{ Math.ceil(total / 20) }}</span><UiButton :disabled="page * 20 >= total" variant="secondary" @click="page++; load()">Next</UiButton></div>
    <UiModal v-model="show" :title="editing ? 'Edit Supplier' : 'New Supplier'"><div class="space-y-4"><UiInput v-model="form.name" label="Supplier Name"/><UiInput v-model="form.contactName" label="Contact Person"/><UiInput v-model="form.email" type="email" label="Email"/><UiInput v-model="form.phone" label="Phone"/><label class="block text-sm">Address<textarea v-model="form.address" rows="3" class="w-full border rounded-lg p-3 mt-1" maxlength="2000"/></label><label class="flex gap-2 text-sm"><input v-model="form.isActive" type="checkbox">Active supplier</label><p v-if="saveError" role="alert" class="text-crm-danger">{{ saveError }}</p></div><template #footer><UiButton variant="secondary" :disabled="saving" @click="show = false">Cancel</UiButton><UiButton :loading="saving" @click="save">Save Supplier</UiButton></template></UiModal>
  </div>
</template>
<script setup>
definePageMeta({ middleware: 'auth' });
const api = useApi(), auth = useAuthStore(); const canManage = computed(() => auth.hasPermission('purchases', 'suppliers'));
const items = ref([]), total = ref(0), page = ref(1), search = ref(''), error = ref(''), loading = ref(false), show = ref(false), editing = ref(null), saving = ref(false), saveError = ref(''); const form = reactive({});
let timer, sequence = 0;
function changed() { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load(); }, 250); }
async function load() { const current = ++sequence; loading.value = true; error.value = ''; try { const result = await api.get('/purchases/suppliers', { page: page.value, search: search.value }); if (current === sequence) { items.value = result.items; total.value = result.total; } } catch (e) { if (current === sequence) error.value = e.data?.message || 'Could not load suppliers'; } finally { if (current === sequence) loading.value = false; } }
function open(item) { editing.value = item || null; Object.assign(form, { name: item?.name || '', contactName: item?.contactName || '', email: item?.email || '', phone: item?.phone || '', address: item?.address || '', isActive: item?.isActive ?? true }); saveError.value = ''; show.value = true; }
async function save() { if (saving.value) return; saving.value = true; saveError.value = ''; try { if (editing.value) await api.put(`/purchases/suppliers/${editing.value.id}`, { ...form, expectedRevision: editing.value.revision }); else await api.post('/purchases/suppliers', { ...form }); show.value = false; await load(); } catch (e) { saveError.value = e.data?.message || 'Could not save supplier'; } finally { saving.value = false; } }
onMounted(load); onBeforeUnmount(() => { clearTimeout(timer); sequence++; });
</script>
