<template>
  <div class="flex flex-col items-center justify-center min-h-[70vh] text-center px-4">
    <div class="relative mb-8">
      <div class="text-[120px] font-black text-crm-bg leading-none select-none">404</div>
      <div class="absolute inset-0 flex items-center justify-center">
        <div class="w-16 h-16 bg-white rounded-2xl shadow-xl flex items-center justify-center text-crm-accent animate-bounce">
          <Search class="w-8 h-8" />
        </div>
      </div>
    </div>
    
    <h2 class="text-2xl font-bold text-crm-text mb-2">Page not found</h2>
    <p class="text-crm-text-secondary max-w-md mb-8">
      Oops! The page you're looking for doesn't exist or has been moved. 
      Let's get you back on track.
    </p>

    <div class="flex flex-wrap items-center justify-center gap-4">
      <NuxtLink to="/dashboard">
        <UiButton>
          <template #leading><Home class="w-4 h-4" /></template>
          Back to Dashboard
        </UiButton>
      </NuxtLink>
      <UiButton variant="secondary" @click="$router.back()">
        <template #leading><ArrowLeft class="w-4 h-4" /></template>
        Go Back
      </UiButton>
    </div>
  </div>
</template>

<script setup>
import { Search, Home, ArrowLeft } from 'lucide-vue-next';

definePageMeta({
  layout: 'default'
});
</script>
