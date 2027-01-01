<template>
  <div class="space-y-5">
    <p v-if="loading">Loading purchase form…</p><p v-if="error" role="alert" class="text-crm-danger">{{ error }}</p>
    <div class="grid md:grid-cols-2 gap-5"><div><UiInput :model-value="poNumber" label="PO Number" readonly placeholder="Loading PO number…"/><p v-if="!order" class="text-xs text-crm-muted mt-1">Next available number; confirmed when the draft is saved.</p></div><UiInput v-model="form.quoteRef" label="Quote Ref (optional)" maxlength="200" placeholder="Enter quotation reference"/></div>
    <div v-if="sourceNumber || order?.salesOrder" class="bg-crm-accent/10 rounded-lg p-3 text-sm">From Sales Order {{ sourceNumber || order.salesOrder.orderNumber }}. Enter the agreed supplier costs below.</div>
    <div class="grid md:grid-cols-2 gap-5"><div class="space-y-2"><PurchasesSupplierPicker :model-value="form.supplierId" :selected-label="selectedSupplier?.name || ''" :options="supplierOptions" :loading="suppliersLoading" @search="searchSuppliers" @select="selectSupplier"/><NuxtLink to="/purchases/suppliers" class="text-xs text-crm-accent">Manage Supplier Master</NuxtLink></div><div class="space-y-3"><UiInput v-model="form.expectedDate" label="Expected Delivery Date (Dubai)" type="date"/><UiInput v-model="form.currency" label="Currency" maxlength="3" /></div></div>
    <div class="border-t border-crm-border pt-4 space-y-2.5">
      <div class="flex items-center justify-between">
        <h2 class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Purchase Items</h2>
      </div>
      <div class="overflow-x-auto rounded-xl border border-crm-border bg-white shadow-sm">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-crm-raised/70 text-[10px] uppercase tracking-widest font-bold text-crm-muted">
              <th class="border-b border-r border-crm-border px-2 py-2.5 w-9 text-center">#</th>
              <th class="border-b border-r border-crm-border px-2.5 py-2.5 min-w-[260px]">Product / Item</th>
              <th class="border-b border-r border-crm-border px-2 py-2.5 w-24 text-center">Qty</th>
              <th class="border-b border-r border-crm-border px-2.5 py-2.5 w-36 text-right">Unit Cost</th>
              <th class="border-b border-r border-crm-border px-2 py-2.5 w-24 text-center">Tax %</th>
              <th class="border-b border-r border-crm-border px-2.5 py-2.5 w-36 text-right">Line Total</th>
              <th class="border-b border-crm-border px-2 py-2.5 w-10"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(line, index) in form.items" :key="line.key" class="group hover:bg-crm-raised/20 transition-colors" data-purchase-line>
              <td class="border-b border-r border-crm-border px-2 py-2 text-center text-xs font-medium text-crm-muted align-middle bg-slate-50/40">
                {{ index + 1 }}
              </td>
              <td class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                <div class="flex items-center gap-1.5 pr-2">
                  <QuotesProductSearchInput
                    v-model="line.name"
                    :products="products"
                    price-field="unitCost"
                    placeholder="Search product or type item..."
                    class="flex-1 min-w-0"
                    custom-class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm font-bold px-2.5 py-2 placeholder:font-normal placeholder:text-crm-muted"
                    @update:model-value="onItemInput(line, $event)"
                    @select="p => selectRowProduct(line, p)"
                  />
                  <button
                    type="button"
                    class="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-crm-border bg-white text-[11px] font-semibold text-crm-accent hover:bg-indigo-50 hover:border-crm-accent/50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                    :disabled="!line.name?.trim() && !line.productId"
                    title="View previous price history from Quotations & Purchase Orders"
                    data-po-item-history-btn
                    @click="openHistory(line)"
                  >
                    <History class="w-3 h-3" />
                    <span>History</span>
                  </button>
                </div>
              </td>
              <td class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                <input
                  v-model="line.quantity"
                  type="number"
                  min="1"
                  step="1"
                  class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm text-center px-2 py-2 tabular-nums"
                />
              </td>
              <td class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                <div class="flex items-center justify-end gap-1 px-2.5 py-2">
                  <span class="text-[10px] text-crm-muted font-bold shrink-0">{{ form.currency }}</span>
                  <input
                    v-model="line.unitCost"
                    type="number"
                    min="0"
                    step="any"
                    class="w-full min-w-0 bg-transparent border-0 outline-none focus:ring-0 text-sm text-right p-0 tabular-nums"
                  />
                </div>
              </td>
              <td class="border-b border-r border-crm-border p-0 align-middle focus-within:ring-2 focus-within:ring-inset focus-within:ring-crm-accent/50 focus-within:bg-indigo-50/20">
                <input
                  v-model="line.taxRate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  class="w-full bg-transparent border-0 outline-none focus:ring-0 text-sm text-center px-2 py-2 tabular-nums"
                />
              </td>
              <td class="border-b border-r border-crm-border px-2.5 py-2 text-right align-middle bg-slate-50/50 text-sm font-bold text-crm-text tabular-nums whitespace-nowrap">
                {{ form.currency }} {{ lineTotal(line).toFixed(decimals) }}
              </td>
              <td class="border-b border-crm-border px-1.5 py-2 text-center align-middle">
                <button
                  type="button"
                  class="text-crm-muted hover:text-crm-danger transition-colors p-1"
                  :aria-label="`Remove item ${index + 1}`"
                  @click="form.items.splice(index, 1)"
                >
                  <Trash2 class="w-4 h-4" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="px-3 py-2.5 bg-crm-raised/10 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            class="flex items-center gap-1.5 text-xs font-bold text-crm-accent hover:text-crm-accent-hover transition-colors"
            data-po-add-item-btn
            @click="addLine()"
          >
            <Plus class="w-4 h-4" />
            <span>Add Item</span>
          </button>
          <p class="text-sm font-bold text-crm-text tabular-nums">
            Estimated Total: {{ form.currency }} {{ form.items.reduce((sum, line) => sum + lineTotal(line), 0).toFixed(decimals) }}
          </p>
        </div>
      </div>
    </div>
    <label class="block text-sm">Notes<textarea v-model="form.notes" rows="3" class="w-full border border-crm-border rounded-lg p-3 mt-1" maxlength="5000"/></label>
    <UiButton :loading="saving" :disabled="loading || loadFailed" @click="save">{{ order ? 'Save Draft' : 'Create Draft' }}</UiButton>

    <PurchasesItemPriceHistoryModal
      v-model="showHistoryModal"
      :item-name="historyTarget?.name || ''"
      :product-id="historyTarget?.productId || null"
      :exclude-purchase-id="order?.id || null"
      @apply="applyHistoryRate"
    />
  </div>
