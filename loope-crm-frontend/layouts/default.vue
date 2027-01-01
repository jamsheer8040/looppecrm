<template>
  <div class="min-h-screen bg-crm-bg flex overflow-x-hidden">
    <!-- Mobile Sidebar Overlay -->
    <Transition name="fade">
      <div 
        v-if="ui.sidebarOpen && isMobile" 
        class="fixed inset-0 bg-black/30 backdrop-blur-sm z-40"
        @click="ui.sidebarOpen = false"
      />
    </Transition>

    <!-- Sidebar -->
    <aside 
      class="fixed inset-y-0 left-0 w-[240px] bg-white border-r border-crm-border flex flex-col z-50 transition-transform duration-300 ease-in-out shadow-xl lg:shadow-none no-print"
      :class="ui.sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <!-- Logo -->
      <div class="p-6">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 bg-crm-accent rounded-lg flex items-center justify-center text-white font-bold">L</div>
          <div>
            <span class="text-base font-bold text-crm-text">Loope</span>
            <span class="text-xs font-semibold text-crm-muted ml-1 uppercase leading-none">CRM</span>
          </div>
        </div>
      </div>

      <!-- Navigation -->
      <nav class="flex-1 overflow-y-auto py-4 space-y-6 scrollbar-thin">
        <!-- Overview Group -->
        <div v-if="auth.canAccessMenu('dashboard')" class="space-y-1">
          <p class="px-6 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">Overview</p>
          <NuxtLink v-if="auth.canAccessMenu('dashboard')" to="/dashboard" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <LayoutDashboard class="w-4 h-4" />
            <span>Dashboard</span>
          </NuxtLink>
          <NuxtLink v-if="flags.available" to="/flags" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Flag class="w-4 h-4" />
            <span>Flag Center</span>
          </NuxtLink>
        </div>

        <!-- Sales Group -->
        <div v-if="auth.canAccessMenu('leads') || auth.canAccessMenu('customers') || auth.canAccessMenu('deals') || auth.canAccessMenu('quotes')" class="space-y-1">
          <p class="px-6 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">Sales</p>
          <NuxtLink v-if="auth.canAccessMenu('leads')" to="/leads" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Users class="w-4 h-4" />
            <span>Leads</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('customers')" to="/customers" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Users class="w-4 h-4" />
            <span>Customers</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('deals')" to="/deals" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <TrendingUp class="w-4 h-4" />
            <span>Deals</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('quotes')" to="/quotes" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <FileText class="w-4 h-4" />
            <span>Quotes</span>
          </NuxtLink>
        </div>

        <!-- Operations Group -->
        <div v-if="auth.canAccessMenu('orders') || auth.canAccessMenu('tasks') || auth.canAccessMenu('pocs') || auth.canAccessMenu('purchases') || auth.canAccessMenu('tickets') || auth.canAccessMenu('contracts')" class="space-y-1">
          <p class="px-6 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">Operations</p>
          <NuxtLink v-if="auth.canAccessMenu('orders')" to="/orders" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Package class="w-4 h-4" />
            <span>Orders</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('tasks')" to="/tasks" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <CheckSquare class="w-4 h-4" />
            <span>Tasks</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('purchases')" to="/purchases" class="nav-link" active-class="active" @click="closeSidebarOnMobile"><span class="w-5 text-center" aria-hidden="true">↙</span><span>Purchases</span></NuxtLink>
          <NuxtLink v-if="auth.hasPermission('tickets', 'edit')" to="/engineer" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <ClipboardCheck class="w-4 h-4" />
            <span>My Jobs</span>
          </NuxtLink>
          <NuxtLink v-if="auth.hasPermission('tickets', 'assign')" to="/dispatch" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <CalendarDays class="w-4 h-4" />
            <span>Dispatch</span>
          </NuxtLink>
          <NuxtLink v-if="auth.hasPermission('tickets', 'assign') || auth.hasPermission('reports', 'view')" to="/service-reports" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <BarChart3 class="w-4 h-4" />
            <span>Service Reports</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('tickets')" to="/tickets" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <LifeBuoy class="w-4 h-4" />
            <span>Tickets</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('contracts')" to="/contracts" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <FileSignature class="w-4 h-4" />
            <span>AMC Contracts</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('pocs')" to="/pocs" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <CheckSquare class="w-4 h-4" />
            <span>POC</span>
          </NuxtLink>
        </div>

        <!-- Communication Group -->
        <div v-if="auth.canAccessMenu('chat')" class="space-y-1">
          <p class="px-6 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">Communication</p>
          <NuxtLink v-if="auth.canAccessMenu('chat')" to="/chat" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <MessageCircle class="w-4 h-4" />
            <span>WhatsApp</span>
          </NuxtLink>
        </div>

        <!-- Super admin gets their own nav group -->
        <template v-if="auth.isSuperAdmin">
          <div class="nav-group-label">SUPER ADMIN</div>
          <NuxtLink v-if="auth.canAccessMenu('branches')" to="/super/branches" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Building class="w-4 h-4" />
            <span>Branches</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('users')" to="/super/users" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Users class="w-4 h-4" />
            <span>All Users</span>
          </NuxtLink>
        </template>

        <!-- System Group -->
        <div class="space-y-1">
          <p class="px-6 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">System</p>
          <NuxtLink to="/incentives" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Star class="w-4 h-4" />
            <span>Stars &amp; Incentives</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('reports')" to="/reports" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <BarChart3 class="w-4 h-4" />
            <span>Reports</span>
          </NuxtLink>
          <NuxtLink v-if="auth.canAccessMenu('users')" to="/people" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Users class="w-4 h-4" />
            <span>People</span>
          </NuxtLink>
          <NuxtLink to="/settings" class="nav-link" active-class="active" @click="closeSidebarOnMobile">
            <Settings class="w-4 h-4" />
            <span>Settings</span>
          </NuxtLink>
        </div>

      </nav>

      <!-- Sidebar Bottom -->
      <div class="p-4 border-t border-crm-border">
        <div class="flex items-center gap-3 px-2 py-2">
          <UiAvatar :name="auth.user?.name" size="sm" />
          <div class="flex-1 min-w-0">
            <p class="text-sm font-semibold text-crm-text truncate">{{ auth.user?.name }}</p>
            <p class="text-[10px] text-crm-muted font-bold uppercase tracking-wide">{{ auth.user?.role }}</p>
          </div>
          <button @click="handleLogout" class="text-crm-muted hover:text-crm-danger transition-colors">
            <LogOut class="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>

    <!-- Header & Main -->
    <div 
      class="flex-1 min-w-0 flex flex-col min-h-screen transition-all duration-300"
      :style="{ paddingLeft: (!isMobile && ui.sidebarOpen) ? '240px' : '0' }"
    >
      <!-- Topbar -->
      <header class="h-14 bg-white border-b border-crm-border flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 no-print">
        <div class="flex items-center gap-4">
          <button 
            @click="ui.sidebarOpen = !ui.sidebarOpen"
            class="p-1.5 rounded-lg hover:bg-crm-raised transition-colors text-crm-muted"
          >
            <Menu class="w-5 h-5" />
          </button>
          <h1 class="text-base font-semibold text-crm-text truncate max-w-[150px] sm:max-w-none">{{ currentPageTitle }}</h1>
        </div>

        <div class="flex items-center gap-2 sm:gap-3">
          <!-- Monthly Stars Pill -->
          <NuxtLink
            v-if="incentivesStore.mySummary"
            to="/incentives"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-bold text-amber-800 transition-colors"
            title="Monthly Stars vs Milestone Guide (Click for Quarter Incentive Tracker)"
            data-header-stars-pill
          >
            <Star class="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
            <span class="tabular-nums">{{ incentivesStore.mySummary.monthStars }}/{{ incentivesStore.mySummary.monthlyGate }}</span>
          </NuxtLink>

          <!-- Flags that need this person -->
          <NuxtLink v-if="flags.available" to="/flags" class="relative p-2 rounded-lg hover:bg-crm-raised transition-colors text-crm-muted" :aria-label="`Flag Center, ${flags.needsYou} need you`" title="Flag Center" data-header-flags>
            <Flag class="w-5 h-5" />
            <span v-if="flags.needsYou" class="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center text-[10px] text-white font-bold border-2 border-white rounded-full" :class="flags.data.counts.now ? 'bg-crm-danger' : 'bg-amber-600'">{{ flags.needsYou > 9 ? '9+' : flags.needsYou }}</span>
          </NuxtLink>

          <!-- Notification Bell -->
          <button 
            @click="ui.isNotificationsOpen = true"
            class="relative p-2 rounded-lg hover:bg-crm-raised transition-colors text-crm-muted"
          >
            <Bell class="w-5 h-5" />
            <span v-if="ui.unreadNotificationCount > 0" class="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center bg-crm-danger text-[10px] text-white font-bold border-2 border-white rounded-full">
              {{ ui.unreadNotificationCount > 9 ? '9+' : ui.unreadNotificationCount }}
            </span>
          </button>

          <!-- Active Branch Switcher -->
          <UiBranchSwitcher />


          <div class="w-px h-6 bg-crm-border mx-1"></div>

          <!-- User Profile -->
          <UiDropdown align="right">
            <template #trigger>
              <button class="flex items-center gap-2 hover:bg-crm-raised p-1 rounded-lg pr-2 transition-colors">
                <UiAvatar :name="auth.user?.name" size="sm" />
                <span class="text-sm font-medium text-crm-text hidden sm:inline">{{ auth.user?.name }}</span>
                <ChevronDown class="w-4 h-4 text-crm-muted" />
              </button>
            </template>
            <div class="w-48 p-1">
              <div class="px-3 py-2 border-b border-crm-border mb-1">
                <p class="text-xs font-bold text-crm-text truncate">{{ auth.user?.name }}</p>
                <p class="text-[10px] text-crm-muted truncate">{{ auth.user?.email }}</p>
              </div>
              <NuxtLink to="/settings/profile" class="flex items-center gap-2 px-3 py-1.5 text-xs text-crm-text hover:bg-crm-raised rounded-lg">
                <User class="w-3.5 h-3.5" />
                Profile Settings
              </NuxtLink>
              <button @click="handleLogout" class="flex items-center gap-2 px-3 py-1.5 text-xs text-crm-danger hover:bg-rose-50 rounded-lg w-full text-left">
                <LogOut class="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </UiDropdown>
        </div>
      </header>

      <!-- Content -->
      <main 
        :class="[
          'flex-1 overflow-x-hidden',
          route.path.startsWith('/chat') ? '' : 'px-4 sm:px-6 pb-10'
        ]"
      >
        <slot />
      </main>
    </div>

    <!-- Notification Drawer -->
    <Teleport to="body">
      <Transition name="fade">
        <div 
          v-if="ui.isNotificationsOpen" 
          class="fixed inset-0 bg-black/30 backdrop-blur-sm z-[70]"
          @click="ui.isNotificationsOpen = false"
        />
      </Transition>
      <Transition name="drawer">
        <div 
          v-if="ui.isNotificationsOpen"
          class="fixed inset-y-0 right-0 w-full max-w-[380px] bg-white shadow-2xl z-[80] flex flex-col"
        >
          <div class="p-6 border-b border-crm-border flex items-center justify-between bg-white">
            <div>
              <h2 class="text-lg font-bold text-crm-text">Notifications</h2>
              <p class="text-xs text-crm-muted mt-0.5">Stay updated with your latest sales activity</p>
            </div>
            <button 
              @click="ui.isNotificationsOpen = false"
              class="p-2 rounded-lg hover:bg-crm-raised text-crm-muted transition-colors"
            >
              <X class="w-5 h-5" />
            </button>
          </div>

          <div class="flex-1 overflow-y-auto bg-crm-bg/30">
            <div v-if="ui.notificationsLoading" class="p-8 space-y-4">
              <div v-for="i in 5" :key="i" class="animate-pulse flex gap-4">
                <div class="w-10 h-10 bg-crm-border rounded-lg"></div>
                <div class="flex-1 space-y-2">
                  <div class="h-3 bg-crm-border rounded w-1/3"></div>
                  <div class="h-2 bg-crm-border rounded w-full"></div>
                </div>
              </div>
            </div>

            <div v-else-if="ui.notifications.length === 0" class="flex flex-col items-center justify-center h-64 text-center p-6">
              <div class="w-16 h-16 bg-crm-raised rounded-2xl flex items-center justify-center text-crm-muted mb-4">
                <BellOff class="w-8 h-8" />
              </div>
              <h3 class="text-sm font-semibold text-crm-text">No notifications yet</h3>
              <p class="text-xs text-crm-muted mt-1">We'll alert you when something important happens.</p>
            </div>

            <div v-else class="divide-y divide-crm-border/50">
              <div 
                v-for="n in ui.notifications" 
                :key="n.id" 
                @click="handleNotificationClick(n)"
                :class="[
                  'p-6 cursor-pointer transition-all hover:bg-white relative group',
                  !n.isRead ? 'bg-indigo-50/30' : 'bg-transparent opacity-80'
                ]"
              >
                <div v-if="!n.isRead" class="absolute left-0 top-0 bottom-0 w-1 bg-crm-accent"></div>
                
                <div class="flex gap-4">
                  <div 
                    :class="[
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                      getNotificationColor(n.type)
                    ]"
                  >
                    <component :is="getNotificationIcon(n.type)" class="w-5 h-5" />
                  </div>
                  
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-2">
                      <p class="text-sm font-bold text-crm-text truncate">{{ n.title }}</p>
                      <span class="text-[10px] font-medium text-crm-muted shrink-0">{{ formatTimeAgo(n.createdAt) }}</span>
                    </div>
                    <p class="text-xs text-crm-text-secondary mt-1 line-clamp-2 leading-relaxed">{{ n.message }}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-if="ui.notifications.length > 0" class="p-4 bg-white border-t border-crm-border">
            <UiButton 
              variant="secondary" 
              class="w-full" 
              @click="ui.markAllRead"
              :disabled="ui.unreadNotificationCount === 0"
            >
              Mark all as read
            </UiButton>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Toast Container -->
    <div class="fixed bottom-6 right-6 z-[100] flex flex-col gap-3 max-w-sm w-full sm:w-auto">
      <TransitionGroup name="toast">
        <div
          v-for="toast in ui.toasts"
          :key="toast.id"
          :class="[
            'flex items-center gap-3 px-4 py-3 rounded-xl border bg-white shadow-dropdown min-w-[280px]',
            toast.type === 'success' ? 'border-l-4 border-l-crm-success' : '',
            toast.type === 'danger' ? 'border-l-4 border-l-crm-danger' : '',
            toast.type === 'warning' ? 'border-l-4 border-l-crm-warning' : '',
            toast.type === 'info' ? 'border-l-4 border-l-crm-info' : ''
          ]"
        >
          <component 
            :is="getToastIcon(toast.type)" 
            :class="[
              'w-5 h-5',
              toast.type === 'success' ? 'text-crm-success' : '',
              toast.type === 'danger' ? 'text-crm-danger' : '',
              toast.type === 'warning' ? 'text-crm-warning' : '',
              toast.type === 'info' ? 'text-crm-info' : ''
            ]"
          />
          <span class="text-sm font-medium text-crm-text">{{ toast.message }}</span>
          <button @click="ui.removeToast(toast.id)" class="ml-auto text-crm-muted hover:text-crm-text">
            <X class="w-4 h-4" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<script setup>
