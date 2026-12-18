<template>
  <div class="py-6 min-h-screen pb-20 max-w-full space-y-6">
    <!-- Page Header -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <div class="flex items-center gap-2.5">
          <h1 class="text-3xl font-bold text-crm-text tracking-tight">Stars &amp; Incentives</h1>
          <span
            v-if="overview?.locked"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
            data-quarter-locked-badge
          >
            <Lock class="w-3.5 h-3.5" />
            Finalized
          </span>
        </div>
        <p class="text-crm-text-secondary mt-1">
          Monthly star milestones per role with quarterly eligibility finalization and bonus tiers.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <select
          v-model="selectedQuarter"
          class="bg-white border border-crm-border rounded-xl px-3.5 py-2 text-sm font-bold text-crm-text focus:outline-none focus:border-crm-accent"
          data-quarter-select
          @change="reloadAll"
        >
          <option v-for="q in quarterOptions" :key="q" :value="q">{{ q }}</option>
        </select>

        <UiButton v-if="canConfigure" variant="secondary" @click="navigateTo('/settings?tab=incentives')">
          <template #leading><SlidersHorizontal class="w-4 h-4" /></template>
          Rules &amp; Gates
        </UiButton>

        <UiButton v-if="overview?.isLeader" variant="secondary" @click="exportCsv">
          <template #leading><Download class="w-4 h-4" /></template>
          Export CSV
        </UiButton>

        <template v-if="canFinalize">
          <UiButton
            v-if="!overview?.locked"
            data-finalize-quarter-btn
            @click="showFinalizeModal = true"
          >
            <template #leading><Lock class="w-4 h-4" /></template>
            Finalize Quarter
          </UiButton>
          <UiButton
            v-else
            variant="secondary"
            :loading="incentivesStore.saving"
            data-reopen-quarter-btn
            @click="handleReopen"
          >
            <template #leading><Unlock class="w-4 h-4" /></template>
            Reopen Quarter
          </UiButton>
        </template>
      </div>
    </div>

    <!-- Personal Scorecard Hero -->
    <div v-if="mySummary" class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <!-- Monthly Progress -->
      <div class="bg-white border border-crm-border rounded-2xl p-5 shadow-sm flex flex-col justify-between">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-crm-muted">This Month ({{ mySummary.currentMonthKey }})</p>
            <div class="flex items-baseline gap-2 mt-1">
              <span class="text-3xl font-black text-crm-text tabular-nums">{{ mySummary.monthStars }}</span>
              <span class="text-sm font-semibold text-crm-muted">/ {{ mySummary.monthlyGate }} ⭐ guide</span>
            </div>
          </div>
          <span
            class="px-2.5 py-1 rounded-full text-[11px] font-bold"
            :class="mySummary.monthlyMet ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'"
          >
            {{ mySummary.monthlyMet ? 'Monthly Goal Met' : `${Math.max(0, mySummary.monthlyGate - mySummary.monthStars)} ⭐ left` }}
          </span>
        </div>
        <div class="mt-4">
          <div class="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              class="h-full bg-indigo-600 rounded-full transition-all duration-500"
              :style="{ width: `${progressPct(mySummary.monthStars, mySummary.monthlyGate)}%` }"
            />
          </div>
          <p class="text-xs text-crm-muted mt-2">
            Role criteria: <span class="font-semibold text-crm-text">{{ mySummary.roleLabel }}</span>
          </p>
        </div>
      </div>

      <!-- Quarterly Gate & Tier -->
      <div class="bg-white border border-crm-border rounded-2xl p-5 shadow-sm flex flex-col justify-between">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-crm-muted">Quarter Progress ({{ mySummary.quarterKey }})</p>
            <div class="flex items-baseline gap-2 mt-1">
              <span class="text-3xl font-black text-crm-text tabular-nums">{{ mySummary.quarterStars }}</span>
              <span class="text-sm font-semibold text-crm-muted">/ {{ mySummary.quarterlyGate }} ⭐ gate</span>
            </div>
          </div>
          <span
            class="px-2.5 py-1 rounded-full text-[11px] font-bold"
            :class="mySummary.eligible ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'"
          >
            {{ mySummary.eligible ? `${mySummary.tierName}${mySummary.bonusPercent ? ` (+${mySummary.bonusPercent}%)` : ''}` : 'Below Gate' }}
          </span>
        </div>
        <div class="mt-4">
          <div class="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-500"
              :class="mySummary.eligible ? 'bg-emerald-500' : 'bg-amber-500'"
              :style="{ width: `${progressPct(mySummary.quarterStars, mySummary.quarterlyGate)}%` }"
            />
          </div>
          <p class="text-xs text-crm-muted mt-2">
            <template v-if="overview?.myRank">
              Standing: <span class="font-semibold text-crm-text">#{{ overview.myRank.rank }}</span> of {{ overview.myRank.totalStaff }} staff
            </template>
            <template v-else>
              Quarterly gate determines final incentive eligibility
            </template>
          </p>
        </div>
      </div>

      <!-- How I Earn Stars -->
      <div class="bg-white border border-crm-border rounded-2xl p-5 shadow-sm flex flex-col justify-between">
        <div class="flex items-center justify-between gap-2 mb-2">
          <p class="text-[11px] font-bold uppercase tracking-wider text-crm-muted">Ways to Earn ({{ mySummary.roleLabel }})</p>
          <button type="button" class="text-xs font-bold text-crm-accent hover:underline" @click="openLedgerForSelf">
            My Star Log
          </button>
        </div>
        <div class="space-y-1.5 max-h-28 overflow-y-auto pr-1">
          <div
            v-for="rule in myActiveRules"
            :key="rule.key"
            class="flex items-center justify-between gap-2 text-xs py-1 border-b border-crm-border/40 last:border-0"
          >
            <span class="text-crm-text font-medium truncate">{{ rule.label }}</span>
            <span class="font-bold text-amber-600 shrink-0">+{{ rule.points }} ⭐</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Lock Status Notice -->
    <div
      v-if="overview?.locked && overview?.lockInfo"
      class="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-emerald-900"
    >
      <div>
        <span class="font-bold">{{ overview.quarterKey }}</span> was finalized by
        <span class="font-bold">{{ overview.lockInfo.finalizedBy?.name || 'Admin' }}</span>
        on {{ formatDate(overview.lockInfo.finalizedAt) }}.
        <span v-if="overview.lockInfo.notes" class="italic ml-1">Note: {{ overview.lockInfo.notes }}</span>
      </div>
      <span class="font-bold uppercase tracking-wider text-[10px]">Snapshot Locked</span>
    </div>

    <!-- Filters Bar (for Leaders) -->
    <div v-if="overview?.isLeader" class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-crm-border shadow-sm">
      <div class="flex flex-wrap items-center gap-3">
        <div class="relative w-full sm:w-64">
          <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted" />
          <input
            v-model="search"
            type="text"
            placeholder="Search staff name..."
            class="w-full bg-white border border-crm-border rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-crm-accent"
          />
        </div>
        <select
          v-model="roleFilter"
          class="bg-white border border-crm-border rounded-xl px-3 py-2 text-sm font-medium text-crm-text focus:outline-none focus:border-crm-accent"
        >
          <option value="">All Roles</option>
          <option value="AGENT">Sales Agent</option>
          <option value="ENGINEER">Service Engineer</option>
          <option value="EXTERNAL_ENGINEER">External Engineer</option>
          <option value="MANAGER">Manager</option>
          <option value="ADMIN">Branch Admin</option>
          <option value="SUPER">Super Admin</option>
        </select>
        <select
          v-model="eligibilityFilter"
          class="bg-white border border-crm-border rounded-xl px-3 py-2 text-sm font-medium text-crm-text focus:outline-none focus:border-crm-accent"
        >
          <option value="ALL">All Statuses</option>
          <option value="ELIGIBLE">Eligible Only</option>
          <option value="NOT_ELIGIBLE">Below Gate Only</option>
        </select>
      </div>

      <div class="flex items-center gap-4 text-xs font-semibold text-crm-muted">
        <span>Staff: <strong class="text-crm-text">{{ filteredRows.length }}</strong></span>
        <span>Eligible: <strong class="text-emerald-600">{{ filteredRows.filter(r => r.eligible).length }}</strong></span>
      </div>
    </div>

    <!-- Staff Quarter Table -->
    <div class="bg-white border border-crm-border rounded-2xl overflow-hidden shadow-sm">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-crm-raised/70 text-[10px] uppercase tracking-widest font-bold text-crm-muted border-b border-crm-border">
              <th class="px-4 py-3">Staff</th>
              <th class="px-3 py-3">Role</th>
              <th class="px-3 py-3 text-center">{{ monthLabel(0) }}</th>
              <th class="px-3 py-3 text-center">{{ monthLabel(1) }}</th>
              <th class="px-3 py-3 text-center">{{ monthLabel(2) }}</th>
              <th class="px-3 py-3 text-right">Q-Total</th>
              <th class="px-3 py-3 text-right">Gate</th>
              <th class="px-3 py-3 text-center">Eligibility &amp; Tier</th>
              <th class="px-3 py-3 text-right">Bonus</th>
              <th class="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-crm-border text-sm">
            <tr v-if="incentivesStore.loading">
              <td colspan="10" class="py-12 text-center text-crm-muted">Loading incentive standings...</td>
            </tr>
            <tr v-else-if="filteredRows.length === 0">
              <td colspan="10" class="py-12 text-center text-crm-muted">No staff records match these filters.</td>
            </tr>
            <tr
              v-for="row in filteredRows"
              :key="row.userId"
              class="hover:bg-crm-raised/20 transition-colors"
              :data-incentive-row="row.userId"
            >
              <td class="px-4 py-3">
                <div class="flex items-center gap-2.5">
                  <UiAvatar :name="row.name" size="xs" />
                  <div class="min-w-0">
                    <p class="font-bold text-crm-text truncate">{{ row.name }}</p>
                    <p class="text-[11px] text-crm-muted truncate">{{ row.branch?.name || row.email }}</p>
                  </div>
                </div>
              </td>
              <td class="px-3 py-3">
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                  {{ row.role }}
                </span>
              </td>
              <td class="px-3 py-3 text-center tabular-nums">
                <span :class="row.m1 >= row.monthlyGate && row.monthlyGate > 0 ? 'text-emerald-600 font-bold' : 'text-crm-text'">
                  {{ row.m1 }}
                </span>
              </td>
              <td class="px-3 py-3 text-center tabular-nums">
                <span :class="row.m2 >= row.monthlyGate && row.monthlyGate > 0 ? 'text-emerald-600 font-bold' : 'text-crm-text'">
                  {{ row.m2 }}
                </span>
              </td>
              <td class="px-3 py-3 text-center tabular-nums">
                <span :class="row.m3 >= row.monthlyGate && row.monthlyGate > 0 ? 'text-emerald-600 font-bold' : 'text-crm-text'">
                  {{ row.m3 }}
                </span>
              </td>
              <td class="px-3 py-3 text-right font-black text-crm-text tabular-nums">{{ row.totalStars }} ⭐</td>
              <td class="px-3 py-3 text-right text-crm-muted tabular-nums">{{ row.quarterlyGate }} ⭐</td>
              <td class="px-3 py-3 text-center">
                <span
                  class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold"
                  :class="tierBadgeClass(row)"
                >
                  {{ row.tierName }}
                </span>
              </td>
              <td class="px-3 py-3 text-right font-bold tabular-nums" :class="row.bonusPercent > 0 ? 'text-emerald-600' : 'text-crm-muted'">
                {{ row.bonusPercent > 0 ? `+${row.bonusPercent}%` : '—' }}
              </td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    class="px-2.5 py-1 rounded-lg border border-crm-border text-xs font-semibold text-crm-text hover:bg-crm-raised"
                    @click="openLedger(row)"
                  >
                    Log
                  </button>
                  <button
                    v-if="overview?.isLeader && !overview?.locked"
                    type="button"
                    class="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                    :data-adjust-stars-btn="row.userId"
                    @click="openAdjustModal(row)"
                  >
                    +/− ⭐
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Star Ledger Modal -->
    <UiModal v-model="showLedgerModal" :title="`Star Log · ${ledgerUser?.name || ''}`" size="lg">
      <div class="space-y-3">
        <div v-if="incentivesStore.ledgerLoading" class="py-8 text-center text-sm text-crm-muted">Loading star entries...</div>
        <div v-else-if="incentivesStore.ledgerEntries.length === 0" class="py-8 text-center text-sm text-crm-muted">
          No star entries recorded in {{ selectedQuarter }}.
        </div>
        <div v-else class="divide-y divide-crm-border border border-crm-border rounded-xl overflow-hidden">
          <div
            v-for="entry in incentivesStore.ledgerEntries"
            :key="entry.id"
            class="px-4 py-3 flex items-center justify-between gap-3 bg-white"
          >
            <div class="min-w-0">
              <p class="text-sm font-semibold text-crm-text truncate">{{ entry.title }}</p>
              <p class="text-xs text-crm-muted mt-0.5">
                {{ entry.monthKey }} · {{ entry.ruleKey }}
                <span v-if="entry.awardedBy?.name"> · By {{ entry.awardedBy.name }}</span>
                <span class="ml-1">· {{ formatDate(entry.createdAt) }}</span>
              </p>
            </div>
            <span
              class="text-sm font-black shrink-0 tabular-nums"
              :class="entry.points > 0 ? 'text-emerald-600' : 'text-rose-600'"
            >
              {{ entry.points > 0 ? `+${entry.points}` : entry.points }} ⭐
            </span>
          </div>
        </div>
      </div>
    </UiModal>

    <!-- Manual Star Adjustment Modal -->
    <UiModal v-model="showAdjustModal" :title="`Adjust Stars · ${adjustForm.userName}`" size="md">
      <div class="space-y-4">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-crm-text-secondary mb-1">Month</label>
            <select
              v-model="adjustForm.monthKey"
              class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none focus:border-crm-accent"
            >
              <option v-for="m in (overview?.months || [])" :key="m" :value="m">{{ m }}</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-crm-text-secondary mb-1">Stars (+ / −)</label>
            <input
              v-model.number="adjustForm.points"
              type="number"
              min="-25"
              max="25"
              data-adjust-points-input
              class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm font-bold tabular-nums focus:outline-none focus:border-crm-accent"
            />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-crm-text-secondary mb-1">Reason Note</label>
          <textarea
            v-model="adjustForm.note"
            rows="3"
            maxlength="500"
            placeholder="e.g. Assisted complex customer tender win..."
            data-adjust-note-input
            class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-crm-accent"
          />
        </div>
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="showAdjustModal = false">Cancel</UiButton>
        <UiButton :loading="incentivesStore.saving" data-save-adjust-btn @click="submitAdjustment">Apply Stars</UiButton>
      </template>
    </UiModal>

    <!-- Finalize Quarter Modal -->
    <UiModal v-model="showFinalizeModal" :title="`Finalize Quarter · ${selectedQuarter}`" size="md">
      <div class="space-y-4">
        <p class="text-sm text-crm-text-secondary leading-relaxed">
          Finalizing <span class="font-bold text-crm-text">{{ selectedQuarter }}</span> saves a locked payout eligibility snapshot
          based on each staff member's quarterly star total vs their configured gate. Automated star logging and manual adjustments for this quarter will stop until reopened.
        </p>
        <div>
          <label class="block text-xs font-bold text-crm-text-secondary mb-1">Finalization Note (Optional)</label>
          <textarea
            v-model="finalizeNote"
            rows="2"
            placeholder="e.g. Approved for Q4 commission run"
            class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-crm-accent"
          />
        </div>
      </div>
      <template #footer>
        <UiButton variant="ghost" @click="showFinalizeModal = false">Cancel</UiButton>
        <UiButton :loading="incentivesStore.saving" data-confirm-finalize-btn @click="confirmFinalize">Lock &amp; Finalize</UiButton>
      </template>
    </UiModal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { Lock, Unlock, SlidersHorizontal, Download, Search } from 'lucide-vue-next';

