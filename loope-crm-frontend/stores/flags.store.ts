import { defineStore } from 'pinia';

const empty = () => ({ today: '', mine: [] as any[], waiting: [] as any[], snoozed: [] as any[], team: [] as any[], isManager: false, counts: { now: 0, today: 0, soon: 0 } });

// One copy for the header count, the dashboard card and the Flag Center page.
export const useFlagsStore = defineStore('flags', () => {
  const data = ref(empty());
  const loaded = ref(false);
  const failed = ref(false);
  let latest = 0;

  // Subcontractors only have their own jobs.
  const available = computed(() => Boolean(useAuthStore().user) && useAuthStore().user?.role !== 'EXTERNAL_ENGINEER');

  const load = async () => {
    if (!available.value) return;
    const turn = ++latest;
    try {
      const result = await useApi().get('/flags');
      if (turn === latest) { data.value = result; loaded.value = true; failed.value = false; }
    } catch { if (turn === latest) failed.value = true; }
  };
  const reset = () => { latest++; data.value = empty(); loaded.value = false; failed.value = false; };
  const needsYou = computed(() => data.value.counts.now + data.value.counts.today);

  return { available, data, loaded, failed, needsYou, load, reset };
});
