<template>
  <span :class="['inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold', colorClass]">
    <component :is="icon" class="w-3.5 h-3.5" />
    {{ label }}
  </span>
</template>

<script setup>
import { ShieldCheck, Briefcase, User, Wrench } from 'lucide-vue-next';

const props = defineProps({
  role: {
    type: String,
    required: true
  }
});

const config = computed(() => {
  switch (props.role?.toUpperCase()) {
    case 'ADMIN':
      return { icon: ShieldCheck, label: 'Admin', colorClass: 'badge-admin' };
    case 'MANAGER':
      return { icon: Briefcase, label: 'Manager', colorClass: 'badge-manager' };
    case 'ENGINEER':
      return { icon: Wrench, label: 'Engineer', colorClass: 'badge-engineer' };
    case 'EXTERNAL_ENGINEER':
      return { icon: Wrench, label: 'External Engineer', colorClass: 'badge-external' };
    default:
      return { icon: User, label: 'Agent', colorClass: 'badge-agent' };
  }
});

const icon = computed(() => config.value.icon);
const label = computed(() => config.value.label);
const colorClass = computed(() => config.value.colorClass);
</script>

<style scoped>
.badge-admin    { background: #F5F3FF; color: #6D28D9; }
.badge-manager  { background: #EEF2FF; color: #4338CA; }
.badge-engineer { background: #ECFEFF; color: #0891B2; }
.badge-agent    { background: #F0F9FF; color: #0369A1; }
.badge-external { background: #FFF7ED; color: #C2410C; }
</style>
