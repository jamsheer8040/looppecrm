<template>
  <div class="pt-6 max-w-full">
    <!-- Header Section -->
    <div class="bg-crm-bg pb-3 space-y-4 pt-0">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 class="text-lg font-bold text-crm-text">Customers</h2>
          <p class="text-[10px] text-crm-text-secondary mt-0.5">Manage your existing clients and accounts</p>
        </div>
        <div>
          <UiButton size="sm" @click="openAddModal">
            <template #leading><Plus class="w-4 h-4" /></template>
            Add Customer
          </UiButton>
        </div>
      </div>




      <!-- Filters & Tabs Bar -->
      <div class="bg-white border border-crm-border rounded-xl p-3 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <!-- Status Tabs -->
        <div class="flex items-center gap-1.5 bg-crm-raised/50 p-1 rounded-lg border border-crm-border text-xs font-semibold">
          <button
            v-for="tab in statusTabs"
            :key="tab.value"
            type="button"
            @click="selectedStatus = tab.value; page = 1"
            class="px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5"
            :class="selectedStatus === tab.value ? 'bg-white text-crm-text shadow-sm border border-crm-border/60 font-bold' : 'text-crm-muted hover:text-crm-text'"
          >
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div class="w-full md:w-80 flex items-center gap-2">
          <UiInput
            v-model="search"
            placeholder="Search customers..."
            no-margin
            class="w-full"
          >
            <template #leading><Search class="w-4 h-4" /></template>
          </UiInput>

          <UiButton variant="secondary" size="sm" @click="resetFilters">
            Reset
          </UiButton>
        </div>
      </div>
    </div>

    <!-- List View -->
    <div class="space-y-4 pt-4">
      <UiTable
        :columns="columns"
        :items="customersStore.customers"
        :loading="customersStore.loading"
        clickable
        sticky-headers
        @row-click="goToCustomer"
      >
        <template #row="{ item, index }">
          <tr 
            @click="goToCustomer(item)"
            class="cursor-pointer hover:bg-crm-raised/30 transition-colors border-b border-crm-border last:border-0 group"
            :class="{ 'relative z-30': activeMenuId === item.id }"
          >
            <td class="py-4 px-5 font-semibold">
              <div class="flex items-center gap-3">
                <UiAvatar :name="item.name" size="sm" />
                <div class="flex flex-col">
                  <span>{{ item.name }}</span>
                  <span class="text-[10px] text-crm-muted font-normal uppercase">{{ item.email || '-' }}</span>
                </div>
              </div>
            </td>
            <td class="py-4 px-5 text-xs">{{ item.company || '-' }}</td>
            <td class="py-4 px-5">
              <span 
                v-if="item.status === 'APPROVED'" 
                class="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full"
              >
                <CheckCircle2 class="w-3 h-3 text-emerald-600" /> Active Client
              </span>
              <span 
                v-else 
                class="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold px-2 py-0.5 rounded-full"
                title="Lead/Prospect without confirmed Sales Order"
              >
                <Clock class="w-3 h-3 text-amber-600" /> Unapproved Prospect
              </span>
            </td>
            <td class="py-4 px-5 text-xs">{{ item.phone || '-' }}</td>
            <td class="py-4 px-5 text-xs">{{ item.country || '-' }}</td>
            <td class="py-4 px-5">
              <UiBadge variant="indigo">{{ item._count?.salesorder || 0 }} Orders</UiBadge>
            </td>
            <td class="py-4 px-5 text-xs text-crm-muted">{{ formatDate(item.createdAt) }}</td>
            <td class="py-4 px-5" @click.stop>
              <div class="relative inline-block text-left">
                <button
                  type="button"
                  @click="activeMenuId = activeMenuId === item.id ? null : item.id"
                  class="p-1.5 rounded-lg hover:bg-crm-raised text-crm-muted hover:text-crm-text transition-colors border border-transparent hover:border-crm-border"
                  title="Customer Actions"
                >
                  <MoreVertical class="w-4 h-4" />
                </button>

                <!-- Dropdown Menu -->
                <div
                  v-if="activeMenuId === item.id"
                  :class="[
                    'absolute right-0 w-52 bg-white rounded-xl shadow-2xl border border-crm-border py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100',
                    index >= (customersStore.customers.length - 2) && customersStore.customers.length > 2 ? 'bottom-full mb-1' : 'top-full mt-1'
                  ]"
                >
                  <!-- 1. View Customer Details -->
                  <button
                    type="button"
                    @click="goToCustomer(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-medium text-crm-text hover:bg-crm-raised flex items-center gap-2.5 transition-colors"
                  >
                    <Eye class="w-3.5 h-3.5 text-crm-accent" />
                    <span>View Customer</span>
                  </button>

                  <!-- 2. Edit Customer -->
                  <button
                    type="button"
                    @click="openEditModal(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-medium text-crm-text hover:bg-crm-raised flex items-center gap-2.5 transition-colors"
                  >
                    <Edit3 class="w-3.5 h-3.5 text-crm-muted" />
                    <span>Edit Customer</span>
                  </button>

                  <!-- 3. Make Inactive / Active Toggle -->
                  <button
                    type="button"
                    @click="toggleCustomerStatus(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-semibold flex items-center gap-2.5 transition-colors"
                    :class="item.status === 'APPROVED' ? 'text-amber-700 hover:bg-amber-50' : 'text-emerald-700 hover:bg-emerald-50'"
                  >
                    <component :is="item.status === 'APPROVED' ? UserX : UserCheck" class="w-3.5 h-3.5" />
                    <span>{{ item.status === 'APPROVED' ? 'Mark Inactive (Prospect)' : 'Approve & Mark Active' }}</span>
                  </button>

                  <div v-if="authStore.isSuperAdmin || authStore.isAdmin" class="my-1 border-t border-crm-border/60"></div>

                  <!-- 4. Delete Customer (Block if transactions exist) -->
                  <button
                    v-if="authStore.isSuperAdmin || authStore.isAdmin"
                    type="button"
                    @click="handleDeleteCustomer(item); activeMenuId = null"
                    class="w-full px-3.5 py-2 text-xs font-semibold text-crm-danger hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                    :class="{ 'opacity-60': (item._count?.salesorder || 0) > 0 }"
                  >
                    <Trash2 class="w-3.5 h-3.5 text-crm-danger" />
                    <span>Delete Customer</span>
                  </button>
                </div>
              </div>
            </td>
          </tr>
        </template>
      </UiTable>

      
      <!-- Bottom Spacer -->
      <div class="h-10"></div>

      <UiPagination
        v-model="page"
        :total="customersStore.totalCustomers"
        :limit="limit"
      />
    </div>

    <!-- Customer Form Modal (Create / Edit) -->
    <CustomersCustomerFormModal
      v-model="showFormModal"
      :customer="selectedCustomer"
      @saved="customersStore.fetchCustomers(currentParams)"
    />
  </div>
