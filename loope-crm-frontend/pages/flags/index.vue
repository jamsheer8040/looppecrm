<template>
  <div class="space-y-5 pt-4" data-flag-center>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-xl font-bold text-crm-text">Flag Center</h2>
        <p class="text-xs text-crm-text-secondary mt-1">What needs your attention, most important first</p>
      </div>
      <div class="flex gap-2">
        <UiButton variant="secondary" size="sm" @click="flags.load()"><template #leading><RefreshCw class="w-3.5 h-3.5" /></template>Refresh</UiButton>
        <UiButton size="sm" @click="adding = true"><template #leading><Plus class="w-3.5 h-3.5" /></template>Add flag</UiButton>
      </div>
    </div>

    <div class="flex gap-1 overflow-x-auto border-b border-crm-border" role="tablist" aria-label="Flags">
      <button v-for="t in tabs" :key="t.key" type="button" role="tab" :aria-selected="tab === t.key" class="whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors" :class="tab === t.key ? 'border-crm-accent text-crm-accent' : 'border-transparent text-crm-text-secondary hover:text-crm-text'" :data-flag-tab="t.key" @click="tab = t.key">{{ t.label }} <span class="tabular-nums text-xs">{{ t.count }}</span></button>
    </div>

    <UiSkeleton v-if="!flags.loaded && !flags.failed" class="h-40 w-full" />
    <UiCard v-else-if="flags.failed && !flags.loaded"><p class="text-sm text-crm-muted">Your flags could not be loaded. <button type="button" class="text-crm-accent underline" @click="flags.load()">Try again</button></p></UiCard>
    <template v-else-if="tab === 'mine'">
      <UiCard v-for="g in groups" :key="g.band" :title="g.title" :subtitle="g.hint" no-padding :data-flag-band="g.band"><FlagsList :items="g.items" /></UiCard>
      <UiCard v-if="!groups.length"><p class="py-6 text-center text-sm text-crm-muted">Nothing needs you right now.</p></UiCard>
    </template>
    <UiCard v-else no-padding>
      <FlagsList v-if="flags.data[tab].length" :items="flags.data[tab]" :mode="tab" />
      <p v-else class="px-5 py-10 text-center text-sm text-crm-muted">{{ EMPTY[tab] }}</p>
    </UiCard>
    <p v-if="tab === 'team'" class="text-xs text-crm-muted">Shows a person's flag when it is more than a day late or was snoozed 3 times, and transfer requests waiting for an answer.</p>
    <FlagsDialog v-if="adding" v-model="adding" />
  </div>
</template>

<script setup>
import { Plus, RefreshCw } from 'lucide-vue-next';
definePageMeta({ middleware: 'auth' });
const flags = useFlagsStore();
const adding = ref(false); const tab = ref('mine');
const EMPTY = { waiting: 'You are not waiting for anyone.', snoozed: 'Nothing is snoozed.', team: 'No problems in your team.' };
const tabs = computed(() => [
  { key: 'mine', label: 'For you', count: flags.data.mine.length }, { key: 'waiting', label: 'Waiting on others', count: flags.data.waiting.length },
  { key: 'snoozed', label: 'Snoozed', count: flags.data.snoozed.length }, ...(flags.data.isManager ? [{ key: 'team', label: 'Team', count: flags.data.team.length }] : [])
]);
const groups = computed(() => [
  { band: 'NOW', title: 'Act now', hint: 'Late or urgent' }, { band: 'TODAY', title: 'Today', hint: 'Due today, or someone is waiting for your answer' }, { band: 'SOON', title: 'Coming up', hint: '' }
].map(g => ({ ...g, items: flags.data.mine.filter(f => f.band === g.band) })).filter(g => g.items.length));
onMounted(flags.load);
</script>