definePageMeta({ middleware: 'auth' });

const authStore = useAuthStore();
const branchesStore = useBranchesStore();
const incentivesStore = useIncentivesStore();
const ui = useUiStore();

const currentQuarter = () => {
  const d = new Date(Date.now() + 4 * 3600000);
  return `${d.getUTCFullYear()}-Q${Math.ceil((d.getUTCMonth() + 1) / 3)}`;
};

const quarterOptions = computed(() => {
  const nowQ = currentQuarter();
  const [y, qPart] = nowQ.split('-Q');
  const yr = Number(y);
  const list = [];
  for (const year of [yr - 1, yr, yr + 1]) {
    for (let q = 1; q <= 4; q++) list.push(`${year}-Q${q}`);
  }
  return list.reverse();
});

const selectedQuarter = ref(currentQuarter());
const search = ref('');
const roleFilter = ref('');
const eligibilityFilter = ref('ALL');

const showLedgerModal = ref(false);
const ledgerUser = ref(null);
const showAdjustModal = ref(false);
const adjustForm = ref({ userId: '', userName: '', monthKey: '', points: 2, note: '' });
const showFinalizeModal = ref(false);
const finalizeNote = ref('');

const canConfigure = computed(() => ['SUPER', 'ADMIN'].includes(authStore.user?.role) || authStore.hasPermission('settings', 'edit_general'));
const canFinalize = computed(() => ['SUPER', 'ADMIN'].includes(authStore.user?.role));