import { 
  LayoutDashboard, Users, TrendingUp, FileText, Package, 
  Flag, CheckSquare, MessageCircle, UserCog, GitBranch, LogOut, 
  Menu, Bell, ChevronDown, User, X, CheckCircle2, AlertCircle, 
  Info, AlertTriangle, BellOff, ArrowRight, DollarSign, Clock, MessageSquare,
  Building, Settings, BarChart3, LifeBuoy, FileSignature, ClipboardCheck, CalendarDays, Star
} from 'lucide-vue-next';
import { useWindowSize } from '@vueuse/core';

const auth = useAuthStore();
const ui = useUiStore();
const incentivesStore = useIncentivesStore();
const flags = useFlagsStore();
const route = useRoute();
const router = useRouter();

const { width } = useWindowSize();
const isMobile = computed(() => width.value < 1024);

// Initialize notification and star summary fetch
onMounted(() => {
  if (auth.isAuthenticated) {
    ui.fetchNotifications();
    incentivesStore.fetchMySummary();
    flags.load();
  }
});
// Days pass and colleagues act while a page stays open.
const flagTimer = import.meta.client ? setInterval(() => { if (auth.isAuthenticated && !document.hidden) flags.load(); }, 300000) : null;
onBeforeUnmount(() => clearInterval(flagTimer));
watch(() => ui.notifications[0]?.id, (id, old) => { if (id && old) flags.load(); });

