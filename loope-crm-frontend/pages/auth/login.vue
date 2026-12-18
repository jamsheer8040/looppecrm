<template>
  <NuxtLayout name="auth">
    <div class="bg-white rounded-2xl shadow-modal border border-crm-border p-8 py-10">
      <!-- Logo -->
      <div class="flex flex-col items-center mb-8">
        <div class="w-12 h-12 bg-crm-accent rounded-xl flex items-center justify-center text-white text-xl font-bold shadow-lg shadow-indigo-200 mb-4">
          L
        </div>
        <h1 class="text-xl font-bold text-crm-text">Loope CRM</h1>
        <p class="text-sm text-crm-muted mt-1">Sign in to your workspace</p>
      </div>

      <div class="divider mb-8"></div>

      <form @submit.prevent="handleLogin" class="space-y-6">
        <UiInput
          v-model="email"
          label="Email Address"
          type="email"
          placeholder="name@company.com"
          :disabled="loading"
          required
        >
          <template #leading>
            <Mail class="w-4 h-4" />
          </template>
        </UiInput>

        <UiInput
          v-model="password"
          label="Password"
          :type="showPassword ? 'text' : 'password'"
          placeholder="••••••••"
          :disabled="loading"
          required
        >
          <template #leading>
            <Lock class="w-4 h-4" />
          </template>
          <template #trailing>
            <button type="button" :aria-label="showPassword ? 'Hide password' : 'Show password'" :aria-pressed="showPassword" :title="showPassword ? 'Hide password' : 'Show password'" data-toggle-password class="p-1 -m-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-crm-accent/40" @click="showPassword = !showPassword">
              <Eye v-if="!showPassword" class="w-4 h-4 hover:text-crm-text transition-colors" />
              <EyeOff v-else class="w-4 h-4 hover:text-crm-text transition-colors" />
            </button>
          </template>
        </UiInput>

        <div class="flex items-center justify-between">
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" class="w-4 h-4 rounded border-crm-border text-crm-accent focus:ring-crm-accent" />
            <span class="text-xs text-crm-text-secondary select-none">Remember me</span>
          </label>
          <a href="#" class="text-xs text-crm-accent font-medium hover:underline">Forgot password?</a>
        </div>

        <UiButton
          type="submit"
          class="w-full"
          size="lg"
          :loading="loading"
        >
          Sign In
        </UiButton>
        
        <div v-if="error" class="p-3 bg-rose-50 border border-rose-100 rounded-lg flex items-start gap-2 animate-shake">
          <AlertCircle class="w-4 h-4 text-crm-danger mt-0.5" />
          <p class="text-xs text-crm-danger font-medium leading-normal">{{ error }}</p>
        </div>
      </form>
      
      <div class="mt-8 text-center">
        <p class="text-xs text-crm-muted">
          Don't have an account? 
          <a href="#" class="text-crm-accent font-semibold hover:underline">Contact your administrator</a>
        </p>
      </div>
    </div>
  </NuxtLayout>
</template>

<script setup>
import { Mail, Lock, Eye, EyeOff, AlertCircle } from 'lucide-vue-next';

definePageMeta({
  layout: false
});

const auth = useAuthStore();
const toast = useToast();

const email = ref('');
const password = ref('');
const showPassword = ref(false);
const loading = ref(false);
const error = ref('');

const handleLogin = async () => {
  if (loading.value) return;

  loading.value = true;
  error.value = '';

  try {
    await auth.login(email.value, password.value);
    toast.showSuccess('Welcome back!');
    
    if (auth.isSuperAdmin) {
      navigateTo('/super/branches');
    } else {
      navigateTo(auth.user?.role === 'EXTERNAL_ENGINEER' ? '/engineer' : '/dashboard');
    }
  } catch (err) {
    error.value = err.data?.message || 'Check your credentials and try again.';
    toast.showError('Login failed');
  } finally {
    loading.value = false;
  }
};
</script>

<style scoped>
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}
.animate-shake {
  animation: shake 0.2s ease-in-out 0s 2;
}
</style>
