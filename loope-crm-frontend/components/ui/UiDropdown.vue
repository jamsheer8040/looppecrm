<template>
  <div class="relative inline-block text-left" ref="dropdownRef">
    <div @click="toggle" class="cursor-pointer">
      <slot name="trigger" />
    </div>

    <Transition name="dropdown">
      <div 
        v-if="isOpen"
        class="absolute z-50 mt-2 bg-white rounded-xl shadow-dropdown border border-crm-border py-1 min-w-[160px] overflow-hidden"
        :class="[alignClasses]"
      >
        <slot />
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { onClickOutside } from '@vueuse/core';

const props = defineProps({
  align: {
    type: String,
    default: 'right' // left, right
  }
});

const isOpen = ref(false);
const dropdownRef = ref(null);

const toggle = () => {
  isOpen.value = !isOpen.value;
};

const close = () => {
  isOpen.value = false;
};

onClickOutside(dropdownRef, close);

const alignClasses = computed(() => {
  return props.align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left';
});

defineExpose({ close });
</script>

<style scoped>
.dropdown-enter-active { transition: all 0.1s ease-out; }
.dropdown-leave-active { transition: all 0.08s ease-in; }
.dropdown-enter-from { opacity: 0; transform: scale(0.95) translateY(-5px); }
.dropdown-leave-to { opacity: 0; transform: scale(0.95) translateY(-5px); }
</style>
