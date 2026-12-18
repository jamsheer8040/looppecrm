<template>
  <div
    v-if="summary"
    class="rounded-xl border p-3.5 space-y-2.5 transition-colors"
    :class="panelSurfaceClass"
    data-dashboard-star-track
  >
    <!-- Track Signal Header -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="relative flex h-2.5 w-2.5 shrink-0">
          <span
            v-if="signal.pulse"
            class="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
            :class="signal.dotClass"
          />
          <span class="relative inline-flex rounded-full h-2.5 w-2.5" :class="signal.dotClass" />
        </span>
        <span class="text-[11px] font-black uppercase tracking-wider text-crm-text truncate">
          Star Track · {{ signal.label }}
        </span>
      </div>

      <NuxtLink
        to="/incentives"
        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors shrink-0"
        :class="signal.badgeClass"
        data-star-track-link
      >
        <Star class="w-3 h-3 fill-current" />
        <span class="tabular-nums">{{ summary.monthStars }}/{{ summary.monthlyGate }} Mo</span>
        <span class="opacity-60">·</span>
        <span class="tabular-nums">{{ summary.quarterStars }}/{{ summary.quarterlyGate }} {{ shortQuarter }}</span>
      </NuxtLink>
    </div>

    <!-- Compact Progress Bar toward Quarter Gate -->
    <div class="h-1.5 bg-white/80 rounded-full overflow-hidden border border-crm-border/40">
      <div
        class="h-full rounded-full transition-all duration-500"
        :class="signal.barClass"
        :style="{ width: `${quarterProgressPct}%` }"
      />
    </div>

    <!-- Actionable Star Earning Hint -->
    <div class="flex items-center justify-between gap-2 text-[11px]">
      <div class="flex items-start gap-1.5 text-crm-text-secondary min-w-0">
        <Sparkles class="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
        <p class="leading-snug truncate" :title="hintText">{{ hintText }}</p>
      </div>
      <NuxtLink to="/incentives" class="text-[10px] font-bold text-indigo-600 hover:underline shrink-0">
        Details →
      </NuxtLink>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { Star, Sparkles } from 'lucide-vue-next';

const props = defineProps({
  summary: { type: Object, default: null }
});

const shortQuarter = computed(() => {
  const qk = props.summary?.quarterKey || '';
  const parts = qk.split('-');
  return parts[1] || 'Qtr';
});

const quarterProgressPct = computed(() => {
  const s = props.summary;
  if (!s) return 0;
  const gate = Number(s.quarterlyGate || 0);
  if (gate <= 0) return s.quarterStars > 0 ? 100 : 0;
  return Math.min(100, Math.round((Number(s.quarterStars || 0) / gate) * 100));
});

const signal = computed(() => {
  const s = props.summary;
  if (!s) return { label: 'Loading', dotClass: 'bg-slate-400', badgeClass: 'bg-slate-50 text-slate-600 border-slate-200', barClass: 'bg-slate-400', pulse: false };

  if (s.eligible) {
    return {
      label: s.bonusPercent > 0 ? `Eligible · ${s.tierName} (+${s.bonusPercent}%)` : `Eligible (${s.tierName})`,
      dotClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
      barClass: 'bg-emerald-500',
      pulse: true
    };
  }
  if (s.monthlyMet) {
    return {
      label: 'On Pace · Monthly Goal Met',
      dotClass: 'bg-indigo-500',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100',
      barClass: 'bg-indigo-500',
      pulse: true
    };
  }
  // Check pace within current month
  const day = new Date(Date.now() + 4 * 3600000).getUTCDate();
  const expectedByToday = Math.max(1, Math.floor((Number(s.monthlyGate || 0) * day) / 30));
  if (Number(s.monthStars || 0) >= expectedByToday) {
    return {
      label: 'On Track',
      dotClass: 'bg-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
      barClass: 'bg-gradient-to-r from-amber-500 to-emerald-500',
      pulse: false
    };
  }
  return {
    label: 'Boost Needed',
    dotClass: 'bg-amber-500',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
    barClass: 'bg-amber-500',
    pulse: true
  };
});

const panelSurfaceClass = computed(() => {
  const s = props.summary;
  if (!s) return 'bg-crm-bg border-crm-border/60';
  if (s.eligible) return 'bg-emerald-50/40 border-emerald-200/80';
  if (signal.value.label === 'Boost Needed') return 'bg-amber-50/50 border-amber-200/80';
  return 'bg-indigo-50/40 border-indigo-100';
});

const hintText = computed(() => {
  const s = props.summary;
  if (!s) return '';
  const activeRules = (s.rules || []).filter(r => r.enabled && r.points > 0);
  const topHints = [...activeRules]
    .sort((a, b) => b.points - a.points)
    .slice(0, 2)
    .map(r => `${r.label} (+${r.points}⭐)`);

  if (!s.eligible) {
    const need = Math.max(0, Number(s.quarterlyGate || 0) - Number(s.quarterStars || 0));
    if (topHints.length) return `Need ${need}⭐ for gate · Try: ${topHints.join(' or ')}`;
    return `Need ${need} more ⭐ this quarter to qualify for incentive`;
  }
  const sortedTiers = [...(s.tiers || [])].sort((a, b) => a.minGatePercent - b.minGatePercent);
  const nextTier = sortedTiers.find(t => Number(s.quarterStars || 0) < Math.ceil((Number(s.quarterlyGate || 0) * t.minGatePercent) / 100));
  if (nextTier) {
    const target = Math.ceil((Number(s.quarterlyGate || 0) * nextTier.minGatePercent) / 100);
    const diff = Math.max(0, target - Number(s.quarterStars || 0));
    return `${diff}⭐ away from ${nextTier.name} (+${nextTier.bonusPercent}%)${topHints.length ? ` · ${topHints[0]}` : ''}`;
  }
  return `Top tier unlocked!${topHints.length ? ` Keep earning via ${topHints[0]}` : ''}`;
});
</script>
