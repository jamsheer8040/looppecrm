<template>
  <div class="p-4 bg-white border-t border-crm-border shrink-0 z-10">
    <div class="flex items-end gap-3 max-w-5xl mx-auto">
      <!-- Input Area -->
      <div class="flex-1 relative">
        <textarea
          ref="textareaRef"
          v-model="text"
          placeholder="Type a message..."
          rows="1"
          class="w-full bg-crm-raised border border-crm-border rounded-xl px-4 py-3 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all resize-none max-h-32 scrollbar-thin"
          @keydown.enter.exact.prevent="handleSend"
          @input="adjustHeight"
        ></textarea>
        
        <div class="absolute right-3 bottom-3 flex items-center gap-1 text-crm-muted">
           <Paperclip class="w-4 h-4 cursor-pointer hover:text-crm-accent transition-colors" />
        </div>
      </div>

      <!-- Send Button -->
      <button 
        class="w-11 h-11 flex items-center justify-center rounded-xl transition-all shadow-sm shrink-0"
        :class="[
          text.trim() && !loading 
            ? 'bg-crm-accent text-white hover:bg-crm-accent-hover shadow-indigo-200' 
            : 'bg-crm-raised text-crm-muted cursor-not-allowed'
        ]"
        :disabled="!text.trim() || loading"
        @click="handleSend"
      >
        <Send v-if="!loading" class="w-5 h-5" />
        <RefreshCw v-else class="w-5 h-5 animate-spin" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { Send, Paperclip, RefreshCw } from 'lucide-vue-next';

const props = defineProps({
  loading: Boolean
});

const emit = defineEmits(['send']);

const text = ref('');
const textareaRef = ref(null);

const adjustHeight = () => {
  const el = textareaRef.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = (el.scrollHeight) + 'px';
};

const handleSend = () => {
  if (!text.value.trim() || props.loading) return;
  emit('send', text.value);
  text.value = '';
  nextTick(() => {
    if (textareaRef.value) {
      textareaRef.value.style.height = 'auto';
    }
  });
};

watch(() => text.value, () => adjustHeight());
</script>
