<template>
  <div v-if="dealsStore.currentDeal" class="space-y-8 pb-10">
    <!-- Top Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-4">
        <NuxtLink to="/deals" class="p-2 rounded-lg hover:bg-white border border-transparent hover:border-crm-border transition-all text-crm-muted">
          <ChevronLeft class="w-5 h-5" />
        </NuxtLink>
        <div>
          <div class="flex items-center gap-3">
            <h2 class="text-2xl font-bold text-crm-text">
              {{ dealsStore.currentDeal.title }}
            </h2>
            <UiBadge :status="dealsStore.currentDeal.status">{{ dealsStore.currentDeal.status }}</UiBadge>
          </div>
          <p class="text-sm text-crm-text-secondary mt-1">
            Expected close: {{ formatDate(dealsStore.currentDeal.expectedCloseDate) }}
          </p>
        </div>
      </div>
      
      <div class="flex items-center gap-3">
        <PocsCreateButton source-type="DEAL" :source-id="dealsStore.currentDeal.id" />
        <TicketsCreateButton type="SITE_VISIT" field="dealId" :id="dealsStore.currentDeal.id" :label="dealsStore.currentDeal.title" text="Site Visit" />
        <UiButton 
          v-if="dealsStore.currentDeal.status === 'OPEN'"
          variant="secondary" 
          size="sm" 
          class="text-rose-600 border-rose-200 hover:bg-rose-50 font-medium" 
          @click="openCloseModal('LOST')"
        >
          <template #leading><Frown class="w-3.5 h-3.5 text-rose-500" /></template>
          Mark Lost
        </UiButton>
        <UiButton variant="secondary" size="sm" @click="showEditModal = true">
          <template #leading><Edit2 class="w-3.5 h-3.5" /></template>
          Edit
        </UiButton>
      </div>
    </div>

    <!-- Won/Lost Banner -->
    <div v-if="dealsStore.currentDeal.status !== 'OPEN'" class="p-4 rounded-xl border flex items-center justify-between" :class="dealsStore.currentDeal.status === 'WON' ? 'bg-green-50 border-green-100' : 'bg-rose-50 border-rose-100'">
      <div class="flex items-center gap-3">
        <div class="p-2 rounded-lg" :class="dealsStore.currentDeal.status === 'WON' ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'">
          <Trophy v-if="dealsStore.currentDeal.status === 'WON'" class="w-5 h-5" />
          <Frown v-else class="w-5 h-5" />
        </div>
        <div>
          <p class="text-sm font-bold text-crm-text">Deal {{ dealsStore.currentDeal.status === 'WON' ? 'Won' : 'Lost' }}</p>
          <p class="text-xs text-crm-text-secondary">{{ dealsStore.currentDeal.notes || 'No closing notes provided.' }}</p>
        </div>
      </div>
      <UiButton variant="ghost" size="sm" @click="reopenDeal">Reopen Deal</UiButton>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- MAIN COLUMN (65%) -->
      <div class="lg:col-span-2 space-y-8">
        <!-- Pipeline Navigation -->
        <UiCard>
          <div class="space-y-6">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold uppercase text-crm-muted tracking-widest">Pipeline Progress</h3>
            </div>
            
            <DealsPipelineStepper 
              :stages="dealsStore.stages" 
              :current-stage-id="dealsStore.currentDeal.stageId" 
            />
          </div>
        </UiCard>

        <!-- Value Stats -->
        <div class="grid grid-cols-1 gap-6">
          <UiCard class="bg-white border-l-4 border-l-crm-accent">
            <div class="space-y-1">
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-widest">Deal Value</p>
              <h4 class="text-2xl font-bold text-crm-text">{{ formatCurrency(dealsStore.currentDeal.value, dealsStore.currentDeal.currency) }}</h4>
            </div>
          </UiCard>
        </div>

        <!-- Quotes Section -->
        <UiCard title="Associated Quotes">
          <template #header-action>
            <UiButton size="xs" variant="ghost" @click="createNewQuote">
              <template #leading><Plus class="w-3 h-3" /></template>
              Create Quote
            </UiButton>
          </template>
          
          <div v-if="!dealsStore.currentDeal.quotes?.length" class="py-8 text-center bg-crm-raised/30 rounded-xl border border-dashed border-crm-border">
            <p class="text-xs text-crm-muted italic">No quotes generated for this deal yet.</p>
          </div>
          
          <div v-else class="space-y-3">
             <NuxtLink v-for="quote in dealsStore.currentDeal?.quotes" :key="quote.id" 
              :to="`/quotes/${quote.id}`"
              class="p-4 rounded-xl border border-crm-border hover:border-crm-accent hover:bg-indigo-50/20 transition-all cursor-pointer group flex items-center justify-between"
            >
                <div class="flex items-center gap-4">
                  <div class="p-2 rounded-lg bg-indigo-50 text-crm-accent">
                    <FileText class="w-5 h-5" />
                  </div>
                  <div>
                    <h5 class="text-sm font-bold text-crm-text">Quote #{{ quote.quoteNumber }}</h5>
                    <p class="text-[10px] text-crm-muted font-medium">{{ formatDate(quote.createdAt) }}</p>
                  </div>
                </div>
                <div class="flex items-center gap-6">
                  <div class="text-right">
                    <p class="text-sm font-bold text-crm-text">{{ formatCurrency(quote.totalAmount) }}</p>
                    <UiBadge :status="quote.status" size="xs">{{ quote.status }}</UiBadge>
                  </div>
                  <ChevronRight class="w-4 h-4 text-crm-muted group-hover:text-crm-accent transition-colors" />
                </div>
             </NuxtLink>
          </div>
        </UiCard>

        <!-- Tasks Section -->
        <UiCard title="Deal Tasks">
           <template #header-action>
            <UiButton size="xs" variant="ghost" @click="showTaskModal = true">
              <template #leading><Plus class="w-3 h-3" /></template>
              Add Task
            </UiButton>
          </template>
          
          <div v-if="!dealsStore.currentDeal.task?.length" class="py-8 text-center">
            <p class="text-xs text-crm-muted italic">No pending tasks.</p>
          </div>
          
          <div v-else class="space-y-2">
            <TasksTaskItem 
              v-for="task in dealsStore.currentDeal.task" 
              :key="task.id" 
              :task="task" 
              @complete="async (id) => { await tasksStore.completeTask(id); await dealsStore.fetchDealById($route.params.id); }"
              @uncomplete="async (id) => { await tasksStore.uncompleteTask(id); await dealsStore.fetchDealById($route.params.id); }"
              @delete="async (id) => { await tasksStore.deleteTask(id); await dealsStore.fetchDealById($route.params.id); }"
            />
          </div>
        </UiCard>
      </div>

      <!-- SIDEBAR COLUMN (35%) -->
      <div class="space-y-6">
        <!-- Associated Lead -->
        <UiCard title="Primary Connection">
          <div class="space-y-4">
            <div class="flex items-center gap-3">
              <UiAvatar :name="dealsStore.currentDeal.lead?.firstName" size="md" />
              <div>
                <h4 class="text-sm font-bold text-crm-text">
                  {{ dealsStore.currentDeal.lead?.firstName }} {{ dealsStore.currentDeal.lead?.lastName }}
                </h4>
                <p class="text-[10px] font-bold text-indigo-500 uppercase tracking-widest">
                  {{ dealsStore.currentDeal.lead?.company || 'Indiviudal' }}
                </p>
              </div>
            </div>
            <div class="pt-4 border-t border-crm-border/50 flex flex-col gap-2">
              <div class="flex items-center justify-between text-xs">
                <span class="text-crm-muted">Email</span>
                <span class="font-medium truncate max-w-[160px]">{{ dealsStore.currentDeal.lead?.email || '-' }}</span>
              </div>
              <div class="flex items-center justify-between text-xs">
                <span class="text-crm-muted">Phone</span>
                <span class="font-medium">{{ dealsStore.currentDeal.lead?.phone || '-' }}</span>
              </div>
            </div>
            <UiButton variant="secondary" class="w-full" size="sm" @click="navigateToLead">
              View Lead Profile
            </UiButton>
          </div>
        </UiCard>

        <!-- Deal Owner -->
        <UiCard title="Deal Ownership">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3">
              <UiAvatar :name="dealsStore.currentDeal.owner?.name" size="sm" />
              <div>
                <p class="text-xs font-bold text-crm-text">{{ dealsStore.currentDeal.owner?.name }}</p>
                <p class="text-[9px] text-crm-muted font-bold uppercase">Account Executive</p>
              </div>
            </div>
            <UiButton v-if="isAdminOrManager" variant="ghost" size="xs" @click="startReassigning">Reassign</UiButton>
          </div>
          <div v-if="isReassigning" class="mt-4 space-y-3 pt-4 border-t border-crm-border">
            <UiSelect v-model="newOwnerId" :options="userOptions" placeholder="Select Agent" />
            <div class="flex justify-end gap-2">
              <UiButton variant="ghost" size="xs" @click="isReassigning = false">Cancel</UiButton>
              <UiButton size="xs" @click="saveReassignee" :loading="reassigning">Save</UiButton>
            </div>
          </div>
        </UiCard>

        <!-- Notes Auto-save -->
        <div class="space-y-2">
           <label class="text-[10px] uppercase font-bold text-crm-muted tracking-widest pl-1">Closing Strategy & Notes</label>
           <textarea
            v-model="notes"
            @blur="handleNotesBlur"
            class="w-full bg-white border border-crm-border rounded-xl px-4 py-4 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all min-h-[200px] shadow-sm"
            placeholder="Document conversations, hurdles, and next steps..."
          ></textarea>
          <div v-if="savingNotes" class="flex justify-end pr-2">
            <span class="text-[9px] text-crm-muted flex items-center gap-1">
              <RefreshCw class="w-2 h-2 animate-spin" /> saving...
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Modals -->
    <DealsDealFormModal
      v-model="showEditModal"
      :deal="dealsStore.currentDeal"
      @saved="dealsStore.fetchDealById($route.params.id)"
    />
    <DealsDealWonLostModal
      v-model="showCloseModal"
      :outcome="selectedOutcome"
      :deal-id="dealsStore.currentDeal.id"
      @closed="dealsStore.fetchDealById($route.params.id)"
    />
    <QuotesQuoteBuilderModal
      v-model="showQuoteModal"
      :deal-id="dealsStore.currentDeal.id"
      :deal="dealsStore.currentDeal"
      :currency="currencyStore.currencyCode"
      @saved="dealsStore.fetchDealById($route.params.id)"
    />
    <TasksTaskFormModal
      v-model="showTaskModal"
      :deal-id="dealsStore.currentDeal.id"
      @saved="dealsStore.fetchDealById($route.params.id)"
    />
    <UiConfirmModal
      v-model="showReopenConfirm"
      title="Reopen Deal"
      message="Are you sure you want to reopen this deal? It will be moved back to the pipeline."
      confirm-label="Reopen"
      variant="warning"
      :loading="reopening"
      @confirm="executeReopen"
    />
  </div>
  <div v-else class="flex flex-col items-center justify-center py-20">
    <UiSkeleton width="60px" height="60px" rounded="full" class="mb-4" />
    <UiSkeleton width="300px" height="24px" class="mb-2" />
    <UiSkeleton width="200px" height="16px" />
  </div>
