<template>
  <div v-if="ordersStore.currentOrder" class="space-y-8 pb-20 py-6 max-w-full">
    <!-- TOP SECTION: Order Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-4">
        <NuxtLink to="/orders" class="p-2 rounded-lg hover:bg-white border border-transparent hover:border-crm-border transition-all text-crm-muted">
          <ChevronLeft class="w-5 h-5" />
        </NuxtLink>
        <div>
          <div class="flex items-center gap-3">
             <h2 class="text-2xl font-bold text-crm-text">
              Order #{{ ordersStore.currentOrder.orderNumber }}
            </h2>
            <OrdersOrderStatusBadge :status="ordersStore.currentOrder.status" />
          </div>
          <p class="text-sm text-crm-text-secondary mt-1">
            Customer: <span class="font-bold text-crm-text">{{ ordersStore.currentOrder.customer?.name }}</span>
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <UiFlag type="order" size="md" :id="ordersStore.currentOrder.id" :label="ordersStore.currentOrder.orderNumber" />
        <NuxtLink v-if="authStore.hasPermission('purchases', 'create')" :to="{ path: '/purchases/new', query: { salesOrderId: ordersStore.currentOrder.id } }"><UiButton variant="secondary">Create Purchase Order</UiButton></NuxtLink>
        <PocsCreateButton source-type="SALES_ORDER" :source-id="ordersStore.currentOrder.id" />
        <TicketsCreateButton type="SUPPORT" field="customerId" :id="ordersStore.currentOrder.customerId" :label="ordersStore.currentOrder.customer?.name" text="Support Ticket" />
        <!-- Status Update Selector (Admin/Manager) -->
        <div v-if="isAdminOrManager" class="flex items-center gap-2 bg-white border border-crm-border p-1.5 rounded-xl shadow-sm">
           <UiSelect 
              v-model="pendingStatus" 
              :options="statusOptions" 
              class="w-40 border-none shadow-none focus:ring-0" 
           />
           <UiButton 
            size="sm" 
            class="bg-crm-accent text-white" 
            :disabled="pendingStatus === ordersStore.currentOrder.status || updatingStatus"
            @click="handleStatusUpdate"
           >
             Update
           </UiButton>
        </div>
      </div>
    </div>

    <!-- Service tickets: installation is offered until one exists -->
    <TicketsLinked field="salesOrderId" :id="ordersStore.currentOrder.id" :label="ordersStore.currentOrder.orderNumber"
      :offer="{ type: 'INSTALLATION', text: 'Create Installation Ticket', prompt: 'This order has no installation ticket yet. Create one to schedule the engineer (details are pre-filled from the order).' }" />

    <!-- Info Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <UiCard title="Customer Information" class="h-full">
        <div class="space-y-4">
          <div class="flex items-center gap-4">
             <UiAvatar :name="ordersStore.currentOrder.customer?.name" size="md" />
             <div>
               <p class="text-sm font-bold text-crm-text">{{ ordersStore.currentOrder.customer?.name }}</p>
               <p class="text-[10px] text-crm-muted font-bold uppercase tracking-tight">{{ ordersStore.currentOrder.customer?.company || 'Individual' }}</p>
             </div>
          </div>
          <div class="pt-4 border-t border-crm-border/50 grid grid-cols-2 gap-4">
            <div>
              <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Phone</p>
              <p class="text-xs font-medium">{{ ordersStore.currentOrder.customer?.phone || '-' }}</p>
            </div>
            <div>
               <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Email</p>
               <p class="text-xs font-medium truncate">{{ ordersStore.currentOrder.customer?.email || '-' }}</p>
            </div>
          </div>
        </div>
      </UiCard>

      <UiCard title="Order Summary" class="h-full">
        <div class="space-y-4">
           <div v-if="authStore.canViewFinancials" class="space-y-2" data-order-totals>
              <div class="flex items-center justify-between text-xs"><span class="text-crm-muted">Subtotal</span><span class="font-semibold text-crm-text">{{ vatMoney(ordersStore.currentOrder.totalAmount) }}</span></div>
              <div v-if="vatRate !== null" class="flex items-center justify-between text-xs"><span class="text-crm-muted">VAT {{ vatRate }}%</span><span class="font-semibold text-crm-text">{{ vatMoney(vatOf(ordersStore.currentOrder.totalAmount)) }}</span></div>
              <div class="flex items-center justify-between"><span class="text-xs text-crm-muted">{{ vatRate === null ? 'Total before VAT' : 'Total Amount' }}</span><span class="text-lg font-black text-crm-accent">{{ vatMoney(withVat(ordersStore.currentOrder.totalAmount)) }}</span></div>
              <p v-if="ordersStore.currentOrder.quote?.currency" class="text-[11px] text-crm-muted" data-order-quoted>Quoted {{ currencyStore.formatIn(ordersStore.currentOrder.quote.currency, ordersStore.currentOrder.quote.currencyTotal) }} before VAT, at {{ currencyStore.rateText(ordersStore.currentOrder.quote.currency, currencyStore.codeFor(ordersStore.currentOrder.branchId), ordersStore.currentOrder.quote.exchangeRate) }}</p>
           </div>
           <div v-else class="flex items-center justify-between">
              <span class="text-xs text-crm-muted font-bold">Order Status</span>
              <span class="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-full uppercase tracking-wider">{{ ordersStore.currentOrder.status }}</span>
           </div>
           <div class="pt-4 border-t border-crm-border/50" data-order-assignee>
              <p class="text-xs text-crm-muted mb-2">Assigned to</p>
              <UiAssigneePicker :person="ordersStore.currentOrder.assignedTo" :can-change="['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role)" take-type="order" :take-id="ordersStore.currentOrder.id" :save="saveAssignee" @taken="ordersStore.fetchOrderById(route.params.id)" />
              <UiTransfer type="order" :id="ordersStore.currentOrder.id" :owner-id="ordersStore.currentOrder.assignedTo?.id" class="mt-3" @changed="ordersStore.fetchOrderById(route.params.id)" />
           </div>
           <div class="pt-4 border-t border-crm-border/50 flex items-center justify-between gap-4">
              <UiButton v-if="authStore.hasPermission('deals', 'view')" variant="ghost" size="xs" class="flex-1" @click="navigateTo(`/deals/${ordersStore.currentOrder.dealId}`)">
                <template #leading><LinkIcon class="w-3.5 h-3.5" /></template>
                View Deal
              </UiButton>
              <UiButton v-if="authStore.hasPermission('quotes', 'view')" variant="ghost" size="xs" class="flex-1" @click="navigateToQuote">
                <template #leading><FileText class="w-3.5 h-3.5" /></template>
                View Quote
              </UiButton>
           </div>
        </div>
      </UiCard>

      <UiCard title="Execution Progress" class="h-full">
        <div class="h-full flex flex-col justify-center gap-6">
           <OrdersExecutionProgressBar :stages="ordersStore.currentOrder.executionStages || []" />
           
           <!-- Celebration Banner -->
           <div v-if="isExecutionComplete" class="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center gap-4 animate-bounce-subtle">
              <div class="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
                <Check class="w-6 h-6 stroke-[3]" />
              </div>
              <div>
                <p class="text-sm font-black text-emerald-900">Order fully executed ✓</p>
                <p class="text-xs text-emerald-700">All stages have been completed successfully.</p>
              </div>
           </div>
        </div>
      </UiCard>
    </div>

    <!-- ORDER BOQ / LINE ITEMS SECTION -->
    <div class="space-y-4 pt-4 border-t border-crm-border">
       <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-crm-text flex items-center gap-2">
            Bill of Quantities (BOQ)
            <UiBadge v-if="ordersStore.currentOrder.items" variant="indigo" size="xs">
              {{ ordersStore.currentOrder.items.length }} Items
            </UiBadge>
          </h3>
       </div>

       <div v-if="!ordersStore.currentOrder.items || !ordersStore.currentOrder.items.length" class="py-8 bg-white border border-crm-border border-dashed rounded-2xl flex flex-col items-center justify-center text-center">
          <p class="text-sm font-bold text-crm-muted">No BOQ line items specified for this order</p>
       </div>

       <div v-else class="overflow-x-auto bg-white rounded-2xl border border-crm-border shadow-xs">
          <table class="w-full text-left border-collapse">
             <thead>
                <tr class="bg-crm-raised/60 border-b border-crm-border text-[11px] font-bold uppercase tracking-wider text-crm-muted">
                   <th class="py-3 px-4">Item / Product</th>
                   <th class="py-3 px-4 text-center">Quantity</th>
                   <th v-if="authStore.canViewFinancials" class="py-3 px-4 text-right">Unit Price</th>
                   <th v-if="authStore.canViewFinancials" class="py-3 px-4 text-right">Total Price</th>
                </tr>
             </thead>
             <tbody class="divide-y divide-crm-border/40 text-xs">
                <tr v-for="item in ordersStore.currentOrder.items" :key="item.id" class="hover:bg-crm-raised/30 transition-colors">
                   <td class="py-3 px-4">
                      <p class="font-bold text-crm-text">{{ item.productName || item.title || 'Custom Item' }}</p>
                      <p v-if="item.description" class="text-[11px] text-crm-muted mt-0.5 whitespace-pre-line">{{ item.description }}</p>
                   </td>
                   <td class="py-3 px-4 text-center font-bold text-crm-text">
                      {{ item.quantity }}
                   </td>
                   <td v-if="authStore.canViewFinancials" class="py-3 px-4 text-right text-crm-muted">
                      {{ formatCurrency(item.unitPrice) }}
                   </td>
                   <td v-if="authStore.canViewFinancials" class="py-3 px-4 text-right font-bold text-crm-accent">
                      {{ formatCurrency(item.totalPrice) }}
                   </td>
                </tr>
             </tbody>
          </table>
       </div>
    </div>

    <!-- EXECUTION BOARD -->
    <div class="space-y-4">
       <div class="flex items-center justify-between pt-4 border-t border-crm-border">
          <h3 class="text-base font-bold text-crm-text flex items-center gap-2">
            Execution Board
            <UiBadge v-if="ordersStore.currentOrder.executionStages" variant="indigo" size="xs">
              {{ ordersStore.currentOrder.executionStages.length }} Stages
            </UiBadge>
          </h3>
          <UiButton v-if="isAdminOrManager" variant="secondary" size="sm" @click="showAddStage = true">
            <template #leading><Plus class="w-4 h-4" /></template>
            Add Custom Stage
          </UiButton>
       </div>

       <div class="flex items-start gap-2.5 overflow-x-auto pb-4 scrollbar-thin">
          <OrdersExecutionStageCard 
            v-for="stage in ordersStore.currentOrder.executionStages" 
            :key="stage.id" 
            :stage="stage"
            :can-manage="isAdminOrManager"
            :is-active="isStageActive(stage)"
            @update-status="val => handleStageUpdate(stage.id, val)"
            @assign="openAssignModal"
            @update-notes="val => handleNotesUpdate(stage.id, val)"
          />

          <!-- Inline Add Stage Form -->
          <div v-if="showAddStage" class="flex-shrink-0 w-44 bg-crm-raised/50 border border-dashed border-crm-border rounded-xl p-3 flex flex-col justify-center items-center gap-2.5 h-[146px]">
             <div class="space-y-1 w-full">
                <label class="text-[10px] uppercase font-bold text-crm-muted">New Stage Name</label>
                <input v-model="newStageName" type="text" placeholder="e.g. Packing..." class="w-full bg-white border border-crm-border rounded-lg px-2.5 py-1.5 text-xs focus:ring-1 focus:ring-crm-accent" />
             </div>
             <div class="flex items-center gap-1.5 w-full">
                <UiButton size="xs" variant="ghost" class="flex-1" @click="showAddStage = false">Cancel</UiButton>
                <UiButton size="xs" class="bg-crm-accent text-white flex-1" :disabled="!newStageName.trim()" @click="handleAddStage">Create</UiButton>
             </div>
          </div>
       </div>
    </div>

    <!-- ORDER TASKS SECTION -->
    <div class="space-y-4">
       <div class="flex items-center justify-between pt-4 border-t border-crm-border">
          <h3 class="text-base font-bold text-crm-text">Execution Tasks</h3>
          <UiButton size="sm" variant="secondary" @click="showTaskModal = true">
            <template #leading><Plus class="w-4 h-4" /></template>
            Add Task
          </UiButton>
       </div>

       <div v-if="!filteredTasks.length" class="py-12 bg-white border border-crm-border border-dashed rounded-2xl flex flex-col items-center justify-center text-center">
          <div class="p-3 bg-slate-50 rounded-full text-slate-300 mb-2">
            <CheckSquare class="w-8 h-8" />
          </div>
          <p class="text-sm font-bold text-crm-muted">No execution tasks yet</p>
          <p class="text-xs text-crm-muted mt-1">Add tasks to keep the team focused.</p>
       </div>

       <div v-else class="space-y-2">
          <TasksTaskItem 
            v-for="task in filteredTasks" 
            :key="task.id" 
            :task="task" 
            @complete="tasksStore.completeTask"
            @uncomplete="tasksStore.uncompleteTask"
            @delete="tasksStore.deleteTask"
          />
       </div>
    </div>

    <!-- Modals -->
    <OrdersAssignUserModal 
      v-model="showAssignModal" 
      :stage="activeStage" 
      @assigned="handleAssignment"
    />

    <TasksTaskFormModal 
      v-model="showTaskModal" 
      :sales-order-id="ordersStore.currentOrder.id"
      @saved="tasksStore.fetchTasks({ salesOrderId: ordersStore.currentOrder.id })"
    />
  </div>

  <div v-else class="flex flex-col items-center justify-center py-20 px-6">
    <UiSkeleton width="60px" height="60px" rounded="full" class="mb-4" />
    <UiSkeleton width="300px" height="24px" class="mb-2" />
    <UiSkeleton width="200px" height="16px" />
  </div>