</template>

<script setup>
import { Search, Trash2, Plus, CheckCircle2, Clock, MoreVertical, Eye, Edit3, UserCheck, UserX } from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const router = useRouter();
const customersStore = useCustomersStore();
const authStore = useAuthStore();
const toast = useToast();

const showFormModal = ref(false);
const selectedCustomer = ref(null);
const activeMenuId = ref(null);

const search = ref('');
const selectedStatus = ref('');
const page = ref(1);
const limit = 20;

let searchTimeout = null;

// Click outside to close active menu
onMounted(() => {
  window.addEventListener('click', () => {
    activeMenuId.value = null;
  });
});

const statusTabs = [
  { label: 'All Customers', value: '' },
  { label: 'Approved (Active)', value: 'APPROVED' },
  { label: 'Unapproved (Prospects)', value: 'UNAPPROVED' }
];

const columns = [
  { label: 'Customer', key: 'name' },
  { label: 'Company', key: 'company' },
  { label: 'Account Status', key: 'status' },
  { label: 'Phone', key: 'phone' },
  { label: 'Country', key: 'country' },
  { label: 'Orders', key: 'orders' },
  { label: 'Since', key: 'createdAt' },
  { label: '', key: 'actions' }
];

const currentParams = computed(() => ({
  page: page.value,
  limit: limit,
  search: search.value,
  status: selectedStatus.value || undefined
}));

watch(currentParams, (p) => {
  if (searchTimeout) clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    customersStore.fetchCustomers(p);
  }, 300);
}, { immediate: true, deep: true });

const resetFilters = () => {
  search.value = '';
  selectedStatus.value = '';
  page.value = 1;
};

const goToCustomer = (customer) => {
  navigateTo(`/customers/${customer.id}`);
};

const openAddModal = () => {
  selectedCustomer.value = null;
  showFormModal.value = true;
};

const openEditModal = (customer) => {
  selectedCustomer.value = customer;
  showFormModal.value = true;
};

const toggleCustomerStatus = async (customer) => {
  const newStatus = customer.status === 'APPROVED' ? 'UNAPPROVED' : 'APPROVED';
  try {
    await customersStore.updateCustomer(customer.id, { status: newStatus });
    toast.showSuccess(`Customer status updated to ${newStatus === 'APPROVED' ? 'Active Client' : 'Prospect'}`);
    customersStore.fetchCustomers(currentParams.value);
  } catch (err) {
    toast.showError(err?.message || 'Failed to update customer status');
  }
};

const handleDeleteCustomer = async (customer) => {
  const orderCount = customer._count?.salesorder || 0;
  if (orderCount > 0) {
    toast.showError(`Cannot delete customer "${customer.name}" because they have ${orderCount} existing order(s)/transaction(s) linked to their account.`);
    return;
  }

  if (confirm(`Are you sure you want to delete ${customer.name}? This action cannot be undone.`)) {
    try {
      await customersStore.deleteCustomer(customer.id);
      toast.showSuccess(`Customer ${customer.name} deleted successfully`);
      customersStore.fetchCustomers(currentParams.value);
    } catch (err) {
      const msg = err?.data?.message || err?.message || 'Failed to delete customer';
      toast.showError(msg);
    }
  }
};

const formatDate = (date) => {
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};
</script>
