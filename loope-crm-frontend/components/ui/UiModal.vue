<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="modelValue" class="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-[60]" @click="onOverlayClick" />
    </Transition>

    <Transition name="modal">
      <div v-if="modelValue" class="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-6 pointer-events-none" :class="isFullscreen ? '!p-0' : (fullHeight ? '!py-2' : '')">
        <div 
          class="bg-white shadow-modal w-full pointer-events-auto overflow-hidden flex flex-col transition-all duration-300"
          :class="[
            isFullscreen 
              ? 'fixed inset-0 w-screen h-screen max-w-none max-h-none rounded-none z-[100] m-0 border-0' 
              : `rounded-xl ${sizeClasses} ${fullHeight ? 'h-[calc(100vh-1rem)] max-h-[calc(100vh-1rem)]' : ''}`
          ]"
          @click.stop
        >
          <!-- Header -->
          <div class="border-b border-crm-border flex items-center justify-between bg-white sticky top-0 z-10" :class="fullHeight ? 'px-5 py-2.5' : 'px-6 py-4'">
            <h3 class="text-base font-semibold text-crm-text">{{ title }}</h3>
            <div class="flex items-center gap-1.5">
              <button 
                type="button"
                class="p-1.5 rounded-lg text-crm-muted hover:bg-crm-raised hover:text-crm-text transition-colors"
                :title="isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'"
                @click="toggleFullscreen"
              >
                <Minimize2 v-if="isFullscreen" class="w-4 h-4" />
                <Maximize2 v-else class="w-4 h-4" />
              </button>
              <button 
                type="button"
                class="p-1.5 rounded-lg text-crm-muted hover:bg-crm-raised hover:text-crm-text transition-colors"
                @click="$emit('update:modelValue', false)"
              >
                <X class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Body -->
          <div 
            class="overflow-y-auto"
            :class="(isFullscreen || fullHeight) ? (fullHeight && !isFullscreen ? 'flex-1 min-h-0 max-h-none px-5 py-3' : 'flex-1 max-h-none px-6 py-5') : 'max-h-[70vh] px-6 py-5'"
          >
            <slot />
          </div>

          <slot name="below-body" />

          <!-- Footer -->
          <div v-if="$slots.footer" class="border-t border-crm-border bg-crm-raised/30 flex justify-end gap-3 sticky bottom-0 z-10" :class="fullHeight ? 'px-5 py-2.5' : 'px-6 py-4'">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { X, Maximize2, Minimize2 } from 'lucide-vue-next';
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';

defineOptions({
  inheritAttrs: false
});

const props = defineProps({
  modelValue: Boolean,
  title: {
    type: String,
    default: 'Modal'
  },
  size: {
    type: String,
    default: 'md' // sm, md, lg, xl, full
  },
  closeOnOverlay: {
    type: Boolean,
    default: true
  },
  fullHeight: {
    type: Boolean,
    default: false
  }
});

const emit = defineEmits(['update:modelValue']);

const isFullscreen = ref(false);

const toggleFullscreen = () => {
  isFullscreen.value = !isFullscreen.value;
};

const onOverlayClick = () => {
  if (props.closeOnOverlay) {
    emit('update:modelValue', false);
  }
};

// Handle Escape key
const handleEscape = (e) => {
  if (e.key === 'Escape' && props.modelValue) {
    if (isFullscreen.value) {
      isFullscreen.value = false;
    } else {
      emit('update:modelValue', false);
    }
  }
};

watch(() => props.modelValue, (isOpen) => {
  if (process.client) {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
      isFullscreen.value = false;
    }
  }
}, { immediate: true });

onMounted(() => {
  window.addEventListener('keydown', handleEscape);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscape);
  if (process.client) {
    document.body.style.overflow = '';
  }
});

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm': return 'max-w-md';
    case 'md': return 'max-w-lg';
    case 'lg': return 'max-w-2xl';
    case 'xl': return 'max-w-4xl';
    case '2xl': return 'max-w-6xl';
    case '3xl': return 'max-w-7xl';
    case 'full': return 'max-w-[85vw]';
    default: return 'max-w-lg';
  }
});
</script>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.modal-enter-active { transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
.modal-leave-active { transition: all 0.2s ease-in; }
.modal-enter-from { opacity: 0; transform: translateY(-20px) scale(0.95); }
.modal-leave-to { opacity: 0; transform: translateY(-10px) scale(0.98); }
</style>