</template>

<script setup>
import { 
  ChevronLeft, Package, Check, 
  Plus, CheckSquare, Link as LinkIcon, 
  FileText, ChevronRight 
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const route = useRoute();
const currencyStore = useCurrencyStore();
const ordersStore = useOrdersStore();
const tasksStore = useTasksStore();
const authStore = useAuthStore();
const nuxtApp = useNuxtApp();

const pendingStatus = ref('');
const updatingStatus = ref(false);
const showAddStage = ref(false);
const newStageName = ref('');
const showAssignModal = ref(false);
const activeStage = ref(null);
const showTaskModal = ref(false);

const isAdminOrManager = computed(() => ['ADMIN', 'MANAGER'].includes(authStore.user?.role));

const statusOptions = [
  { label: 'New', value: 'NEW' },
  { label: 'Processing', value: 'PROCESSING' },
  { label: 'Quality Check', value: 'QUALITY_CHECK' },
  { label: 'Shipping', value: 'SHIPPING' },
  { label: 'Delivered', value: 'DELIVERED' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Cancelled', value: 'CANCELLED' }
];

const filteredTasks = computed(() => {
  return (tasksStore.tasks || [])
    .filter(t => t.salesOrderId === route.params.id)
    .sort((a,b) => (a.status === 'DONE' ? 1 : -1));
});

const isExecutionComplete = computed(() => {
  const stages = ordersStore.currentOrder?.executionStages;
  if (!stages || !stages.length) return false;
  return stages.every(s => ['COMPLETED', 'SKIPPED'].includes(s.status));
});

onMounted(() => {
  init();
  setupSockets();
});

onBeforeUnmount(() => {
  const socket = nuxtApp.$socket();
  if (socket) {
    socket.off('execution:stage_updated');
    socket.off('order:status_updated');
  }
});

const init = async () => {
  const id = route.params.id;
  await ordersStore.fetchOrderById(id);
  if (ordersStore.currentOrder) {
    pendingStatus.value = ordersStore.currentOrder.status;
    tasksStore.fetchTasks({ salesOrderId: id });
  }
};

const setupSockets = () => {
  const socket = nuxtApp.$socket();
  if (!socket) return;

  socket.on('execution:stage_updated', (data) => {
    // Check if it belongs to current order
    if (ordersStore.currentOrder?.id === data.orderId || ordersStore.currentOrder?.executionStages?.some(s => s.id === data.id)) {
      ordersStore.fetchOrderById(route.params.id);
    }
  });

  socket.on('order:status_updated', (data) => {
    if (ordersStore.currentOrder?.id === data.id) {
       ordersStore.currentOrder.status = data.status;
       pendingStatus.value = data.status;
    }
  });
};

const handleStatusUpdate = async () => {
  updatingStatus.value = true;
  try {
    await ordersStore.updateOrderStatus(ordersStore.currentOrder.id, pendingStatus.value);
  } finally {
    updatingStatus.value = false;
  }
};

const isStageActive = (stage) => {
  if (stage.status === 'IN_PROGRESS') return true;
  // If first PENDING stage
  const pending = (ordersStore.currentOrder.executionStages || []).filter(s => s.status === 'PENDING');
  return pending[0]?.id === stage.id;
};

const handleStageUpdate = async (stageId, status) => {
  await ordersStore.updateStageStatus(ordersStore.currentOrder.id, stageId, status);
};

const { rate: vatRate, vatOf, withVat, money: vatMoney } = useVat(() => currencyStore.codeFor(ordersStore.currentOrder?.branchId));
const saveAssignee = async assignedToId => {
  const saved = await useApi().patch(`/orders/${ordersStore.currentOrder.id}/assignee`, { assignedToId });
  ordersStore.currentOrder.assignedTo = saved.assignedTo;
};

const openAssignModal = (stage) => {
  activeStage.value = stage;
  showAssignModal.value = true;
};

const handleAssignment = async (userId) => {
  await ordersStore.assignStage(ordersStore.currentOrder.id, activeStage.value.id, userId);
};

const handleNotesUpdate = async (stageId, notes) => {
  await ordersStore.updateNotes(ordersStore.currentOrder.id, stageId, notes);
};

const handleAddStage = async () => {
  const nextOrder = (ordersStore.currentOrder.executionStages?.length || 0) + 1;
  await ordersStore.addCustomStage(ordersStore.currentOrder.id, newStageName.value, nextOrder);
  newStageName.value = '';
  showAddStage.value = false;
};

const navigateToQuote = () => {
  if (ordersStore.currentOrder.quoteId) {
    navigateTo(`/quotes/${ordersStore.currentOrder.quoteId}`);
  }
};

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value, currencyStore.codeFor(ordersStore.currentOrder?.branchId));
};
</script>

<style scoped>
.animate-bounce-subtle {
  animation: bounce-subtle 3s infinite;
}

@keyframes bounce-subtle {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}

/* Hide scrollbar for Chrome, Safari and Opera */
.scrollbar-thin::-webkit-scrollbar {
  height: 6px;
}
.scrollbar-thin::-webkit-scrollbar-thumb {
  background: #E2E8F0;
  border-radius: 10px;
}
.scrollbar-thin::-webkit-scrollbar-track {
  background: transparent;
}
</style>
