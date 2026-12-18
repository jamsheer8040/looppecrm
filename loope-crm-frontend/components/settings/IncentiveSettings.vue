<template>
  <div class="space-y-8">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h2 class="text-2xl font-bold text-crm-text">Stars &amp; Incentive Rules</h2>
        <p class="text-sm text-crm-muted mt-1">
          Track stars monthly per role with configurable minimum gates, finalize eligibility quarterly, and reward higher tiers.
        </p>
      </div>
      <UiButton :loading="incentivesStore.saving" data-save-incentive-config @click="handleSave">
        <template #leading><Save class="w-4 h-4" /></template>
        Save Star Rules
      </UiButton>
    </div>

    <div v-if="!form" class="py-12 flex justify-center">
      <div class="w-8 h-8 border-4 border-crm-accent border-t-transparent rounded-full animate-spin" />
    </div>

    <template v-else>
      <!-- 1. Quarterly Eligibility Tiers -->
      <div class="bg-white border border-crm-border rounded-xl p-6 shadow-sm space-y-5">
        <div class="flex items-center justify-between gap-4 pb-3 border-b border-crm-border">
          <div class="flex items-center gap-3">
            <div class="p-2 bg-amber-50 text-amber-600 rounded-lg">
              <Award class="w-5 h-5" />
            </div>
            <div>
              <h3 class="text-base font-bold text-crm-text">Quarterly Tiers &amp; Bonus Multipliers</h3>
              <p class="text-xs text-crm-muted">Percentage is based on each role's configured Quarterly Gate (100% = minimum eligible gate)</p>
            </div>
          </div>
          <UiButton variant="secondary" size="sm" @click="addTier">
            <template #leading><Plus class="w-3.5 h-3.5" /></template>
            Add Tier
          </UiButton>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            v-for="(tier, idx) in form.tiers"
            :key="idx"
            class="p-4 rounded-xl border border-crm-border bg-crm-raised/30 space-y-3"
          >
            <div class="flex items-center justify-between gap-2">
              <input
                v-model="tier.name"
                type="text"
                maxlength="40"
                class="font-bold text-sm text-crm-text bg-white border border-crm-border rounded-lg px-2.5 py-1.5 w-36 focus:outline-none focus:border-crm-accent"
                placeholder="Tier name"
              />
              <button
                v-if="form.tiers.length > 1"
                type="button"
                class="p-1.5 rounded-lg text-crm-muted hover:text-rose-600 hover:bg-rose-50"
                title="Remove tier"
                @click="form.tiers.splice(idx, 1)"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[10px] font-bold uppercase tracking-wider text-crm-muted mb-1">Gate % Req.</label>
                <input
                  v-model.number="tier.minGatePercent"
                  type="number"
                  min="100"
                  max="500"
                  class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-sm font-bold tabular-nums focus:outline-none focus:border-crm-accent"
                />
              </div>
              <div>
                <label class="block text-[10px] font-bold uppercase tracking-wider text-crm-muted mb-1">Bonus %</label>
                <input
                  v-model.number="tier.bonusPercent"
                  type="number"
                  min="0"
                  max="500"
                  step="1"
                  class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-sm font-bold text-emerald-700 tabular-nums focus:outline-none focus:border-crm-accent"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Per-Role Gates & Criteria -->
      <div class="bg-white border border-crm-border rounded-xl p-6 shadow-sm space-y-6">
        <div class="flex items-center gap-3 pb-3 border-b border-crm-border">
          <div class="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <Star class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-base font-bold text-crm-text">Role-Specific Gates &amp; Star Criteria</h3>
            <p class="text-xs text-crm-muted">Select a staff role to configure its monthly milestone, quarterly gate, and earning criteria</p>
          </div>
        </div>

        <!-- Role Selector Tabs -->
        <div class="flex flex-wrap gap-1.5 p-1 bg-crm-raised rounded-xl border border-crm-border">
          <button
            v-for="rk in ROLE_KEYS"
            :key="rk"
            type="button"
            class="px-3.5 py-2 rounded-lg text-xs font-bold transition-all"
            :class="activeRole === rk ? 'bg-white text-crm-accent shadow-sm border border-crm-border' : 'text-crm-muted hover:text-crm-text'"
            @click="activeRole = rk"
          >
            {{ form.roles[rk]?.label || rk }}
          </button>
        </div>

        <div v-if="activeRoleConfig" class="space-y-6">
          <!-- Role Participation & Gates -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-indigo-50/40 border border-indigo-100">
            <div class="flex items-center justify-between md:justify-start gap-3">
              <input
                :id="`role-enabled-${activeRole}`"
                v-model="activeRoleConfig.enabled"
                type="checkbox"
                class="w-4 h-4 rounded border-crm-border text-indigo-600 focus:ring-indigo-500"
              />
              <label :for="`role-enabled-${activeRole}`" class="text-sm font-bold text-crm-text cursor-pointer">
                Collect Stars Enabled
              </label>
            </div>

            <div>
              <label class="block text-[10px] font-black uppercase tracking-wider text-indigo-500 mb-1">
                Monthly Milestone Guide (⭐)
              </label>
              <input
                v-model.number="activeRoleConfig.monthlyGate"
                type="number"
                min="0"
                max="1000"
                class="w-full bg-white border border-crm-border rounded-lg px-3 py-2 text-sm font-bold tabular-nums focus:outline-none focus:border-crm-accent"
              />
            </div>

            <div>
              <label class="block text-[10px] font-black uppercase tracking-wider text-indigo-600 mb-1">
                Quarterly Final Gate (⭐)
              </label>
              <input
                v-model.number="activeRoleConfig.quarterlyGate"
                type="number"
                min="0"
                max="3000"
                :data-quarterly-gate="activeRole"
                class="w-full bg-white border border-indigo-200 rounded-lg px-3 py-2 text-sm font-black text-indigo-900 tabular-nums focus:outline-none focus:border-crm-accent"
              />
            </div>
          </div>

          <!-- Role Rules List -->
          <div class="border border-crm-border rounded-xl overflow-hidden">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-crm-raised/70 text-[10px] font-bold uppercase tracking-widest text-crm-muted">
                  <th class="border-b border-r border-crm-border px-3 py-2.5 w-12 text-center">On</th>
                  <th class="border-b border-r border-crm-border px-3 py-2.5">Criterion</th>
                  <th class="border-b border-r border-crm-border px-3 py-2.5 w-28 text-center">Stars (⭐)</th>
                  <th class="border-b border-r border-crm-border px-3 py-2.5 w-32 text-center">Daily Cap (⭐)</th>
                  <th class="border-b border-crm-border px-3 py-2.5 w-36 text-center">Threshold</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(rule, rKey) in activeRoleConfig.rules"
                  :key="rKey"
                  class="hover:bg-crm-raised/20"
                  :class="!rule.enabled ? 'opacity-60' : ''"
                >
                  <td class="border-b border-r border-crm-border px-3 py-2.5 text-center">
                    <input
                      v-model="rule.enabled"
                      type="checkbox"
                      class="w-4 h-4 rounded border-crm-border text-indigo-600 focus:ring-indigo-500"
                    />
                  </td>
                  <td class="border-b border-r border-crm-border px-3 py-2.5">
                    <p class="text-sm font-semibold text-crm-text">{{ rule.label }}</p>
                    <p class="text-xs text-crm-muted">{{ rule.description }}</p>
                  </td>
                  <td class="border-b border-r border-crm-border p-1.5">
                    <input
                      v-model.number="rule.points"
                      type="number"
                      min="0"
                      max="100"
                      class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-sm font-bold text-center tabular-nums focus:outline-none focus:border-crm-accent"
                    />
                  </td>
                  <td class="border-b border-r border-crm-border p-1.5 text-center">
                    <input
                      v-if="rule.dailyCap !== undefined"
                      v-model.number="rule.dailyCap"
                      type="number"
                      min="0"
                      max="500"
                      title="0 = unlimited per day"
                      class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-sm text-center tabular-nums focus:outline-none focus:border-crm-accent"
                    />
                    <span v-else class="text-xs text-crm-muted">Per event</span>
                  </td>
                  <td class="border-b border-crm-border p-1.5 text-center">
                    <input
                      v-if="rule.threshold !== undefined"
                      v-model.number="rule.threshold"
                      type="number"
                      min="0"
                      step="1"
                      class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-sm text-center tabular-nums focus:outline-none focus:border-crm-accent"
                    />
                    <span v-else class="text-xs text-crm-muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { Award, Star, Save, Plus, Trash2 } from 'lucide-vue-next';

const ROLE_KEYS = ['AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER', 'MANAGER', 'ADMIN', 'SUPER'];

const incentivesStore = useIncentivesStore();
const ui = useUiStore();

const form = ref(null);
const activeRole = ref('AGENT');

const activeRoleConfig = computed(() => form.value?.roles?.[activeRole.value] || null);

const load = async () => {
  const cfg = await incentivesStore.fetchConfig();
  form.value = JSON.parse(JSON.stringify(cfg));
};

const addTier = () => {
  form.value.tiers.push({
    key: `TIER_${form.value.tiers.length + 1}`,
    name: 'Platinum',
    minGatePercent: 200,
    bonusPercent: 30,
    color: 'indigo'
  });
};

const handleSave = async () => {
  try {
    const saved = await incentivesStore.saveConfig(form.value);
    form.value = JSON.parse(JSON.stringify(saved));
  } catch (err) {
    ui.addToast({ type: 'danger', message: err?.data?.message || err.message || 'Could not save star rules' });
  }
};

onMounted(load);
</script>
