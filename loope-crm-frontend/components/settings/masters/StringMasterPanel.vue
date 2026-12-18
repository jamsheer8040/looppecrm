<template>
  <div class="space-y-6 max-w-2xl">
    <div>
      <h3 class="text-lg font-bold text-crm-text">{{ title }}</h3>
      <p class="text-sm text-crm-text-secondary mt-1">{{ description }}</p>
    </div>

    <form class="flex gap-2" @submit.prevent="addItem">
      <input
        v-model="newItem"
        type="text"
        :maxlength="maxLength"
        :placeholder="placeholder"
        class="flex-1 bg-white border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent"
      />
      <UiButton type="submit" :loading="saving" :disabled="!newItem.trim()">
        <template #leading><Plus class="w-4 h-4" /></template>
        Add {{ itemLabel }}
      </UiButton>
    </form>

    <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm bg-white">
      <table class="w-full text-left">
        <thead class="bg-crm-raised/50 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
          <tr>
            <th class="px-4 py-3">{{ itemLabel }} Name</th>
            <th v-if="mode === 'labeled'" class="px-4 py-3">Key</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody v-if="!loading && normalizedItems.length" class="divide-y divide-crm-border/50">
          <tr v-for="entry in normalizedItems" :key="entry.key" class="hover:bg-crm-raised/30">
            <td class="px-4 py-3 font-medium text-sm text-crm-text">{{ entry.label }}</td>
            <td v-if="mode === 'labeled'" class="px-4 py-3 text-xs font-mono text-crm-muted">{{ entry.key }}</td>
            <td class="px-4 py-3 text-right">
              <div class="flex items-center justify-end gap-2">
                <UiButton variant="ghost" size="xs" @click="openEdit(entry)">Edit</UiButton>
                <UiButton variant="ghost" size="xs" class="text-rose-500 hover:text-rose-600" @click="removeItem(entry)">
                  <Trash2 class="w-3.5 h-3.5" />
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="loading" class="p-8 text-center text-sm text-crm-muted">Loading {{ title.toLowerCase() }}...</div>
      <div v-else-if="!normalizedItems.length" class="p-10 text-center text-sm text-crm-muted italic">
        No {{ title.toLowerCase() }} added yet.
      </div>
    </div>

    <UiModal v-model="editOpen" :title="`Edit ${itemLabel}`" size="sm">
      <div class="space-y-4">
        <UiInput
          v-model="editValue"
          :label="`${itemLabel} Name`"
          :placeholder="placeholder"
          required
          @keyup.enter="saveEdit"
        />
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="editOpen = false">Cancel</UiButton>
        <UiButton :loading="editing" :disabled="!editValue.trim()" @click="saveEdit">Save</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script setup>
import { Plus, Trash2 } from 'lucide-vue-next';

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  endpoint: { type: String, required: true },
  itemLabel: { type: String, default: 'Item' },
  placeholder: { type: String, default: 'Enter value...' },
  maxLength: { type: Number, default: 120 },
  mode: { type: String, default: 'string' } // 'string' | 'labeled'
});

const api = useApi();
const toast = useToast();
const rawItems = ref([]);
const newItem = ref('');
const loading = ref(true);
const saving = ref(false);

const editOpen = ref(false);
const editing = ref(false);
const editTargetKey = ref('');
const editValue = ref('');

const normalizedItems = computed(() =>
  rawItems.value.map(item =>
    props.mode === 'labeled'
      ? { key: item.value, label: item.label }
      : { key: item, label: item }
  )
);

async function load() {
  loading.value = true;
  try {
    const res = await api.get(props.endpoint);
    rawItems.value = Array.isArray(res) ? res : [];
  } catch {
    rawItems.value = [];
  } finally {
    loading.value = false;
  }
}

async function addItem() {
  const name = newItem.value.trim();
  if (!name) return;
  saving.value = true;
  try {
    rawItems.value = await api.post(props.endpoint, { name });
    newItem.value = '';
    toast.showSuccess(`${props.itemLabel} added`);
  } catch (err) {
    toast.showError(err?.data?.message || `Could not add ${props.itemLabel.toLowerCase()}`);
  } finally {
    saving.value = false;
  }
}

function openEdit(entry) {
  editTargetKey.value = entry.key;
  editValue.value = entry.label;
  editOpen.value = true;
}

async function saveEdit() {
  const nextName = editValue.value.trim();
  if (!nextName) return;
  editing.value = true;
  try {
    const payload = props.mode === 'labeled'
      ? { value: editTargetKey.value, label: nextName }
      : { oldName: editTargetKey.value, newName: nextName };
    rawItems.value = await api.put(props.endpoint, payload);
    editOpen.value = false;
    toast.showSuccess(`${props.itemLabel} updated`);
  } catch (err) {
    toast.showError(err?.data?.message || `Could not update ${props.itemLabel.toLowerCase()}`);
  } finally {
    editing.value = false;
  }
}

async function removeItem(entry) {
  if (!confirm(`Remove "${entry.label}"?`)) return;
  try {
    const param = props.mode === 'labeled' ? 'value' : 'name';
    rawItems.value = await api.del(`${props.endpoint}?${param}=${encodeURIComponent(entry.key)}`);
    toast.showSuccess(`${props.itemLabel} removed`);
  } catch (err) {
    toast.showError(err?.data?.message || `Could not remove ${props.itemLabel.toLowerCase()}`);
  }
}

onMounted(load);
</script>