const mySummary = computed(() => incentivesStore.mySummary);
const overview = computed(() => incentivesStore.overview);
const myActiveRules = computed(() => (mySummary.value?.rules || []).filter(r => r.enabled && r.points > 0));

const filteredRows = computed(() => {
  const rows = overview.value?.rows || [];
  return rows.filter(r => {
    if (roleFilter.value && r.role !== roleFilter.value) return false;
    if (eligibilityFilter.value === 'ELIGIBLE' && !r.eligible) return false;
    if (eligibilityFilter.value === 'NOT_ELIGIBLE' && r.eligible) return false;
    if (search.value.trim()) {
      const q = search.value.trim().toLowerCase();
      if (!`${r.name} ${r.email}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });
});

const monthLabel = (idx) => {
  const key = overview.value?.months?.[idx];
  if (!key) return `M${idx + 1}`;
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short' });
};

const progressPct = (val, gate) => {
  if (!gate || gate <= 0) return val > 0 ? 100 : 0;
  return Math.min(100, Math.round((Number(val || 0) / Number(gate)) * 100));
};

const tierBadgeClass = (row) => {
  if (!row.eligible) return 'bg-rose-50 text-rose-700 border border-rose-200';
  if (row.color === 'yellow') return 'bg-yellow-50 text-yellow-800 border border-yellow-300';
  if (row.color === 'slate') return 'bg-slate-100 text-slate-800 border border-slate-300';
  return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
};

const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

const reloadAll = async () => {
  await Promise.all([
    incentivesStore.fetchMySummary(selectedQuarter.value),
    incentivesStore.fetchOverview({
      quarter: selectedQuarter.value,
      branchId: branchesStore.activeBranchId || 'ALL'
    })
  ]);
};

watch(() => branchesStore.activeBranchId, () => {
  reloadAll();
});

const openLedger = async (row) => {
  ledgerUser.value = row;
  showLedgerModal.value = true;
  await incentivesStore.fetchLedger({ quarter: selectedQuarter.value, userId: row.userId });
};

const openLedgerForSelf = () => {
  if (authStore.user) openLedger({ userId: authStore.user.id, name: authStore.user.name });
};

const openAdjustModal = (row) => {
  const months = overview.value?.months || [];
  adjustForm.value = {
    userId: row.userId,
    userName: row.name,
    monthKey: months[months.length - 1] || '',
    points: 2,
    note: ''
  };
  showAdjustModal.value = true;
};

const submitAdjustment = async () => {
  try {
    await incentivesStore.addManualAdjustment({
      userId: adjustForm.value.userId,
      points: adjustForm.value.points,
      monthKey: adjustForm.value.monthKey,
      note: adjustForm.value.note
    });
    showAdjustModal.value = false;
    await reloadAll();
  } catch (err) {
    ui.addToast({ type: 'danger', message: err?.data?.message || err.message || 'Adjustment failed' });
  }
};

const confirmFinalize = async () => {
  try {
    await incentivesStore.finalizeQuarter({
      quarterKey: selectedQuarter.value,
      branchId: branchesStore.activeBranchId || 'ALL',
      notes: finalizeNote.value
    });
    showFinalizeModal.value = false;
    finalizeNote.value = '';
    await reloadAll();
  } catch (err) {
    ui.addToast({ type: 'danger', message: err?.data?.message || err.message || 'Finalize failed' });
  }
};

const handleReopen = async () => {
  try {
    await incentivesStore.reopenQuarter({
      quarterKey: selectedQuarter.value,
      branchId: branchesStore.activeBranchId || 'ALL'
    });
    await reloadAll();
  } catch (err) {
    ui.addToast({ type: 'danger', message: err?.data?.message || err.message || 'Reopen failed' });
  }
};

const exportCsv = () => {
  const months = overview.value?.months || ['M1', 'M2', 'M3'];
  const header = ['Name', 'Role', 'Branch', months[0], months[1], months[2], 'Quarter Total', 'Quarterly Gate', 'Status', 'Tier', 'Bonus %'];
  const lines = [
    header.join(','),
    ...filteredRows.value.map(r => [
      `"${String(r.name || '').replace(/"/g, '""')}"`,
      r.role,
      `"${String(r.branch?.name || '').replace(/"/g, '""')}"`,
      r.m1, r.m2, r.m3, r.totalStars, r.quarterlyGate,
      r.eligible ? 'ELIGIBLE' : 'NOT_ELIGIBLE',
      `"${String(r.tierName || '').replace(/"/g, '""')}"`,
      r.bonusPercent
    ].join(','))
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `incentive_stars_${selectedQuarter.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

onMounted(reloadAll);
</script>