watch(() => auth.user?.id, (uid) => {
  flags.reset();
  if (uid) { incentivesStore.fetchMySummary(); flags.load(); }
});

// Close sidebar by default on mobile
watch(isMobile, (mobile) => {
  if (mobile) ui.sidebarOpen = false;
  else ui.sidebarOpen = true;
}, { immediate: true });

const closeSidebarOnMobile = () => {
  if (isMobile.value) ui.sidebarOpen = false;
};

const handleLogout = () => {
  auth.logout();
  router.push('/auth/login');
};

const currentPageTitle = computed(() => {
  const path = route.path;
  if (path.startsWith('/dashboard')) return 'Dashboard Analytics';
  if (path.startsWith('/flags')) return 'Flag Center';
  if (path.startsWith('/leads')) return 'Leads & Prospects';
  if (path.startsWith('/customers')) return 'Customers & Accounts';
  if (path.startsWith('/deals')) return 'Sales Pipeline';
  if (path.startsWith('/quotes')) return 'Quotes & Proposals';
  if (path.startsWith('/orders')) return 'Order Execution';
  if (path.startsWith('/tasks')) return 'Task Management';
  if (path.startsWith('/purchases')) return 'Purchase Management';
  if (path.startsWith('/pocs')) return 'POC · Proof of Concept';
  if (path.startsWith('/tickets')) return 'Service Tickets';
  if (path.startsWith('/contracts')) return 'AMC Contracts';
  if (path.startsWith('/engineer')) return 'My Jobs';
  if (path.startsWith('/dispatch')) return 'Dispatch';
  if (path.startsWith('/service-reports')) return 'Service Reports';
  if (path.startsWith('/chat')) return 'WhatsApp Communication';
  if (path.startsWith('/incentives')) return 'Stars & Incentives';
  if (path.startsWith('/reports')) return 'Reports & Analytics';
  if (path.startsWith('/settings')) return 'System Settings';
  return 'Loope CRM';
});

