<template>
  <div class="space-y-5 pb-10 max-w-2xl mx-auto" data-engineer-jobs>
    <div>
      <h1 class="text-2xl font-bold text-crm-text">My Jobs</h1>
      <p class="text-sm text-crm-text-secondary mt-1">{{ todayLabel }}</p>
    </div>
    <DashboardStarTrackPanel v-if="incentivesStore.mySummary" :summary="incentivesStore.mySummary" />
    <p v-if="error" role="alert" class="text-sm text-crm-danger">{{ error }} <button class="underline" @click="load">Retry</button></p>
    <div v-if="loading && !jobs" class="space-y-3"><UiSkeleton v-for="i in 3" :key="i" class="h-24 w-full" /></div>

    <template v-else-if="jobs">
      <section v-if="jobs.active.length" class="space-y-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-amber-600">On site now</h2>
        <EngineerJobCard v-for="v in jobs.active" :key="v.id" :visit="v" active />
      </section>

      <section class="space-y-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Today</h2>
        <EngineerJobCard v-for="v in today" :key="v.id" :visit="v" />
        <p v-if="!today.length" class="text-sm text-crm-muted bg-white border border-crm-border rounded-xl p-4">No visits scheduled for today.</p>
      </section>

      <section v-if="later.length" class="space-y-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Coming up</h2>
        <EngineerJobCard v-for="v in later" :key="v.id" :visit="v" />
      </section>

      <section v-if="missed.length" class="space-y-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-rose-600">Missed (not checked in)</h2>
        <EngineerJobCard v-for="v in missed" :key="v.id" :visit="v" />
      </section>

      <section v-if="jobs.unscheduled.length" class="space-y-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Assigned to you, no visit yet</h2>
        <NuxtLink v-for="t in jobs.unscheduled" :key="t.id" :to="`/tickets/${t.id}`" class="block bg-white border border-crm-border rounded-xl p-4">
          <div class="flex justify-between gap-2"><span class="text-xs font-semibold text-crm-muted">{{ t.ticketNumber }} · {{ typeLabel(t.type) }}</span><span class="text-xs font-semibold" :class="priorityMeta(t.priority).cls">{{ priorityMeta(t.priority).label }}</span></div>
          <p class="text-sm font-semibold text-crm-text mt-1">{{ t.title }}</p>
          <p class="text-xs text-crm-muted mt-1">{{ t.customer?.name }}<span v-if="t.resolutionDueAt"> · {{ dueText(t.resolutionDueAt) }}</span></p>
        </NuxtLink>
      </section>

      <section v-if="jobs.recent.length" class="space-y-2">
        <h2 class="text-xs font-bold uppercase tracking-wider text-crm-muted">Completed this week</h2>
        <EngineerJobCard v-for="v in jobs.recent" :key="v.id" :visit="v" />
      </section>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { typeLabel, priorityMeta, dueText } from '~/utils/tickets';
definePageMeta({ middleware: 'auth' });
const api = useApi();
const incentivesStore = useIncentivesStore();
const jobs = ref(null); const loading = ref(true); const error = ref('');
const dayKey = d => new Date(new Date(d).getTime() + 4 * 3600000).toISOString().slice(0, 10);
const today0 = dayKey(Date.now());
const todayLabel = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', weekday: 'long', day: 'numeric', month: 'long' });
const today = computed(() => (jobs.value?.upcoming || []).filter(v => dayKey(v.scheduledAt) === today0));
const later = computed(() => (jobs.value?.upcoming || []).filter(v => dayKey(v.scheduledAt) > today0));
const missed = computed(() => (jobs.value?.upcoming || []).filter(v => dayKey(v.scheduledAt) < today0));
async function load() {
  loading.value = true; error.value = '';
  try {
    const [res] = await Promise.all([api.get('/engineer/jobs'), incentivesStore.fetchMySummary()]);
    jobs.value = res;
  } catch (err) { error.value = err.data?.message || 'Could not load your jobs'; }
  finally { loading.value = false; }
}
onMounted(load);
</script>
