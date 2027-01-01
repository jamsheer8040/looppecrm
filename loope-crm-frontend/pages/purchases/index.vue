<template>
  <div class="space-y-6 pb-10">
    <div class="flex flex-wrap justify-between items-center gap-4"><div><h1 class="text-2xl font-bold">Purchase Management</h1><p class="text-sm text-crm-muted mt-1">Purchase orders, approvals and goods receipts.</p></div><div class="flex gap-3"><NuxtLink to="/purchases/price-history"><UiButton variant="secondary">Price History</UiButton></NuxtLink><NuxtLink to="/purchases/suppliers"><UiButton variant="secondary">Suppliers</UiButton></NuxtLink><NuxtLink v-if="auth.hasPermission('purchases', 'create')" to="/purchases/new"><UiButton>New Purchase Order</UiButton></NuxtLink></div></div>
    <div class="bg-white border border-crm-border rounded-xl p-4 flex flex-wrap gap-4"><UiInput v-model="search" placeholder="Search purchase number or supplier…" class="flex-1" @update:model-value="changed"/><UiSelect v-model="status" :options="options" @update:model-value="page = 1; load()" /></div>
    <p v-if="error" role="alert" class="text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>
    <p v-if="loading">Loading purchases…</p>
    <UiCard v-else-if="!items.length && !error"><p class="text-center text-crm-muted py-10">No purchase orders found.</p></UiCard>
    <div v-else class="bg-white border border-crm-border rounded-xl overflow-hidden">
      <div class="px-5 py-3 text-sm text-crm-muted border-b border-crm-border">{{ total }} purchase orders</div>
      <div class="overflow-x-auto"><table class="w-full text-sm text-left min-w-[1250px]"><thead class="bg-crm-raised text-xs text-crm-text-secondary uppercase"><tr><th class="px-4 py-3">PO / Date</th><th class="px-4 py-3">Supplier</th><th class="px-4 py-3">References</th><th class="px-4 py-3">Expected Delivery</th><th class="px-4 py-3">Status</th><th class="px-4 py-3">Received</th><th class="px-4 py-3 text-right">Amount</th><th class="sticky right-0 bg-crm-raised px-4 py-3 text-right border-l border-crm-border">Actions</th></tr></thead>
        <tbody><tr v-for="item in items" :key="item.id" class="border-t border-crm-border" data-po-row>
          <td class="px-4 py-4"><NuxtLink :to="`/purchases/${item.id}`" class="font-semibold text-crm-accent whitespace-nowrap">{{ item.number }}</NuxtLink><p class="mt-1 text-xs text-crm-muted">{{ date(item.createdAt) }}</p><p class="mt-1 text-xs text-crm-muted">{{ item.createdBy.name }}</p></td>
          <td class="px-4 py-4"><p class="font-medium">{{ supplier(item).name }}</p><p class="text-xs text-crm-muted mt-1">{{ supplier(item).contactName || '—' }}</p></td>
          <td class="px-4 py-4"><p>Quote: {{ item.quoteRef || '—' }}</p><p class="text-xs text-crm-muted mt-1">SO: {{ item.salesOrder?.orderNumber || '—' }}</p></td>
          <td class="px-4 py-4 whitespace-nowrap">{{ date(item.expectedDate) }}</td>
          <td class="px-4 py-4"><span class="text-xs rounded-full px-2 py-1 whitespace-nowrap" :class="statusClass(item.status)">{{ label(item.status) }}</span></td>
          <td class="px-4 py-4 whitespace-nowrap"><p>{{ received(item) }} / {{ ordered(item) }}</p><p class="text-xs text-crm-muted mt-1">{{ ordered(item) - received(item) }} outstanding · {{ item.items.length }} lines</p></td>
          <td class="px-4 py-4 text-right whitespace-nowrap"><p class="font-semibold">{{ useCurrencyStore().formatIn(item.currency, item.total) }}</p><p class="text-xs text-crm-muted mt-1">Tax {{ useCurrencyStore().formatIn(item.currency, item.taxTotal) }}</p></td>
          <td class="sticky right-0 bg-white border-l border-crm-border px-4 py-4"><div class="flex justify-end gap-2"><UiButton v-if="auth.hasPermission('purchases', 'edit')" size="sm" variant="secondary" :disabled="item.status !== 'DRAFT' || opening === item.id" :title="item.status !== 'DRAFT' ? 'Only drafts can be edited' : 'Edit purchase order'" @click="edit(item)"><Pencil class="w-4 h-4"/><span>Edit</span></UiButton><UiButton size="sm" variant="secondary" :loading="downloading === item.id" :disabled="!!downloading" @click="download(item)"><Download class="w-4 h-4"/><span>PDF</span></UiButton><UiButton size="sm" variant="secondary" @click="emailId = item.id"><Mail class="w-4 h-4"/><span>Email</span></UiButton></div></td>
        </tr></tbody></table></div>
    </div>
    <div v-if="total > 20" class="flex gap-4 justify-end items-center"><UiButton variant="secondary" :disabled="page === 1" @click="page--; load()">Previous</UiButton><span>{{ page }} / {{ Math.ceil(total / 20) }}</span><UiButton variant="secondary" :disabled="page * 20 >= total" @click="page++; load()">Next</UiButton></div>
    <PurchasesEmailModal :purchase-id="emailId" @close="emailId = ''"/>
    <UiModal :model-value="!!editing" :title="`Edit ${editing?.number || 'Purchase Order'}`" size="xl" @update:model-value="value => { if (!value) editing = null; }"><PurchasesOrderForm v-if="editing" :key="editing.id" :order="editing" @saved="saved"/></UiModal>
  </div>
