<template>
  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="modelValue"
        class="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-[110]"
        @click="$emit('update:modelValue', false)"
      />
    </Transition>

    <Transition name="modal">
      <div
        v-if="modelValue"
        class="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6 pointer-events-none"
      >
        <div
          class="bg-white rounded-2xl shadow-modal border border-crm-border w-full max-w-lg pointer-events-auto overflow-hidden flex flex-col max-h-[85vh]"
          data-quote-column-settings-modal
          @click.stop
        >
          <!-- Header -->
          <div class="px-6 py-4 border-b border-crm-border flex items-center justify-between bg-white">
            <div class="flex items-center gap-2.5">
              <div class="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                <SlidersHorizontal class="w-4 h-4" />
              </div>
              <div>
                <h3 class="text-base font-bold text-crm-text">Quote Column Settings</h3>
                <p class="text-[11px] text-crm-muted">Saved per user for Create &amp; Edit Quote</p>
              </div>
            </div>
            <button
              type="button"
              class="p-1.5 rounded-lg text-crm-muted hover:bg-crm-raised hover:text-crm-text transition-colors"
              aria-label="Close settings"
              @click="$emit('update:modelValue', false)"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <!-- Body -->
          <div class="px-6 py-4 overflow-y-auto space-y-4">
            <div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100 text-xs text-crm-text-secondary leading-relaxed">
              Select which columns appear in your quote item table and arrange their order.
              <span class="font-semibold text-crm-text">Customer quote previews &amp; PDFs are not affected</span> — they remain controlled by your selected quotation template.
            </div>

            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-bold uppercase tracking-wider text-crm-muted">
                {{ visibleCount }} of {{ draftColumns.length }} fields active
              </span>
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  class="text-xs font-semibold text-indigo-600 hover:underline"
                  @click="selectAll"
                >
                  Select All
                </button>
                <button
                  type="button"
                  class="text-xs font-semibold text-crm-muted hover:text-crm-text hover:underline"
                  @click="resetDefaults"
                >
                  Reset Default
                </button>
              </div>
            </div>

            <div class="border border-crm-border rounded-xl divide-y divide-crm-border overflow-hidden bg-white">
              <div
                v-for="(col, idx) in draftColumns"
                :key="col.key"
                class="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors"
                :class="col.visible ? 'bg-white' : 'bg-slate-50/70'"
                :data-col-row="col.key"
              >
                <label class="flex items-center gap-3 flex-1 min-w-0 cursor-pointer" :class="col.required ? 'cursor-default' : ''">
                  <input
                    v-model="col.visible"
                    type="checkbox"
                    :disabled="col.required"
                    class="w-4 h-4 rounded border-crm-border text-indigo-600 focus:ring-indigo-500 disabled:opacity-60"
                    :data-col-toggle="col.key"
                  />
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-semibold text-crm-text">{{ col.label }}</span>
                      <span
                        v-if="col.required"
                        class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100 text-[10px] font-bold uppercase tracking-wider"
                      >
                        Required
                      </span>
                    </div>
                    <p class="text-[11px] text-crm-muted truncate">{{ col.description }}</p>
                  </div>
                </label>

                <div class="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    :disabled="idx === 0"
                    class="p-1.5 rounded-lg border border-crm-border text-crm-muted hover:text-crm-text hover:bg-crm-raised disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Move column left / up"
                    :data-col-up="col.key"
                    @click="moveColumn(idx, -1)"
                  >
                    <ArrowUp class="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    :disabled="idx === draftColumns.length - 1"
                    class="p-1.5 rounded-lg border border-crm-border text-crm-muted hover:text-crm-text hover:bg-crm-raised disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Move column right / down"
                    :data-col-down="col.key"
                    @click="moveColumn(idx, 1)"
                  >
                    <ArrowDown class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="px-6 py-4 border-t border-crm-border bg-crm-raised/30 flex items-center justify-end gap-3">
            <UiButton variant="ghost" @click="$emit('update:modelValue', false)">Cancel</UiButton>
            <UiButton
              :loading="quotesStore.builderSettingsSaving"
              data-save-quote-column-settings
              @click="handleSave"
            >
              Save Structure
            </UiButton>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { SlidersHorizontal, X, ArrowUp, ArrowDown } from 'lucide-vue-next';
import { DEFAULT_QUOTE_BUILDER_COLUMNS, useQuotesStore } from '@/stores/quotes.store';

const props = defineProps({
  modelValue: { type: Boolean, default: false }
});

const emit = defineEmits(['update:modelValue', 'saved']);

const quotesStore = useQuotesStore();
const toast = useToast();
const draftColumns = ref([]);

const cloneFromStore = () => {
  draftColumns.value = (quotesStore.builderColumns || DEFAULT_QUOTE_BUILDER_COLUMNS).map(c => ({ ...c }));
};

watch(() => props.modelValue, async (open) => {
  if (open) {
    await quotesStore.fetchBuilderSettings();
    cloneFromStore();
  }
}, { immediate: true });

const visibleCount = computed(() => draftColumns.value.filter(c => c.visible || c.required).length);

const moveColumn = (idx, dir) => {
  const target = idx + dir;
  if (target < 0 || target >= draftColumns.value.length) return;
  const copy = [...draftColumns.value];
  const [moved] = copy.splice(idx, 1);
  copy.splice(target, 0, moved);
  draftColumns.value = copy;
};

const selectAll = () => {
  draftColumns.value = draftColumns.value.map(c => ({ ...c, visible: true }));
};

const resetDefaults = () => {
  draftColumns.value = DEFAULT_QUOTE_BUILDER_COLUMNS.map(c => ({ ...c }));
};

const handleSave = async () => {
  try {
    const saved = await quotesStore.saveBuilderSettings(draftColumns.value);
    emit('saved', saved);
    emit('update:modelValue', false);
  } catch (err) {
    toast.showError(err?.data?.message || 'Failed to save quote structure');
  }
};

const handleEscape = (e) => {
  if (e.key === 'Escape' && props.modelValue) {
    e.stopImmediatePropagation();
    emit('update:modelValue', false);
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleEscape, true);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscape, true);
});
</script>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
.modal-enter-active { transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1); }
.modal-leave-active { transition: all 0.15s ease-in; }
.modal-enter-from { opacity: 0; transform: translateY(-12px) scale(0.97); }
.modal-leave-to { opacity: 0; transform: translateY(-6px) scale(0.98); }
</style>
