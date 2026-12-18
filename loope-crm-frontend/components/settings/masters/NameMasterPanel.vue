<template>
  <div class="space-y-6">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h3 class="text-lg font-bold text-crm-text">{{ title }}</h3>
        <p class="text-sm text-crm-text-secondary mt-1">{{ description }}</p>
      </div>
      <UiButton @click="openForm(null)">
        <template #leading><Plus class="w-4 h-4" /></template>
        Add {{ itemLabel }}
      </UiButton>
    </div>

    <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm max-w-2xl bg-white">
      <table class="w-full text-left">
        <thead class="bg-crm-raised/50 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
          <tr>
            <th class="px-4 py-3">{{ itemLabel }} Name</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-crm-border/50">
          <tr v-for="item in items" :key="item.id" class="hover:bg-crm-raised/30">
            <td class="px-4 py-3 font-medium text-sm text-crm-text">{{ item.name }}</td>
            <td class="px-4 py-3 text-right">
              <div class="flex items-center justify-end gap-2">
                <UiButton variant="ghost" size="xs" @click="openForm(item)">Edit</UiButton>
                <UiButton variant="ghost" size="xs" class="text-rose-500 hover:text-rose-600" @click="handleDelete(item)">
                  <Trash2 class="w-3.5 h-3.5" />
                </UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!items.length" class="py-12 text-center text-crm-muted text-sm italic">
        No {{ title.toLowerCase() }} defined.
      </div>
    </div>

    <UiModal v-model="formOpen" :title="selectedItem ? `Edit ${itemLabel}` : `Add ${itemLabel}`" size="sm">
      <div class="space-y-4">
        <UiInput v-model="formName" :label="`${itemLabel} Name`" :placeholder="placeholder" required @keyup.enter="handleSave" />
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="formOpen = false">Cancel</UiButton>
        <UiButton :loading="saving" :disabled="!formName.trim()" @click="handleSave">
          {{ selectedItem ? 'Save' : 'Create' }}
        </UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script setup>
import { Plus, Trash2 } from 'lucide-vue-next';

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  itemLabel: { type: String, required: true },
  placeholder: { type: String, default: '' },
  items: { type: Array, default: () => [] },
  onCreate: { type: Function, required: true },
  onUpdate: { type: Function, required: true },
  onDelete: { type: Function, required: true }
});

const ui = useUiStore();
const formOpen = ref(false);
const selectedItem = ref(null);
const formName = ref('');
const saving = ref(false);

function openForm(item) {
  selectedItem.value = item;
  formName.value = item ? item.name : '';
  formOpen.value = true;
}

async function handleSave() {
  if (!formName.value.trim()) return;
  saving.value = true;
  try {
    if (selectedItem.value) {
      await props.onUpdate(selectedItem.value.id, formName.value.trim());
      ui.addToast({ type: 'success', message: `${props.itemLabel} updated` });
    } else {
      await props.onCreate(formName.value.trim());
      ui.addToast({ type: 'success', message: `${props.itemLabel} created` });
    }
    formOpen.value = false;
  } catch (e) {
    ui.addToast({ type: 'danger', message: e.message || 'Failed' });
  } finally {
    saving.value = false;
  }
}

async function handleDelete(item) {
  if (!confirm(`Delete ${props.itemLabel.toLowerCase()} "${item.name}"?`)) return;
  try {
    await props.onDelete(item.id);
    ui.addToast({ type: 'success', message: `${props.itemLabel} removed` });
  } catch {
    ui.addToast({ type: 'danger', message: `Failed to delete ${props.itemLabel.toLowerCase()}` });
  }
}
</script>
