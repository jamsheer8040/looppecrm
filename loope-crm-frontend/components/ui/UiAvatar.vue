<template>
  <div
    :class="[
      'flex items-center justify-center overflow-hidden rounded-full bg-crm-accent text-white font-semibold flex-shrink-0',
      sizeClasses
    ]"
    :title="name"
  >
    <img v-if="imageSrc && !imageFailed" :src="imageSrc" :alt="name" class="h-full w-full object-cover" @error="imageFailed = true" />
    <span v-else>{{ initials }}</span>
  </div>
</template>

<script setup>
const props = defineProps({
  src: { type: String, default: '' },
  name: {
    type: String,
    default: 'User'
  },
  size: {
    type: String,
    default: 'md' // sm, md, lg
  }
});

const config = useRuntimeConfig();
const pageOrigin = useRequestURL().origin;
const imageFailed = ref(false);
watch(() => props.src, () => { imageFailed.value = false; });
const imageSrc = computed(() => {
  if (!props.src) return '';
  try {
    const apiOrigin = new URL(config.public.apiBase, pageOrigin).origin;
    const url = new URL(props.src, props.src.startsWith('/uploads/') ? apiOrigin : pageOrigin);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
});

const initials = computed(() => {
  if (!props.name) return '??';
  const parts = props.name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
});

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm': return 'w-7 h-7 text-[10px]';
    case 'md': return 'w-9 h-9 text-sm';
    case 'lg': return 'w-11 h-11 text-base';
    default: return 'w-9 h-9 text-sm';
  }
});
</script>
