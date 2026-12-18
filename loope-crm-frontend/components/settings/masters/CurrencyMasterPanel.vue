<template>
  <div class="space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h3 class="text-lg font-bold text-crm-text">Currency Config</h3>
        <p class="text-sm text-crm-text-secondary mt-1">Manage system currencies and set the default</p>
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

    <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm max-w-3xl bg-white">
      <table class="w-full text-left">
        <thead class="bg-crm-raised/50 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
          <tr>
            <th class="px-4 py-3">Currency</th>
            <th class="px-4 py-3">Code</th>
            <th class="px-4 py-3">Symbol</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-crm-border/50">
          <tr v-for="(currency, index) in currencyStore.currencies" :key="index" class="hover:bg-crm-raised/30">
            <td class="px-4 py-3 font-medium text-sm text-crm-text">{{ currency.name }}</td>
            <td class="px-4 py-3 text-sm font-mono text-crm-muted">{{ currency.code }}</td>
            <td class="px-4 py-3 text-sm font-mono">{{ currency.symbol }}</td>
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
const ui = useUiStore();

const currencyFormOpen = ref(false);
const savingCurrency = ref(false);
const currencyForm = ref({ code: '', name: '', symbol: '' });
const selectedCurrencyIndex = ref(-1);

function openCurrencyForm(currency, index) {
  if (currency) {
    currencyForm.value = { ...currency };
    selectedCurrencyIndex.value = index;
  } else {
    currencyForm.value = { code: '', name: '', symbol: '' };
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
        symbol: currencyForm.value.symbol
      };
    } else {
      const isDefault = newCurrencies.length === 0;
      newCurrencies.push({
        code: currencyForm.value.code.toUpperCase(),
        name: currencyForm.value.name,
        symbol: currencyForm.value.symbol,
        isDefault
      });
    }
    await currencyStore.saveCurrencies(newCurrencies);
    currencyFormOpen.value = false;
  } catch (e) {
    ui.addToast({ type: 'danger', message: e.message || 'Failed' });
  } finally {
    savingCurrency.value = false;
  }
}

async function handleRemoveCurrency(index) {
  if (!confirm('Remove this currency?')) return;
  try {
    const newCurrencies = [...currencyStore.currencies];
    newCurrencies.splice(index, 1);
    await currencyStore.saveCurrencies(newCurrencies);
  } catch {
    ui.addToast({ type: 'danger', message: 'Failed to remove currency' });
  }
}

async function handleSetDefaultCurrency(index) {
  try {
    const newCurrencies = currencyStore.currencies.map((c, i) => ({
      ...c,
      isDefault: i === index
    }));
    await currencyStore.saveCurrencies(newCurrencies);
  } catch {
    ui.addToast({ type: 'danger', message: 'Failed to set default currency' });
  }
}
</script>