const getToastIcon = (type) => {
  switch (type) {
    case 'success': return CheckCircle2;
    case 'danger': return AlertCircle;
    case 'warning': return AlertTriangle;
    default: return Info;
  }
};

const getNotificationIcon = (type) => {
  switch (type?.toUpperCase()) {
    case 'DEAL': return TrendingUp;
    case 'LEAD': return Users;
    case 'ORDER': return Package;
    case 'QUOTE': return FileText;
    case 'TASK': return CheckSquare;
    case 'CHAT': return MessageSquare;
    case 'REVENU': return DollarSign;
    default: return Bell;
  }
};

const getNotificationColor = (type) => {
  switch (type?.toUpperCase()) {
    case 'DEAL': return 'bg-indigo-50 text-indigo-600';
    case 'LEAD': return 'bg-blue-50 text-blue-600';
    case 'ORDER': return 'bg-emerald-50 text-emerald-600';
    case 'QUOTE': return 'bg-violet-50 text-violet-600';
    case 'TASK': return 'bg-amber-50 text-amber-600';
    case 'CHAT': return 'bg-sky-50 text-sky-600';
    default: return 'bg-slate-50 text-slate-600';
  }
};

const formatTimeAgo = (date) => {
  const now = new Date();
  const diff = now - new Date(date);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(date));
};

