<template>
  <div class="overflow-x-auto rounded-xl border border-crm-border bg-white shadow-sm">
    <table class="w-full text-left border-collapse">
      <thead>
        <tr class="bg-crm-raised/50 border-b border-crm-border text-[10px] uppercase tracking-widest font-bold text-crm-muted">
          <th class="p-3 w-8"></th>
          <th class="p-3 w-8 text-center">#</th>
          <th class="p-3 min-w-[200px]">Item / Scope Name</th>
          <th class="p-3 min-w-[250px]">Description</th>
          <th class="p-3 w-10"></th>
        </tr>
      </thead>
      <draggable 
        v-model="localItems" 
        tag="tbody" 
        handle=".grip-handle" 
        item-key="uid"
        class="divide-y divide-crm-border"
        @change="emitUpdate"
      >
        <template #item="{ element: item, index }">
          <tr class="group hover:bg-crm-raised/30 transition-colors">
            <td class="p-2 text-center">
              <GripVertical class="w-4 h-4 text-crm-muted grip-handle cursor-grab active:cursor-grabbing" />
            </td>
            <td class="p-2 text-center text-xs font-medium text-crm-muted">{{ index + 1 }}</td>
            <td class="p-2">
              <input 
                v-model="item.product" 
                type="text" 
                placeholder="Scope item name..." 
                class="w-full bg-transparent border-0 border-b border-transparent focus:border-crm-accent focus:ring-0 text-sm font-semibold p-1"
                @input="emitUpdate"
              />
            </td>
            <td class="p-2">
              <textarea 
                v-model="item.desc" 
                rows="1" 
                placeholder="Details of what is included..." 
                class="w-full bg-transparent border-0 border-b border-transparent focus:border-crm-accent focus:ring-0 text-xs p-1 h-8 resize-none"
                @input="emitUpdate"
              />
            </td>
            <td class="p-2 text-center">
              <button @click="removeItem(index)" class="text-crm-muted hover:text-crm-danger transition-colors p-1">
                <Trash2 class="w-4 h-4" />
              </button>
            </td>
          </tr>
        </template>
      </draggable>
    </table>
    <div class="p-3 bg-crm-raised/10 border-t border-crm-border">
      <button @click="addItem" class="flex items-center gap-2 text-xs font-bold text-crm-accent hover:text-crm-accent-hover transition-colors">
        <Plus class="w-4 h-4" /> Add Scope Item
      </button>
    </div>
  </div>
</template>

<script setup>
import draggable from 'vuedraggable';
import { GripVertical, Trash2, Plus } from 'lucide-vue-next';
import { ref, watch } from 'vue';

const props = defineProps({
  items: { type: Array, required: true }
});

const emit = defineEmits(['update:items', 'recalc']);

const localItems = ref([]);

watch(() => props.items, (newVal) => {
  if (JSON.stringify(newVal) !== JSON.stringify(localItems.value)) {
    localItems.value = newVal.map(it => ({ ...it, uid: it.id || crypto.randomUUID?.() || Math.random().toString(36).substring(2, 9) }));
  }
}, { immediate: true });

const addItem = () => {
  localItems.value.push({
    uid: crypto.randomUUID?.() || Math.random().toString(36).substring(2, 9),
    product: '',
    desc: ''
  });
  emitUpdate();
};

const removeItem = (idx) => {
  localItems.value.splice(idx, 1);
  emitUpdate();
};

const emitUpdate = () => {
  const updated = localItems.value.map(({ uid, ...rest }) => ({
    ...rest,
    qty: 1, // Default for scope items
    cost: 0,
    price: 0,
    disc: 0,
    totalPrice: 0,
    margin: 0
  }));
  emit('update:items', updated);
  emit('recalc');
};
</script>