</template>

<script setup>
import { 
  ChevronLeft, Edit2, Trophy, Frown, 
  ChevronRight, Plus, FileText, 
  RefreshCw 
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const route = useRoute();
const currencyStore = useCurrencyStore();
const dealsStore = useDealsStore();
const tasksStore = useTasksStore();
const authStore = useAuthStore();
const toast = useToast();

const showEditModal = ref(false);
const showCloseModal = ref(false);
const showQuoteModal = ref(false);
const showTaskModal = ref(false);
const selectedOutcome = ref('WON');

const notes = ref('');
const savingNotes = ref(false);
const showReopenConfirm = ref(false);
const reopening = ref(false);

const isAdminOrManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role));

const isReassigning = ref(false);
const newOwnerId = ref('');
const reassigning = ref(false);
const users = ref([]);

const userOptions = computed(() => {
  return users.value.map(u => ({ label: u.name, value: u.id }));
});

const startReassigning = async () => {
  isReassigning.value = true;
  newOwnerId.value = dealsStore.currentDeal?.ownerId || '';
  if (users.value.length === 0) {
    try {
      const api = useApi();
      const res = await api.get('/users');
      users.value = res.data || res;
    } catch (err) {
      console.error('Failed to load users', err);
    }
  }
};

const saveReassignee = async () => {
  reassigning.value = true;
  try {
    await dealsStore.updateDeal(route.params.id, { ownerId: newOwnerId.value });
    toast.showSuccess('Deal reassigned successfully');
    isReassigning.value = false;
    await dealsStore.fetchDealById(route.params.id);
  } catch(err) {
    toast.showError('Failed to reassign deal');
  } finally {
    reassigning.value = false;
  }
};