const handleNotificationClick = async (n) => {
  if (!n.isRead) {
    await ui.markAsRead(n.id);
  }
  
  if (n.referenceType && n.referenceId) {
    ui.isNotificationsOpen = false;
    const type = n.referenceType.toLowerCase();
    // Flags and transfer requests are answered in the Flag Center.
    router.push(['flag', 'transfer'].includes(type) ? '/flags' : `/${type}s/${n.referenceId}`);
  }
};
</script>

<style lang="postcss" scoped>
.nav-link {
  @apply flex items-center gap-3 px-4 py-2.5 rounded-lg mx-3 text-sm text-crm-text-secondary hover:bg-crm-raised cursor-pointer transition-all border-l-[3px] border-transparent;
}
.nav-link.active {
  @apply bg-indigo-50 text-crm-accent font-semibold border-l-crm-accent rounded-l-none;
}

.toast-enter-active, .toast-leave-active { transition: all 0.3s ease; }
.toast-enter-from { transform: translateX(30px); opacity: 0; }
.toast-leave-to { transform: translateX(30px); opacity: 0; }

.drawer-enter-active, .drawer-leave-active { transition: transform 0.3s ease; }
.drawer-enter-from { transform: translateX(100%); }
.drawer-leave-to { transform: translateX(100%); }

.fade-enter-active, .fade-leave-active { transition: opacity 0.3s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.super-badge {
  background: linear-gradient(135deg, #6366F1, #8B5CF6);
  color: white;
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 5px;
  letter-spacing: 0.05em;
}

.nav-group-label {
  @apply px-6 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2 mt-6 first:mt-0;
}

.scrollbar-thin::-webkit-scrollbar { width: 4px; }
.scrollbar-thin::-webkit-scrollbar-thumb { background: #CBD5E1; border-radius: 10px; }
</style>

<style>
@media print {
  .no-print { display: none !important; }
  body { background: white !important; }
  .flex-1 { padding-left: 0 !important; margin-left: 0 !important; }
  main { padding: 0 !important; margin: 0 !important; width: 100% !important; max-width: none !important; }
  .max-w-7xl { max-width: none !important; }
  .px-6, .px-10, .lg:px-16 { padding-left: 0 !important; padding-right: 0 !important; }
}
</style>
