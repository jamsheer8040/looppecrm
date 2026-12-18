<template>
  <UiModal
    :model-value="modelValue"
    @update:modelValue="$emit('update:modelValue', $event)"
    :title="outcome === 'WON' ? 'Confirm Closed Won' : 'Confirm Closed Lost'"
    size="md"
  >
    <div class="space-y-6">
      <div 
        class="p-4 rounded-xl border flex items-start gap-4"
        :class="outcome === 'WON' ? 'bg-green-50 border-green-100' : 'bg-rose-50 border-rose-100'"
      >
        <div 
          class="p-2 rounded-lg"
          :class="outcome === 'WON' ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'"
        >
          <Trophy v-if="outcome === 'WON'" class="w-6 h-6" />
          <Frown v-else class="w-6 h-6" />
        </div>
        <div>
          <h4 class="text-sm font-bold text-crm-text">
            {{ outcome === 'WON' ? 'Congratulations!' : 'Learning Opportunity' }}
          </h4>
          <p class="text-xs text-crm-text-secondary mt-1">
            {{ outcome === 'WON' ? 'Are you ready to close this deal as WON? This will update the status and notify stakeholders.' : 'Closing this deal as LOST will help us track performance and improve strategy.' }}
          </p>
        </div>
      </div>

      <div class="space-y-1">
        <label class="text-xs font-bold text-crm-text">Outcome Notes</label>
        <textarea
          v-model="notes"
          class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all min-h-[100px]"
          placeholder="What was the key factor in this outcome?"
        ></textarea>
      </div>
    </div>

    <template #footer>
      <UiButton variant="secondary" @click="$emit('update:modelValue', false)" :disabled="loading">
        Cancel
      </UiButton>
      <UiButton 
        :variant="outcome === 'WON' ? 'default' : 'secondary'"
        @click="confirm"
        :loading="loading"
        :class="outcome === 'WON' ? 'bg-green-600 hover:bg-green-700 text-white border-transparent' : 'text-rose-600 hover:bg-rose-50 hover:text-rose-700 border-rose-100'"
      >
        {{ outcome === 'WON' ? 'Confirm Won' : 'Confirm Lost' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { Trophy, Frown } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  outcome: {
    type: String, // 'WON' or 'LOST'
    required: true
  },
  dealId: {
    type: String,
    required: true
  }
});

const emit = defineEmits(['update:modelValue', 'closed']);
const dealsStore = useDealsStore();
const toast = useToast();

const loading = ref(false);
const notes = ref('');

const confirm = async () => {
  loading.value = true;
  try {
    await dealsStore.closeDeal(props.dealId, props.outcome, notes.value);
    toast.showSuccess(`Deal marked as ${props.outcome}`);
    emit('closed');
    emit('update:modelValue', false);
  } catch (err) {
    console.error('Failed to close deal:', err);
    toast.showError('Something went wrong');
  } finally {
    loading.value = false;
  }
};
</script>