</template>
<script setup>
import { Download, Pencil, Mail } from 'lucide-vue-next';
definePageMeta({ middleware: 'auth' });
const api = useApi(), auth = useAuthStore(); const items = ref([]), total = ref(0), page = ref(1), search = ref(''), status = ref(''), error = ref(''), loading = ref(false);
const label = value => value.toLowerCase().replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const options = [{ label: 'All purchases', value: '' }, ...['DRAFT','PENDING_APPROVAL','APPROVED','PARTIALLY_RECEIVED','RECEIVED','CANCELLED'].map(value => ({ value, label: label(value) }))];
const emailId = ref('');
const editing = ref(null), opening = ref(''), downloading = ref('');
const date = value => new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai' });
const ordered = item => item.items.reduce((sum, line) => sum + line.quantity, 0), received = item => item.items.reduce((sum, line) => sum + line.received, 0);
const supplier = item => { try { return JSON.parse(item.supplierSnapshot); } catch { return item.supplier; } };
const statusClass = value => value === 'RECEIVED' ? 'bg-emerald-50 text-emerald-700' : value === 'CANCELLED' ? 'bg-red-50 text-red-700' : value === 'DRAFT' ? 'bg-slate-100 text-slate-600' : 'bg-crm-accent/10 text-crm-accent';
async function edit(item) { if (opening.value) return; opening.value = item.id; error.value = ''; try { editing.value = await api.get(`/purchases/${item.id}`); } catch (e) { error.value = e.data?.message || 'Could not open purchase'; } finally { opening.value = ''; } }
async function saved() { editing.value = null; await load(); }
async function download(item) { if (downloading.value) return; downloading.value = item.id; error.value = ''; let url; try { const blob = await api.getBlob(`/purchases/${item.id}/pdf`); url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `${item.number}.pdf`; document.body.appendChild(link); link.click(); link.remove(); } catch (e) { error.value = e.data?.message || 'Could not download PDF'; } finally { downloading.value = ''; if (url) setTimeout(() => URL.revokeObjectURL(url), 10000); } }
let timer, sequence = 0;
function changed() { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load(); }, 250); }
async function load() { const current = ++sequence; loading.value = true; error.value = ''; try { const result = await api.get('/purchases', { page: page.value, search: search.value, status: status.value }); if (current === sequence) { items.value = result.items; total.value = result.total; } } catch (e) { if (current === sequence) error.value = e.data?.message || 'Could not load purchases'; } finally { if (current === sequence) loading.value = false; } }
onMounted(load); onBeforeUnmount(() => { clearTimeout(timer); sequence++; });
</script>

