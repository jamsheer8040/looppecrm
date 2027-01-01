// The "who is this assigned to" choices used on forms: me first, then Unassigned, then the rest of the team.
export const UNASSIGNED = 'unassigned';
// Forms where nothing picked means the customer's owner: that choice comes first.
export const withOwner = (options, owner) => [{ label: owner?.name ? `${owner.name} (customer's owner)` : "Customer's owner (automatic)", value: '' }, ...options.filter(o => o.value !== owner?.id)];

// What the server expects: null = unassigned, undefined = not chosen (the server uses the signed-in user).
export const assigneeValue = v => (v === UNASSIGNED ? null : v || undefined);

export const useAssignees = () => {
  const auth = useAuthStore();
  const people = ref([]);
  const isManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(auth.user?.role));
  const canTake = computed(() => isManager.value || auth.user?.role === 'AGENT');
  const myId = computed(() => auth.user?.id || '');
  const options = computed(() => [
    { label: `Me (${auth.user?.name || 'myself'})`, value: myId.value },
    { label: 'Unassigned', value: UNASSIGNED },
    ...people.value.filter(u => u.id !== myId.value).map(u => ({ label: u.name, value: u.id }))
  ]);
  const load = async () => {
    if (people.value.length) return;
    try {
      const res = await useApi().get('/users', { limit: 200, status: 'ACTIVE' });
      people.value = (res?.data || res || []).filter(u => u.role !== 'EXTERNAL_ENGINEER').sort((a, b) => a.name.localeCompare(b.name));
    } catch { people.value = []; }
  };
  return { people, options, isManager, canTake, myId, load };
};
