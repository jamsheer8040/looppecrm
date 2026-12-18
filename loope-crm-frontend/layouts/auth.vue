<template>
  <div class="min-h-screen bg-crm-bg flex items-center justify-center p-4">
    <div class="w-full max-w-md">
      <slot />
    </div>
    
    <!-- Toast Container -->
    <div class="fixed bottom-6 right-6 z-[100] flex flex-col gap-3">
      <TransitionGroup name="toast">
        <div
          v-for="toast in ui.toasts"
          :key="toast.id"
          :class="[
            'flex items-center gap-3 px-4 py-3 rounded-xl border bg-white shadow-dropdown min-w-[300px]',
            toast.type === 'success' ? 'border-l-4 border-l-crm-success' : '',
            toast.type === 'danger' ? 'border-l-4 border-l-crm-danger' : '',
            toast.type === 'warning' ? 'border-l-4 border-l-crm-warning' : '',
            toast.type === 'info' ? 'border-l-4 border-l-crm-info' : ''
          ]"
        >
          <component 
            :is="getIcon(toast.type)" 
            :class="[
              'w-5 h-5',
              toast.type === 'success' ? 'text-crm-success' : '',
              toast.type === 'danger' ? 'text-crm-danger' : '',
              toast.type === 'warning' ? 'text-crm-warning' : '',
              toast.type === 'info' ? 'text-crm-info' : ''
            ]"
          />
          <span class="text-sm font-medium text-crm-text">{{ toast.message }}</span>
          <button @click="ui.removeToast(toast.id)" class="ml-auto text-crm-muted hover:text-crm-text">
            <X class="w-4 h-4" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<script setup>
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-vue-next';

const ui = useUiStore();

const getIcon = (type) => {
  switch (type) {
    case 'success': return CheckCircle2;
    case 'danger': return AlertCircle;
    case 'warning': return AlertTriangle;
    default: return Info;
  }
};
</script>

<style scoped>
.toast-enter-active, .toast-leave-active { transition: all 0.3s ease; }
.toast-enter-from { transform: translateX(30px); opacity: 0; }
.toast-leave-to { transform: translateX(30px); opacity: 0; }
</style>
