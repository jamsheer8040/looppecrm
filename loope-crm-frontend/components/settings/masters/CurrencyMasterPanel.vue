<template>
  <div class="space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h3 class="text-lg font-bold text-crm-text">Currency Config</h3>
        <p class="text-sm text-crm-text-secondary mt-1">Add the currencies you quote in, with their exchange rates. Each branch works in its own base currency, set under Manage Branches. Totals over all branches are in {{ currencyStore.defaultCurrency.code }}, at these rates.</p>
      </div>
      <UiButton @click="openCurrencyForm(null, -1)">
        <template #leading><Plus class="w-4 h-4" /></template>
        Add Currency
      </UiButton>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-3xl">
      <UiStatCard label="Total Currencies" :value="currencyStore.currencies.length" :icon="Banknote" color="indigo" />
      <UiStatCard label="Default Currency" :value="currencyStore.defaultCurrency.code" :icon="CheckCircle" color="green" />
    </div>

    <div class="border border-crm-border rounded-xl overflow-x-auto shadow-sm max-w-3xl bg-white">
      <table class="w-full text-left">
        <thead class="bg-crm-raised/50 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
          <tr>
            <th class="px-4 py-3">Currency</th>
            <th class="px-4 py-3">Code</th>
            <th class="px-4 py-3">Symbol</th>
            <th class="px-4 py-3">Exchange Rate</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-crm-border/50">
          <tr v-for="(currency, index) in currencyStore.currencies" :key="index" class="hover:bg-crm-raised/30">
            <td class="px-4 py-3 font-medium text-sm text-crm-text">{{ currency.name }}</td>
            <td class="px-4 py-3 text-sm font-mono text-crm-muted">{{ currency.code }}</td>
            <td class="px-4 py-3 text-sm font-mono">{{ currency.symbol }}</td>
            <td class="px-4 py-3 text-sm whitespace-nowrap">
              <span v-if="currency.isDefault" class="text-crm-muted">Company currency</span>
              <span v-else-if="currency.rate">1 {{ currency.code }} = {{ Number(currency.rate) }} {{ currencyStore.defaultCurrency.code }}</span>
              <span v-else class="text-amber-700 font-medium">No rate yet</span>
            </td>
            <td class="px-4 py-3">
              <span v-if="currency.isDefault" class="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-xs font-bold rounded">Default</span>
            </td>
            <td class="px-4 py-3 text-right">
              <div class="flex items-center justify-end gap-2">
                <UiButton v-if="!currency.isDefault" variant="ghost" size="xs" @click="handleSetDefaultCurrency(index)">Set Default</UiButton>
                <UiButton variant="ghost" size="xs" @click="openCurrencyForm(currency, index)">Edit</UiButton>
                <UiButton v-if="!currency.isDefault" variant="ghost" size="xs" class="text-rose-500 hover:text-rose-600" @click="handleRemoveCurrency(index)">
                  <Trash2 class="w-3.5 h-3.5" />
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!currencyStore.currencies.length" class="py-12 text-center text-crm-muted text-sm italic">
        No currencies defined.
      </div>
    </div>

    <UiModal v-model="currencyFormOpen" :title="selectedCurrencyIndex !== -1 ? 'Edit Currency' : 'Add Currency'" size="sm">
      <div class="space-y-4">
        <UiInput v-model="currencyForm.code" label="Currency Code" placeholder="e.g. USD, EUR" required />
        <UiInput v-model="currencyForm.name" label="Currency Name" placeholder="e.g. US Dollar" required />
        <UiInput v-model="currencyForm.symbol" label="Symbol" placeholder="e.g. $, €" required />
        <div v-if="!editingDefault">
          <UiInput v-model="currencyForm.rate" type="number" step="any" min="0" :label="`Exchange rate: 1 ${currencyForm.code.trim().toUpperCase() || 'unit'} = how many ${currencyStore.defaultCurrency.code}?`" placeholder="e.g. 3.6725" data-currency-rate />
          <p class="text-xs text-crm-muted mt-1.5">Needed to use it on quotations. A new rate applies to quotations saved from then on; sent and approved ones keep theirs.</p>
        </div>
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="currencyFormOpen = false">Cancel</UiButton>
        <UiButton :loading="savingCurrency" :disabled="!currencyForm.code.trim() || !currencyForm.name.trim()" @click="handleSaveCurrency">
          {{ selectedCurrencyIndex !== -1 ? 'Save' : 'Add Currency' }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script setup>
import { Plus, Banknote, CheckCircle, Trash2 } from 'lucide-vue-next';

const currencyStore = useCurrencyStore();

const currencyFormOpen = ref(false);
const savingCurrency = ref(false);
const currencyForm = ref({ code: '', name: '', symbol: '', rate: '' });
const selectedCurrencyIndex = ref(-1);
const editingDefault = computed(() => selectedCurrencyIndex.value !== -1 ? !!currencyStore.currencies[selectedCurrencyIndex.value]?.isDefault : !currencyStore.currencies.length);

function openCurrencyForm(currency, index) {
  if (currency) {
    currencyForm.value = { ...currency, rate: currency.rate ?? '' };
    selectedCurrencyIndex.value = index;
  } else {
    currencyForm.value = { code: '', name: '', symbol: '', rate: '' };
    selectedCurrencyIndex.value = -1;
  }
  currencyFormOpen.value = true;
}

async function handleSaveCurrency() {
  if (!currencyForm.value.code.trim() || !currencyForm.value.name.trim()) return;
  savingCurrency.value = true;
  try {
    const newCurrencies = [...currencyStore.currencies];
    if (selectedCurrencyIndex.value !== -1) {
      newCurrencies[selectedCurrencyIndex.value] = {
        ...newCurrencies[selectedCurrencyIndex.value],
        code: currencyForm.value.code.toUpperCase(),
        name: currencyForm.value.name,
        symbol: currencyForm.value.symbol,
        rate: currencyForm.value.rate
      };
    } else {
      const isDefault = newCurrencies.length === 0;
      newCurrencies.push({
        code: currencyForm.value.code.toUpperCase(),
        name: currencyForm.value.name,
        symbol: currencyForm.value.symbol,
        rate: currencyForm.value.rate,
        isDefault
      });
    }
    await currencyStore.saveCurrencies(newCurrencies);
    currencyFormOpen.value = false;
  } catch {
    // the reason is already on screen
  } finally {
    savingCurrency.value = false;
  }
}

async function handleRemoveCurrency(index) {
  if (!confirm('Remove this currency? Quotations already made in it stay as they are.')) return;
  try {
    const newCurrencies = [...currencyStore.currencies];
    newCurrencies.splice(index, 1);
    await currencyStore.saveCurrencies(newCurrencies);
  } catch { /* the reason is already on screen */ }
}

async function handleSetDefaultCurrency(index) {
  try {
    const newCurrencies = currencyStore.currencies.map((c, i) => ({
      ...c,
      isDefault: i === index
    }));
    await currencyStore.saveCurrencies(newCurrencies);
  } catch { /* the reason is already on screen */ }
}
</script>
