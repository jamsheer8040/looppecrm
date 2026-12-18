<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="handleClose"
    :title="isEdit ? 'Edit Execution Stage' : 'Add Execution Stage'"
    size="md"
  >
    <form id="execution-stage-form" @submit.prevent="handleSubmit" class="space-y-5">
      <!-- Stage Name -->
      <UiInput
        id="stage-name"
        label="Stage Name"
        v-model="form.name"
        placeholder="e.g. Processing, Quality Check"
        :error="errors.name"
        @blur="validateField('name')"
      />

      <p class="text-xs text-crm-muted px-1">
        Execution stages are the steps followed to complete an order. New orders will automatically include these stages.
      </p>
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
  stage: Object,
  existingNames: { type: Array, default: () => [] }
});

const emit = defineEmits(['update:modelValue', 'saved']);
const ui = useUiStore();
const templateStore = useExecutionTemplateStore();

const loading = ref(false);
const isEdit = computed(() => !!props.stage);

const form = ref({
  name: ''
});

const errors = ref({ name: '' });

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
      const otherNames = props.existingNames.filter(n =>
        !props.stage || n.toLowerCase() !== props.stage.name.toLowerCase()
      );
      if (otherNames.map(n => n.toLowerCase()).includes(form.value.name.trim().toLowerCase())) {
        errors.value.name = 'A stage with this name already exists.';
      }
    }
  }
};

const validateAll = () => {
  ['name'].forEach(f => validateField(f));
  return !Object.values(errors.value).some(Boolean);
};

watch(() => props.modelValue, (val) => {
  if (val) {
    errors.value = { name: '' };
    if (props.stage) {
      form.value = {
        name: props.stage.name
      };
    } else {
      form.value = { name: '' };
    }
  }
});

const handleClose = () => emit('update:modelValue', false);

const handleSubmit = async () => {
  if (!validateAll()) return;
  loading.value = true;
  try {
    if (isEdit.value) {
      await templateStore.updateTemplate(props.stage.id, {
        name: form.value.name.trim()
      });
      ui.addToast({ type: 'success', message: 'Stage updated successfully' });
    } else {
      await templateStore.createTemplate({
        name: form.value.name.trim(),
        order: templateStore.templates.length + 1
      });
      ui.addToast({ type: 'success', message: 'Stage created successfully' });
    }
    emit('saved');
    handleClose();
  } catch (err) {
    ui.addToast({ type: 'danger', message: err?.data?.message || err?.message || 'Failed to save stage' });
  } finally {
    loading.value = false;
  }
};
</script>
