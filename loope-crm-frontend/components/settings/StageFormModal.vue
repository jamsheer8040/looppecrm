<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="handleClose"
    :title="isEdit ? 'Edit Stage' : 'Add Stage'"
    size="md"
  >
    <form id="stage-form" @submit.prevent="handleSubmit" class="space-y-5">
      <!-- Stage Name -->
      <UiInput
        id="stage-name"
        label="Stage Name"
        v-model="form.name"
        placeholder="e.g. Discovery, Negotiation"
        :error="errors.name"
        @blur="validateField('name')"
      />

      <!-- Probability -->
      <div>
        <label class="block text-sm font-medium text-crm-text-secondary mb-1">
          Win Probability
          <span class="ml-1 text-crm-muted font-normal">(0–100%)</span>
        </label>
        <div class="relative">
          <input
            id="stage-probability"
            v-model.number="form.probability"
            type="number"
            min="0"
            max="100"
            placeholder="e.g. 60"
            :class="[
              'w-full bg-white border rounded-lg py-2 px-3 pr-10 text-sm transition-all focus:ring-2 outline-none',
              errors.probability
                ? 'border-crm-danger focus:ring-crm-danger/10'
                : 'border-crm-border focus:border-crm-accent focus:ring-crm-accent/10'
            ]"
            @blur="validateField('probability')"
            @input="clampProbability"
          />
          <span class="absolute right-3 top-1/2 -translate-y-1/2 text-crm-muted text-sm font-medium pointer-events-none">%</span>
        </div>
        <p v-if="errors.probability" class="mt-1 text-xs text-crm-danger ml-1">{{ errors.probability }}</p>
        <p v-else class="mt-1 text-xs text-crm-muted ml-1">The likelihood of closing a deal at this stage. Affects weighted deal value.</p>
      </div>

      <!-- Color -->
      <SettingsColorPickerSwatches
        v-model="form.color"
        :error="errors.color"
      />

      <!-- Set as Default toggle -->
      <div class="flex items-start gap-3 p-3 bg-crm-raised/40 rounded-xl border border-crm-border">
        <input
          type="checkbox"
          id="stage-default"
          v-model="form.isDefault"
          class="w-4 h-4 mt-0.5 rounded border-crm-border text-crm-accent focus:ring-crm-accent"
        />
        <div>
          <label for="stage-default" class="text-sm font-medium text-crm-text cursor-pointer">
            Set as Default Stage
          </label>
          <p class="text-xs text-crm-muted mt-0.5">
            Default stage is assigned to new deals automatically
          </p>
        </div>
      </div>

      <!-- Live Preview -->
      <div class="border border-crm-border rounded-xl p-4 bg-crm-raised/30">
        <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-3">Live Preview</p>
        <div class="flex items-center gap-3">
          <span
            class="w-3 h-3 rounded-full shrink-0"
            :style="{ backgroundColor: form.color || '#CBD5E1' }"
          />
          <span class="text-sm font-medium text-crm-text flex-1">
            {{ form.name || 'Stage Name' }}
          </span>
          <span class="text-xs font-bold text-crm-text">{{ form.probability ?? 0 }}%</span>
        </div>
        <div class="mt-2 h-1.5 bg-white rounded-full overflow-hidden border border-crm-border/50">
          <div
            class="h-full bg-crm-accent rounded-full transition-all duration-300"
            :style="{ width: `${form.probability ?? 0}%` }"
          />
        </div>
      </div>
    </form>

    <template #footer>
      <UiButton variant="ghost" @click="handleClose" :disabled="loading">Cancel</UiButton>
      <UiButton :loading="loading" @click="handleSubmit" id="save-stage-btn">
        <template #leading><Save class="w-4 h-4" /></template>
        {{ isEdit ? 'Save Stage' : 'Add Stage' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { Save } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  stage: Object,  // null = create mode
  existingNames: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:modelValue', 'saved']);
const ui = useUiStore();
const pipelineStore = usePipelineStore();

const loading = ref(false);
const isEdit = computed(() => !!props.stage);

const form = ref({
  name: '',
  probability: 30,
  color: '#6366F1',
  isDefault: false
});

const errors = ref({ name: '', probability: '', color: '' });

const clampProbability = () => {
  if (form.value.probability < 0)   form.value.probability = 0;
  if (form.value.probability > 100) form.value.probability = 100;
};

const validateField = (field) => {
  errors.value[field] = '';
  if (field === 'name') {
    if (!form.value.name.trim()) {
      errors.value.name = 'Stage name is required.';
    } else if (form.value.name.trim().length < 2) {
      errors.value.name = 'Name must be at least 2 characters.';
    } else if (form.value.name.trim().length > 50) {
      errors.value.name = 'Name cannot exceed 50 characters.';
    } else {
      // Uniqueness check (exclude self when editing)
      const otherNames = props.existingNames.filter(n =>
        !props.stage || n.toLowerCase() !== props.stage.name.toLowerCase()
      );
      if (otherNames.map(n => n.toLowerCase()).includes(form.value.name.trim().toLowerCase())) {
        errors.value.name = 'A stage with this name already exists.';
      }
    }
  }
  if (field === 'probability') {
    if (form.value.probability === '' || form.value.probability === null || form.value.probability === undefined) {
      errors.value.probability = 'Probability is required.';
    } else if (!Number.isInteger(Number(form.value.probability))) {
      errors.value.probability = 'Must be a whole number.';
    } else if (form.value.probability < 0 || form.value.probability > 100) {
      errors.value.probability = 'Must be between 0 and 100.';
    }
  }
  if (field === 'color' && !form.value.color) {
    errors.value.color = 'Please select a color.';
  }
};

const validateAll = () => {
  ['name', 'probability', 'color'].forEach(f => validateField(f));
  return !Object.values(errors.value).some(Boolean);
};

watch(() => props.modelValue, (val) => {
  if (val) {
    errors.value = { name: '', probability: '', color: '' };
    if (props.stage) {
      form.value = {
        name: props.stage.name,
        probability: props.stage.probability,
        color: props.stage.color || '#6366F1',
        isDefault: props.stage.isDefault ?? false
      };
    } else {
      form.value = { name: '', probability: 30, color: '#6366F1', isDefault: false };
    }
  }
});

const handleClose = () => emit('update:modelValue', false);

const handleSubmit = async () => {
  if (!validateAll()) return;
  loading.value = true;
  try {
    if (isEdit.value) {
      await pipelineStore.updateStage(props.stage.id, {
        name: form.value.name.trim(),
        probability: Number(form.value.probability),
        color: form.value.color,
        isDefault: form.value.isDefault
      });
      ui.addToast({ type: 'success', message: 'Stage updated successfully' });
    } else {
      await pipelineStore.createStage({
        name: form.value.name.trim(),
        probability: Number(form.value.probability),
        color: form.value.color,
        isDefault: form.value.isDefault,
        order: pipelineStore.stages.length + 1
      });
      ui.addToast({ type: 'success', message: 'Stage created successfully' });
    }
    emit('saved');
    handleClose();
  } catch (err) {
    const status = err?.status || err?.response?.status;
    if (status === 409) {
      errors.value.name = 'A stage with this name already exists.';
    } else {
      ui.addToast({ type: 'danger', message: err?.data?.message || err?.message || 'Failed to save stage' });
    }
  } finally {
    loading.value = false;
  }
};
</script>
