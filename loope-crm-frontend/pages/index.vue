<script setup>
definePageMeta({
  middleware: 'auth'
});

const auth = useAuthStore();

// Redirect to the appropriate dashboard based on role
if (auth.isSuperAdmin) {
  navigateTo('/super/branches');
} else if (auth.user?.role === 'EXTERNAL_ENGINEER') {
  navigateTo('/engineer');
} else {
  navigateTo('/dashboard');
}
</script>

<template>
  <div class="flex items-center justify-center min-h-screen">
    <div class="w-10 h-10 border-4 border-crm-accent border-t-transparent rounded-full animate-spin"></div>
  </div>
</template>
