<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    title="Disconnect WhatsApp Integration?"
    size="sm"
  >
    <div class="flex flex-col items-center text-center">
      <div class="w-14 h-14 bg-rose-50 rounded-full flex items-center justify-center mb-4">
        <AlertTriangle class="w-7 h-7 text-rose-600" />
      </div>
      
      <p class="text-sm text-crm-text-secondary leading-relaxed mb-6">
        This will immediately stop all WhatsApp messaging. Active chat threads will be preserved but no new messages can be sent or received until reconnected.
      </p>

      <div class="w-full space-y-2 text-left mb-6">
        <label class="text-[10px] font-bold text-crm-muted uppercase tracking-widest px-1">
          Type <span class="text-rose-600">DISCONNECT</span> to confirm
        </label>
        <input 
          type="text" 
          v-model="confirmText" 
          class="w-full bg-crm-raised border border-crm-border rounded-xl px-4 py-2 text-sm focus:ring-1 focus:ring-rose-500 outline-none uppercase"
          placeholder="DISCONNECT"
        />
      </div>
    </div>

    <template #footer>
      <div class="flex gap-3 w-full">
        <UiButton variant="secondary" class="flex-1" @click="$emit('update:modelValue', false)">
          Cancel
        </UiButton>
        <UiButton 
          variant="danger" 
          class="flex-1" 
          :loading="loading"
          :disabled="confirmText !== 'DISCONNECT'"
          @click="handleDisconnect"
        >
          Disconnect
        </UiButton>
      </div>
    </template>
  </UiModal>
</template>

<script setup>
import { AlertTriangle } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean
});

const emit = defineEmits(['update:modelValue']);
const configStore = useWhatsAppConfigStore();
const ui = useUiStore();

const confirmText = ref('');
const loading = ref(false);

const handleDisconnect = async () => {
  loading.value = true;
  try {
    await configStore.disconnect();
    ui.addToast({ type: 'success', message: 'WhatsApp integration disconnected' });
    emit('update:modelValue', false);
    confirmText.value = '';
  } catch (err) {
    ui.addToast({ type: 'danger', message: 'Failed to disconnect' });
  } finally {
    loading.value = false;
  }
};
</script>
