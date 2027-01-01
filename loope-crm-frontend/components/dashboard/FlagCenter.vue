<template>
  <UiCard v-if="flags.available" title="Flag Center" :subtitle="summary" no-padding data-flag-card>
    <template #header-action>
        <div class="flex flex-wrap justify-end gap-2 shrink-0">
          <UiButton variant="secondary" size="sm" @click="adding = true"><template #leading><Plus class="w-3.5 h-3.5" /></template>Add flag</UiButton>
          <NuxtLink to="/flags" class="inline-flex h-7 items-center rounded-lg px-3 text-xs font-medium text-crm-accent hover:bg-crm-raised">Open Flag Center</NuxtLink>
        </div>
    </template>
    <UiSkeleton v-if="!flags.loaded && !flags.failed" class="m-5 h-16" />
    <p v-else-if="flags.failed && !flags.loaded" class="px-5 py-6 text-sm text-crm-muted">Your flags could not be loaded. <button type="button" class="text-crm-accent underline" @click="flags.load()">Try again</button></p>
    <p v-else-if="!flags.data.mine.length" class="px-5 py-6 text-sm text-crm-muted">Nothing needs you right now.</p>
    <template v-else>
      <FlagsList :items="top" @changed="$emit('changed')" />
      <NuxtLink v-if="flags.data.mine.length > top.length" to="/flags" class="block border-t border-crm-border/60 px-5 py-3 text-xs font-medium text-crm-accent hover:bg-crm-raised">Show {{ flags.data.mine.length - top.length }} more</NuxtLink>
    </template>
    <FlagsDialog v-if="adding" v-model="adding" />
  </UiCard>
</template>

<script setup>
import { Plus } from 'lucide-vue-next';
defineEmits(['changed']);
const flags = useFlagsStore();
const adding = ref(false);
const top = computed(() => flags.data.mine.slice(0, 5));
const summary = computed(() => {
  const { now, today, soon } = flags.data.counts;
  const parts = [now && `${now} to act on now`, today && `${today} for today`, soon && `${soon} coming up`, flags.data.waiting.length && `${flags.data.waiting.length} waiting on others`, flags.data.team.length && `${flags.data.team.length} in your team`].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'What needs your attention, most important first';
});
onMounted(flags.load);
defineExpose({ load: flags.load });
</script>