const weightedValue = computed(() => {
  const deal = dealsStore.currentDeal;
  if (!deal) return 0;
  return Number(deal.value) * (deal.probability / 100);
});

const canMoveToNext = computed(() => {
  const deal = dealsStore.currentDeal;
  if (!deal || deal.status !== 'OPEN') return false;
  const currentIndex = dealsStore.stages.findIndex(s => s.id === deal.stageId);
  return currentIndex < dealsStore.stages.length - 1;
});

onMounted(async () => {
  const id = route.params.id;
  await dealsStore.fetchStages();
  await dealsStore.fetchDealById(id);
  if (dealsStore.currentDeal) {
    notes.value = dealsStore.currentDeal.notes || '';
  }
});

const openCloseModal = (outcome) => {
  selectedOutcome.value = outcome;
  showCloseModal.value = true;
};

const moveToNextStage = async () => {
  const deal = dealsStore.currentDeal;
  const currentIndex = dealsStore.stages.findIndex(s => s.id === deal.stageId);
  const nextStage = dealsStore.stages[currentIndex + 1];
  
  if (nextStage) {
    try {
      await dealsStore.moveDealStage(deal.id, nextStage.id);
      await dealsStore.fetchDealById(deal.id);
      toast.showSuccess(`Moved to ${nextStage.name}`);
    } catch (err) {
      toast.showError('Strategy move failed');
    }
  }
};

const handleNotesBlur = async () => {
  if (notes.value === (dealsStore.currentDeal?.notes || '')) return;
  
  savingNotes.value = true;
  try {
    await dealsStore.updateDeal(dealsStore.currentDeal.id, { notes: notes.value });
  } finally {
    savingNotes.value = false;
  }
};

const reopenDeal = () => {
  showReopenConfirm.value = true;
};

const executeReopen = async () => {
  reopening.value = true;
  try {
    const id = route.params.id;
    await dealsStore.updateDeal(id, { status: 'OPEN' });
    await dealsStore.fetchDealById(id);
    toast.showSuccess('Deal reopened');
    showReopenConfirm.value = false;
  } catch (err) {
    toast.showError('Reopen failed');
  } finally {
    reopening.value = false;
  }
};

const createNewQuote = () => {
  showQuoteModal.value = true;
};

const navigateToLead = () => {
  navigateTo(`/leads/${dealsStore.currentDeal.leadId}`);
};

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value);
};

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};
</script>