</template>
<script setup>
import { History, Plus, Trash2 } from 'lucide-vue-next';
import { dubaiToday } from '~/utils/leadDates';
import { currencyDecimals, roundTo } from '~/stores/currency.store';
const props = defineProps({ order: Object, salesOrderId: String }); const emit = defineEmits(['saved']); const api = useApi();
const form = reactive({ supplierId: props.order?.supplierId || '', expectedDate: props.order?.expectedDate?.slice(0, 10) || dubaiToday(), currency: props.order?.currency || useCurrencyStore().currencyCode, quoteRef: props.order?.quoteRef || '', notes: props.order?.notes || '', items: (props.order?.items || []).map(item => ({ ...item, key: item.id })) });
const supplierSearch = ref(''), productSearch = ref(''), suppliers = ref([]), products = ref([]), productsLoading = ref(false), sourceNumber = ref(''), loading = ref(true), saving = ref(false), loadFailed = ref(false), error = ref('');
const supplierOptions = computed(() => { const entries = suppliers.value.map(item => ({ label: item.name + (item.isActive ? '' : ' (inactive)'), value: item.id })); if (props.order?.supplier && !entries.some(item => item.value === props.order.supplierId)) entries.unshift({ label: props.order.supplier.name, value: props.order.supplierId }); return entries; });
const selectedSupplier = ref(props.order?.supplier || null), suppliersLoading = ref(false);
const poNumber = ref(props.order?.number || '');
const showHistoryModal = ref(false);
const historyTarget = ref(null);
function openHistory(line) {
  historyTarget.value = line;
  showHistoryModal.value = true;
}
function applyHistoryRate(rate) {
  if (!historyTarget.value) return;
  historyTarget.value.unitCost = String(rate);
}
let supplierRequest = 0, productRequest = 0;
async function findSuppliers() { const current = ++supplierRequest; suppliersLoading.value = true; try { const result = await api.get('/purchases/suppliers', { active: 'true', search: supplierSearch.value, limit: 100 }); if (current === supplierRequest) suppliers.value = result.items; } catch (e) { if (current === supplierRequest) { suppliers.value = []; error.value = e.data?.message || 'Could not load suppliers'; } } finally { if (current === supplierRequest) suppliersLoading.value = false; } }
function searchSuppliers(value) { supplierSearch.value = value; findSuppliers(); }
function selectSupplier(id) { const supplier = suppliers.value.find(item => item.id === id) || (props.order?.supplierId === id ? props.order.supplier : null); if (supplier) { selectedSupplier.value = supplier; form.supplierId = id; } }
async function findProducts() { const current = ++productRequest; productsLoading.value = true; try { const result = await api.get('/purchases/products', { search: productSearch.value }); if (current === productRequest) products.value = result; } catch (e) { if (current === productRequest) { products.value = []; error.value = e.data?.message || 'Could not load products'; } } finally { if (current === productRequest) productsLoading.value = false; } }
function searchProducts(value) { productSearch.value = value; findProducts(); }
let lineCounter = 0;
function addLine(item = {}) { form.items.push({ name: item.name || '', productId: item.id || null, quantity: 1, unitCost: item.unitCost || '0', taxRate: '0', key: `new-${++lineCounter}` }); }
let productSearchTimer;
function onItemInput(line, val) {
  line.productId = null;
  clearTimeout(productSearchTimer);
  productSearchTimer = setTimeout(() => searchProducts(val || ''), 200);
}
function selectRowProduct(line, product) {
  if (!product) return;
  line.productId = product.id;
  line.name = product.name;
  line.unitCost = String(product.unitCost ?? '0');
}
const decimals = computed(() => currencyDecimals(form.currency.toUpperCase()));
function lineTotal(line) { const subtotal = roundTo((Number(line.quantity) || 0) * (Number(line.unitCost) || 0), decimals.value); return subtotal + roundTo(subtotal * (Number(line.taxRate) || 0) / 100, decimals.value); }
async function save() { if (saving.value || loading.value || loadFailed.value) return; saving.value = true; error.value = ''; try { const payload = { supplierId: form.supplierId, expectedDate: form.expectedDate, currency: form.currency.toUpperCase(), quoteRef: form.quoteRef, notes: form.notes, items: form.items.map(item => ({ name: item.name, productId: item.productId, quantity: Number(item.quantity), unitCost: String(item.unitCost), taxRate: String(item.taxRate) })) }; const result = props.order ? await api.put(`/purchases/${props.order.id}`, { ...payload, expectedRevision: props.order.revision }) : await api.post('/purchases', { ...payload, salesOrderId: props.salesOrderId || null }); emit('saved', result); } catch (e) { error.value = e.data?.message || 'Could not save purchase'; } finally { saving.value = false; } }
onMounted(async () => { try { if (!props.order) poNumber.value = (await api.get('/purchases/next-number')).number; await findSuppliers(); await findProducts(); if (props.salesOrderId) { const source = await api.get(`/purchases/source/${props.salesOrderId}`); sourceNumber.value = source.number; form.items = source.items.map(item => ({ ...item, key: `source-${++lineCounter}` })); } if (!form.items.length) addLine(); } catch (e) { loadFailed.value = true; error.value = e.data?.message || 'Could not load purchase form'; } finally { loading.value = false; } });
onBeforeUnmount(() => clearTimeout(productSearchTimer));
</script>

