<template>
  <div class="flex flex-col lg:flex-row min-h-[calc(100vh-120px)] gap-6 py-6">
    <!-- Settings Sidebar -->
    <aside class="w-full lg:w-64 shrink-0">
      <div class="bg-white border border-crm-border rounded-2xl p-2 sticky top-20 shadow-sm">
        <p class="px-4 py-2 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">Account Settings</p>
        <button 
          v-for="tab in accountTabs" 
          :key="tab.id"
          @click="activeTab = tab.id"
          :class="[
            'w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all mb-1',
            activeTab === tab.id 
              ? 'bg-indigo-50 text-crm-accent font-semibold shadow-sm shadow-indigo-100' 
              : 'text-crm-text-secondary hover:bg-crm-raised'
          ]"
        >
          <component :is="tab.icon" class="w-4 h-4" />
          {{ tab.label }}
        </button>

        <div class="my-4 border-t border-crm-border/50 mx-2"></div>

        <p class="px-4 py-2 text-[10px] font-bold text-crm-muted uppercase tracking-widest mb-2">System Config</p>
        <button 
          v-for="tab in systemTabs" 
          :key="tab.id"
          @click="activeTab = tab.id"
          :class="[
            'w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all mb-1',
            activeTab === tab.id 
              ? 'bg-indigo-50 text-crm-accent font-semibold shadow-sm shadow-indigo-100' 
              : 'text-crm-text-secondary hover:bg-crm-raised'
          ]"
        >
          <component :is="tab.icon" class="w-4 h-4" />
          {{ tab.label }}
        </button>
      </div>
    </aside>

    <!-- Settings Content -->
    <main class="flex-1 min-w-0">
      <Transition name="fade-slide" mode="out-in">
        <div :key="activeTab" class="bg-white border border-crm-border rounded-2xl p-6 lg:p-8 shadow-sm min-h-full">
          
          <!-- 1. Profile Tab -->
          <div v-if="activeTab === 'profile'" class="max-w-2xl space-y-10">
            <div>
              <h2 class="text-2xl font-bold text-crm-text">Profile Settings</h2>
              <p class="text-sm text-crm-muted mt-1">Manage your identity and security preferences</p>
            </div>

            <!-- Personal Info -->
            <div class="space-y-6">
              <div class="flex items-center gap-2 pb-2 border-b border-crm-border">
                <User class="w-4 h-4 text-crm-accent" />
                <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider">Personal Information</h3>
              </div>
              <form @submit.prevent="handleUpdateProfile" class="space-y-5">
                <UiInput label="Full Name" v-model="profileForm.name" placeholder="Your name" required />
                <UiInput label="Email Address" v-model="profileForm.email" disabled help-text="Email cannot be changed" />
                <div class="flex justify-end">
                  <UiButton type="submit" :loading="updatingProfile">Save Changes</UiButton>
                </div>
              </form>
            </div>

            <!-- Security -->
            <div class="space-y-6 pt-6">
              <div class="flex items-center gap-2 pb-2 border-b border-crm-border">
                <Lock class="w-4 h-4 text-crm-accent" />
                <h3 class="text-sm font-bold text-crm-text uppercase tracking-wider">Security & Password</h3>
              </div>
              <form @submit.prevent="handleChangePassword" class="space-y-5">
                <UiInput label="Current Password" v-model="passwordForm.currentPassword" type="password" required />
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <UiInput label="New Password" v-model="passwordForm.newPassword" type="password" required />
                  <UiInput label="Confirm Password" v-model="passwordForm.confirmPassword" type="password" required />
                </div>
                <div class="flex justify-end">
                  <UiButton type="submit" variant="secondary" :loading="changingPassword">Update Password</UiButton>
                </div>
              </form>
            </div>

            <!-- Claude (read-only connector) -->
            <SettingsClaudeAccess />
          </div>

          <!-- 3. Pipeline Tab -->
          <div v-else-if="activeTab === 'pipeline'" class="space-y-8">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold text-crm-text">Sales Pipeline Config</h2>
                <p class="text-sm text-crm-muted mt-1">Define stages for your sales cycle</p>
              </div>
              <UiButton @click="openPipelineForm(null)">
                <template #leading><Plus class="w-4 h-4" /></template>
                Add Stage
              </UiButton>
            </div>

            <div class="bg-crm-raised/30 border border-crm-border rounded-xl p-4 space-y-3" @dragover.prevent @drop.prevent="onPipelineDrop">
              <SettingsPipelineStageRow 
                v-for="stage in pipelineStore.stages" 
                :key="stage.id"
                :stage="stage"
                @edit="openPipelineForm(stage)"
                @delete="handleDeletePipelineStage(stage)"
              />
            </div>

            <SettingsStageFormModal v-model="pipelineFormOpen" :stage="selectedPipelineStage" @saved="pipelineStore.fetchStages()" />
          </div>

          <!-- 4. Execution Tab -->
          <div v-else-if="activeTab === 'execution'" class="space-y-8">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold text-crm-text">Execution Board Config</h2>
                <p class="text-sm text-crm-muted mt-1">Configure stages for order fulfillment</p>
              </div>
              <UiButton @click="openExecutionForm(null)">
                <template #leading><Plus class="w-4 h-4" /></template>
                Add Stage
              </UiButton>
            </div>

            <!-- Auto Execution Sequence Toggle -->
            <div class="bg-crm-raised/30 border border-crm-border rounded-xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 class="text-lg font-bold text-crm-text">Auto Execution Sequence</h3>
                <p class="text-sm text-crm-muted mt-1">
                  If ON, stages must be completed 1 by 1 and completing a stage automatically starts the next one.<br>
                  If OFF, any stage can be started or completed at any time.
                </p>
              </div>
              <div class="flex items-center">
                <UiToggle 
                  v-model="executionStore.autoExecutionSequence" 
                  @change="handleExecutionSequenceToggle" 
                />
              </div>
            </div>

            <div class="bg-crm-raised/30 border border-crm-border rounded-xl p-4 space-y-3" @dragover.prevent @drop.prevent="onExecutionDrop">
              <SettingsExecutionStageRow 
                v-for="stage in executionStore.sortedTemplates" 
                :key="stage.id"
                :stage="stage"
                @edit="openExecutionForm(stage)"
                @delete="handleDeleteExecutionStage(stage)"
              />
            </div>

            <SettingsExecutionStageFormModal v-model="executionFormOpen" :stage="selectedExecutionStage" @saved="executionStore.fetchTemplates()" />
          </div>

          <!-- 5. WhatsApp Tab -->
          <div v-else-if="activeTab === 'whatsapp'" class="space-y-8">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold text-crm-text font-display">WhatsApp Config</h2>
                <p class="text-sm text-crm-muted mt-1">Connect your Meta WhatsApp account</p>
              </div>
              <div :class="['px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shadow-sm transition-all', whatsappStore.connectionStatus.connected ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-rose-50 border-rose-100 text-rose-700']">
                {{ whatsappStore.connectionStatus.connected ? 'Connected' : 'Disconnected' }}
              </div>
            </div>

            <!-- WhatsApp Credentials Form -->
            <SettingsWhatsappWhatsAppCredentialsForm />
            
            <!-- Other WhatsApp sections could go here or as sub-tabs -->
            <div class="pt-6 border-t border-crm-border">
              <h3 class="text-sm font-bold text-crm-text uppercase tracking-widest mb-4">API Webhook Reference</h3>
              <div class="bg-crm-raised rounded-xl p-4 font-mono text-xs text-crm-text select-all">
                {{ webhookUrl }}
              </div>
            </div>
          </div>

          <!-- 6. Products Tab -->
          <div v-else-if="activeTab === 'products'" class="space-y-8">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold text-crm-text">Products & Services</h2>
                <p class="text-sm text-crm-muted mt-1">Manage items available for quotes and orders</p>
              </div>
              <UiButton @click="openProductForm(null)">
                <template #leading><Plus class="w-4 h-4" /></template>
                Add Product
              </UiButton>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <UiStatCard label="Total Items" :value="productsStore.total" :icon="Box" color="indigo" />
              <UiStatCard label="Categories" :value="categoryStore.categories.length" :icon="Tag" color="blue" />
              <UiStatCard label="Active Items" :value="activeProductCount" :icon="CheckCircle" color="green" />
            </div>

            <div class="flex flex-col md:flex-row gap-4 items-center">
              <UiInput v-model="productSearch" placeholder="Search by name, SKU..." no-margin class="w-full md:w-80">
                <template #leading><Search class="w-4 h-4" /></template>
              </UiInput>
              <UiSelect 
                v-model="productCategoryFilter" 
                :options="[{ label: 'All Categories', value: '' }, ...categoryOptions]" 
                class="w-full md:w-48"
                no-margin
              />
            </div>

            <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm">
              <table class="w-full text-left">
                <thead class="bg-crm-raised/50 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
                  <tr>
                    <th class="px-4 py-3">Product / Service</th>
                    <th class="px-4 py-3">SKU</th>
                    <th class="px-4 py-3">Category</th>
                    <th class="px-4 py-3">Brand</th>
                    <th class="px-4 py-3">Price</th>
                    <th class="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-crm-border/50">
                  <tr v-for="product in productsStore.products" :key="product.id" class="hover:bg-crm-raised/30">
                    <td class="px-4 py-3">
                      <div>
                        <p class="text-sm font-semibold text-crm-text">{{ product.name }}</p>
                        <p class="text-[11px] text-crm-muted mt-0.5 line-clamp-1">{{ product.description }}</p>
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-xs font-mono text-crm-muted">{{ product.sku || '-' }}</span>
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-xs px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{{ product.category?.name || 'General' }}</span>
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-xs px-2 py-0.5 bg-indigo-50 rounded-md text-indigo-600">{{ product.brand?.name || '-' }}</span>
                    </td>
                    <td class="px-4 py-3">
                      <span class="text-sm font-bold text-crm-text">{{ formatCurrency(product.unitPrice, currencyStore.codeFor(product.branchId)) }}</span>
                    </td>
                    <td class="px-4 py-3 text-right">
                      <div class="flex items-center justify-end gap-2">
                        <UiButton variant="ghost" size="xs" @click="openProductForm(product)">Edit</UiButton>
                        <UiButton variant="ghost" size="xs" class="text-rose-500 hover:text-rose-600" @click="handleDeleteProduct(product)">
                           <Trash2 class="w-3.5 h-3.5" />
                        </UiButton>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
              <div v-if="!productsStore.products.length" class="py-20 text-center text-crm-muted text-sm italic">
                No products found. Start by adding one.
              </div>
            </div>

            <SettingsProductFormModal v-model="productFormOpen" :product="selectedProduct" @saved="productsStore.fetchProducts()" />
          </div>
          
          <!-- 7. Unified Masters Settings Tab -->
          <div v-else-if="activeTab === 'masters'">
            <SettingsMastersSettings v-model="activeMasterTab" :can-configure-admin="canConfigureAdmin" />
          </div>

          <div v-else-if="activeTab === 'company' && canConfigureAdmin">
            <SettingsCompanyProfile />
          </div>

          <div v-else-if="activeTab === 'documentTemplates' && canConfigureAdmin">
            <SettingsDocumentTemplates />
          </div>

          <div v-else-if="activeTab === 'service' && canConfigureService">
            <SettingsServiceSettings />
          </div>

          <div v-else-if="activeTab === 'incentives' && canConfigureIncentives">
            <SettingsIncentiveSettings />
          </div>

          <!-- 9. Lead Configuration Settings Tab -->
          <div v-else-if="activeTab === 'leadConfig'" class="space-y-8 max-w-4xl">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold text-crm-text">Lead Scoring & Rules</h2>
                <p class="text-sm text-crm-muted mt-1">Configure point weights for lifecycle status and data completeness. Scores for all leads automatically update upon saving.</p>
              </div>
              <div class="flex items-center gap-3">
                <UiButton variant="ghost" size="sm" @click="resetLeadConfigToDefault">
                  Reset Defaults
                </UiButton>
                <UiButton size="sm" :loading="savingLeadConfig" @click="handleSaveLeadConfig">
                  Save & Recalculate
                </UiButton>
              </div>
            </div>

            <!-- Total Score Summary Cards -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <UiStatCard label="Status Points Max" :value="`${(Number(leadConfigForm.statusQualified) || 0)}%`" :icon="UserCheck" color="indigo" />
              <UiStatCard label="Completeness Points Max" :value="`${(Number(leadConfigForm.company) || 0) + (Number(leadConfigForm.phone) || 0) + (Number(leadConfigForm.email) || 0) + (Number(leadConfigForm.industry) || 0) + (Number(leadConfigForm.notes) || 0) + (Number(leadConfigForm.country) || 0)}%`" :icon="List" color="blue" />
              <UiStatCard label="Formula Cap" value="100%" :icon="CheckCircle" color="green" />
            </div>

            <!-- 1. Lifecycle Status Qualification Section -->
            <div class="bg-white border border-crm-border rounded-xl p-6 shadow-sm space-y-6">
              <div class="flex items-center gap-3 pb-3 border-b border-crm-border">
                <div class="p-2 bg-indigo-50 text-crm-accent rounded-lg">
                  <UserCheck class="w-5 h-5" />
                </div>
                <div>
                  <h3 class="text-base font-bold text-crm-text">Lifecycle Status Qualification Points</h3>
                  <p class="text-xs text-crm-muted">Points awarded automatically when a lead advances through qualification stages</p>
                </div>
              </div>

              <div class="space-y-6">
                <!-- QUALIFIED -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50">
                  <div class="flex items-center gap-3 min-w-[200px]">
                    <span class="px-2.5 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg">QUALIFIED</span>
                    <span class="text-xs font-medium text-crm-text">Qualified Lead</span>
                  </div>
                  <div class="flex items-center gap-4 flex-1 max-w-xs">
                    <input type="range" v-model.number="leadConfigForm.statusQualified" min="0" max="50" step="5" class="w-full accent-crm-accent" />
                    <span class="text-sm font-bold text-crm-text min-w-[45px] text-right">{{ leadConfigForm.statusQualified }}%</span>
                  </div>
                </div>

                <!-- CONTACTED -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50">
                  <div class="flex items-center gap-3 min-w-[200px]">
                    <span class="px-2.5 py-1 bg-blue-100 text-blue-800 text-xs font-bold rounded-lg">CONTACTED</span>
                    <span class="text-xs font-medium text-crm-text">Contacted Lead</span>
                  </div>
                  <div class="flex items-center gap-4 flex-1 max-w-xs">
                    <input type="range" v-model.number="leadConfigForm.statusContacted" min="0" max="40" step="5" class="w-full accent-crm-accent" />
                    <span class="text-sm font-bold text-crm-text min-w-[45px] text-right">{{ leadConfigForm.statusContacted }}%</span>
                  </div>
                </div>

                <!-- NEW -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50">
                  <div class="flex items-center gap-3 min-w-[200px]">
                    <span class="px-2.5 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg">NEW</span>
                    <span class="text-xs font-medium text-crm-text">New Unqualified Lead</span>
                  </div>
                  <div class="flex items-center gap-4 flex-1 max-w-xs">
                    <input type="range" v-model.number="leadConfigForm.statusNew" min="0" max="20" step="5" class="w-full accent-crm-accent" />
                    <span class="text-sm font-bold text-crm-text min-w-[45px] text-right">{{ leadConfigForm.statusNew }}%</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- 2. Data Completeness Points Section -->
            <div class="bg-white border border-crm-border rounded-xl p-6 shadow-sm space-y-6">
              <div class="flex items-center gap-3 pb-3 border-b border-crm-border">
                <div class="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                  <List class="w-5 h-5" />
                </div>
                <div>
                  <h3 class="text-base font-bold text-crm-text">Data Completeness Points</h3>
                  <p class="text-xs text-crm-muted">Points awarded when specific information fields are populated</p>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <!-- Company Name -->
                <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-crm-text">Company Name</span>
                    <span class="text-xs font-bold text-crm-accent">{{ leadConfigForm.company }}%</span>
                  </div>
                  <input type="range" v-model.number="leadConfigForm.company" min="0" max="40" step="5" class="w-full accent-crm-accent" />
                </div>

                <!-- Phone Number -->
                <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-crm-text">Phone Number</span>
                    <span class="text-xs font-bold text-crm-accent">{{ leadConfigForm.phone }}%</span>
                  </div>
                  <input type="range" v-model.number="leadConfigForm.phone" min="0" max="30" step="5" class="w-full accent-crm-accent" />
                </div>

                <!-- Email Address -->
                <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-crm-text">Email Address</span>
                    <span class="text-xs font-bold text-crm-accent">{{ leadConfigForm.email }}%</span>
                  </div>
                  <input type="range" v-model.number="leadConfigForm.email" min="0" max="30" step="5" class="w-full accent-crm-accent" />
                </div>

                <!-- Industry -->
                <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-crm-text">Industry Segment</span>
                    <span class="text-xs font-bold text-crm-accent">{{ leadConfigForm.industry }}%</span>
                  </div>
                  <input type="range" v-model.number="leadConfigForm.industry" min="0" max="25" step="5" class="w-full accent-crm-accent" />
                </div>

                <!-- Notes & History -->
                <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-crm-text">Notes & Description</span>
                    <span class="text-xs font-bold text-crm-accent">{{ leadConfigForm.notes }}%</span>
                  </div>
                  <input type="range" v-model.number="leadConfigForm.notes" min="0" max="25" step="5" class="w-full accent-crm-accent" />
                </div>

                <div class="p-4 bg-crm-raised/30 rounded-xl border border-crm-border/50 space-y-3">
                  <div class="flex items-center justify-between">
                    <span class="text-xs font-bold text-crm-text">Country / Location</span>
                    <span class="text-xs font-bold text-crm-accent">{{ leadConfigForm.country }}%</span>
                  </div>
                  <input type="range" v-model.number="leadConfigForm.country" min="0" max="25" step="5" class="w-full accent-crm-accent" />
                </div>
              </div>
            </div>
          </div>

          <!-- 10. Role Privileges Tab -->
          <div v-else-if="activeTab === 'privileges'" class="space-y-8">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-2xl font-bold text-crm-text">Role Privileges & Access Rules</h2>
                <p class="text-sm text-crm-muted mt-1">Configure default menu-wise access and action privileges for each user role</p>
              </div>
              <UiButton :loading="privilegesStore.loading" @click="handleSaveRolePrivileges">
                <template #leading><Shield class="w-4 h-4" /></template>
                Save {{ selectedPrivilegeRole }} Privileges
              </UiButton>
            </div>

            <!-- Role Tabs (ADMIN, MANAGER, ENGINEER, AGENT) -->
            <div class="flex items-center gap-2 p-1 bg-crm-raised inline-flex rounded-xl border border-crm-border">
              <button
                v-for="r in ['ADMIN', 'MANAGER', 'ENGINEER', 'AGENT']"
                :key="r"
                type="button"
                @click="selectedPrivilegeRole = r"
                class="px-4 py-2 text-xs font-bold rounded-lg transition-all"
                :class="selectedPrivilegeRole === r ? 'bg-white text-crm-accent shadow-sm border border-crm-border' : 'text-crm-muted hover:text-crm-text'"
              >
                {{ r }} Role Defaults
              </button>
            </div>

            <!-- Privilege Matrix Component -->
            <SettingsPrivilegeMatrixEditor
              v-model="privilegesStore.rolePermissions[selectedPrivilegeRole]"
              :role-name="selectedPrivilegeRole"
            />
          </div>

        </div>
      </Transition>
    </main>
  </div>
</template>

<script setup>
import { 
  GitBranch, Package, MessageCircle, Plus, Settings, Target,
  Activity, Zap, Info, MoreVertical, Box, Tag, CheckCircle, Trash2, BoxIcon,
  User, Users, UserPlus, UserCheck, Lock, Search, List, Shield, Building2, FileText, Layers, Wrench, Star
} from 'lucide-vue-next';

definePageMeta({ middleware: ['auth'] });

const authStore = useAuthStore();
const ui = useUiStore();
const api = useApi();
const config = useRuntimeConfig();

// Stores
const usersStore = useUsersStore();
const pipelineStore = usePipelineStore();
const executionStore = useExecutionTemplateStore();
const whatsappStore = useWhatsAppConfigStore();
const productsStore = useProductsStore();
const categoryStore = useProductCategoriesStore();
const brandStore = useProductBrandsStore();
const currencyStore = useCurrencyStore();
const leadsStore = useLeadsStore();
const privilegesStore = usePrivilegesStore();

const route = useRoute();
const activeTab = ref('profile');
const activeMasterTab = ref('paymentTerms');
const selectedPrivilegeRole = ref('ADMIN');

const canManageSystem = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role));
const canConfigureAdmin = computed(() => ['SUPER', 'ADMIN'].includes(authStore.user?.role));
const canConfigureService = computed(() => authStore.hasPermission('tickets', 'configure'));
const canConfigureIncentives = computed(() => canConfigureAdmin.value || authStore.hasPermission('settings', 'edit_general'));

// ── 1. Profile Logic ──────────────────────────────────────────────────
const updatingProfile = ref(false);
const changingPassword = ref(false);
const profileForm = ref({ name: authStore.user?.name || '', email: authStore.user?.email || '' });
const passwordForm = ref({ currentPassword: '', newPassword: '', confirmPassword: '' });

// Profile form reactive sync
watch(() => authStore.user, (u) => {
  if (u) {
    profileForm.value.name = u.name || '';
    profileForm.value.email = u.email || '';
  }
}, { immediate: true });

const accountTabs = [
  { id: 'profile', label: 'My Profile', icon: User },
];

const systemTabs = computed(() => {
  const tabs = [];
  if (canManageSystem.value) {
    tabs.push({ id: 'leadConfig', label: 'Lead Settings', icon: Target });
    tabs.push({ id: 'pipeline', label: 'Pipeline Config', icon: GitBranch });
    tabs.push({ id: 'execution', label: 'Execution Config', icon: Package });
    tabs.push({ id: 'products', label: 'Products & Services', icon: Box });
    tabs.push({ id: 'masters', label: 'Masters Settings', icon: Layers });
  }
  if (canConfigureAdmin.value) {
    tabs.push({ id: 'company', label: 'Company Settings', icon: Building2 });
    tabs.push({ id: 'documentTemplates', label: 'Document Templates', icon: FileText });
  }
  if (canConfigureService.value) tabs.push({ id: 'service', label: 'Service', icon: Wrench });
  if (canConfigureIncentives.value) tabs.push({ id: 'incentives', label: 'Stars & Incentives', icon: Star });
  if (canConfigureAdmin.value) {
    tabs.push({ id: 'privileges', label: 'Role Privileges', icon: Shield });
    tabs.push({ id: 'whatsapp', label: 'WhatsApp Settings', icon: MessageCircle });
  }
  return tabs;
});

const handleSaveRolePrivileges = async () => {
  try {
    await privilegesStore.updateRolePermissions(
      selectedPrivilegeRole.value, 
      privilegesStore.rolePermissions[selectedPrivilegeRole.value]
    );
  } catch (e) {}
};





const handleUpdateProfile = async () => {
  updatingProfile.value = true;
  try {
    const updated = await api.put(`/users/${authStore.user.id}`, { name: profileForm.value.name });
    authStore.user = { ...authStore.user, ...updated.data };
    ui.addToast({ type: 'success', message: 'Profile updated' });
  } catch (err) {
    ui.addToast({ type: 'danger', message: err.message || 'Failed' });
  } finally { updatingProfile.value = false; }
};

const handleChangePassword = async () => {
  if (passwordForm.value.newPassword !== passwordForm.value.confirmPassword) {
    return ui.addToast({ type: 'danger', message: 'Passwords mismatch' });
  }
  changingPassword.value = true;
  try {
    await api.post('/auth/change-password', passwordForm.value);
    ui.addToast({ type: 'success', message: 'Password updated' });
    passwordForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' };
  } catch (err) {
    ui.addToast({ type: 'danger', message: err.message || 'Failed' });
  } finally { changingPassword.value = false; }
};

// ── 3. Pipeline Logic ─────────────────────────────────────────────────
const pipelineFormOpen = ref(false);
const selectedPipelineStage = ref(null);

const openPipelineForm = (stage) => {
  selectedPipelineStage.value = stage;
  pipelineFormOpen.value = true;
};

const handleDeletePipelineStage = async (stage) => {
  if (confirm(`Delete "${stage.name}"?`)) {
    try {
      await pipelineStore.deleteStage(stage.id);
      ui.addToast({ type: 'success', message: 'Stage removed' });
    } catch (e) { ui.addToast({ type: 'danger', message: 'Failed' }); }
  }
};

// ── 4. Execution Logic ────────────────────────────────────────────────
const executionFormOpen = ref(false);
const selectedExecutionStage = ref(null);

const openExecutionForm = (stage) => {
  selectedExecutionStage.value = stage;
  executionFormOpen.value = true;
};

const handleDeleteExecutionStage = async (stage) => {
  if (confirm(`Delete "${stage.name}"?`)) {
    try {
      await executionStore.deleteTemplate(stage.id);
      ui.addToast({ type: 'success', message: 'Stage removed' });
    } catch (e) { ui.addToast({ type: 'danger', message: 'Failed' }); }
  }
};

// ── 5. WhatsApp Logic ─────────────────────────────────────────────────
const webhookUrl = computed(() => `${config.public.apiBase}/webhooks/whatsapp`);

// ── 6. Products Logic ─────────────────────────────────────────────────
const productSearch = ref('');
const productCategoryIdFilter = ref(''); // Renamed from productCategoryFilter
const productFormOpen = ref(false);
const selectedProduct = ref(null);

const activeProductCount = computed(() => productsStore.products.filter(p => p.isActive).length);

// We'll use categories from the store instead of deriving them
const categoryOptions = computed(() => [
  { label: 'All Categories', value: '' },
  ...categoryStore.categories.map(c => ({ label: c.name, value: c.id }))
]);

const openProductForm = (product) => {
  selectedProduct.value = product;
  productFormOpen.value = true;
};

const handleDeleteProduct = async (product) => {
  if (confirm(`Delete "${product.name}"?`)) {
    try {
      await productsStore.deleteProduct(product.id);
      ui.addToast({ type: 'success', message: 'Product deleted' });
      productsStore.fetchProducts();
    } catch (e) { ui.addToast({ type: 'danger', message: 'Failed' }); }
  }
};

const formatCurrency = (value, code) => {
  return currencyStore.formatCurrency(value, code);
};

// ── Lead Settings Logic ────────────────────────────────────────────────
const leadConfigForm = ref({
  statusQualified: 30,
  statusContacted: 15,
  statusNew: 0,
  company: 20,
  phone: 15,
  email: 15,
  industry: 10,
  notes: 10,
  country: 10
});
const loadingLeadConfig = ref(false);
const savingLeadConfig = ref(false);

const fetchLeadConfig = async () => {
  loadingLeadConfig.value = true;
  try {
    const response = await api.get('/settings/lead-config');
    if (response) {
      leadConfigForm.value = { ...leadConfigForm.value, ...response };
    }
  } catch (err) {
    console.error('Failed to fetch lead config:', err);
  } finally {
    loadingLeadConfig.value = false;
  }
};

const handleSaveLeadConfig = async () => {
  savingLeadConfig.value = true;
  try {
    await api.post('/settings/lead-config', leadConfigForm.value);
    ui.addToast({ type: 'success', message: 'Lead scoring rules saved and lead scores updated successfully' });
    leadsStore.fetchLeads();
  } catch (err) {
    ui.addToast({ type: 'danger', message: err.message || 'Failed to save lead settings' });
  } finally {
    savingLeadConfig.value = false;
  }
};

const resetLeadConfigToDefault = () => {
  leadConfigForm.value = {
    statusQualified: 30,
    statusContacted: 15,
    statusNew: 0,
    company: 20,
    phone: 15,
    email: 15,
    industry: 10,
    notes: 10,
    country: 10
  };
};

watch([productSearch, productCategoryIdFilter], () => {
  productsStore.fetchProducts({ 
    search: productSearch.value,
    category: productCategoryIdFilter.value
  });
});

// ── Lifecycle & Watchers ─────────────────────────────────────────────
const MASTER_TABS = new Set(['paymentTerms', 'brands', 'categories', 'currency', 'industries', 'leadSources']);
watch(() => [route.query.tab, route.query.master], ([newTab, newMaster]) => {
  if (newTab && MASTER_TABS.has(String(newTab))) {
    activeTab.value = 'masters';
    activeMasterTab.value = String(newTab);
  } else if (newTab) {
    activeTab.value = String(newTab);
  }
  if (newMaster && MASTER_TABS.has(String(newMaster))) {
    activeMasterTab.value = String(newMaster);
  }
}, { immediate: true });

watch(activeTab, (tab) => {
  if (tab === 'users' && canManageSystem.value) usersStore.fetchUsers().catch(() => {});
  if (tab === 'pipeline' && canManageSystem.value) pipelineStore.fetchStages().catch(() => {});
  if (tab === 'execution' && canManageSystem.value) executionStore.fetchTemplates().catch(() => {});
  if (tab === 'products' && canManageSystem.value) productsStore.fetchProducts().catch(() => {});
  if (tab === 'masters' && canManageSystem.value) {
    categoryStore.fetchCategories().catch(() => {});
    brandStore.fetchBrands().catch(() => {});
    currencyStore.fetchCurrencies().catch(() => {});
  }
  if (tab === 'leadConfig' && canManageSystem.value) fetchLeadConfig().catch(() => {});
  if (tab === 'privileges' && canConfigureAdmin.value) privilegesStore.fetchRolePermissions().catch(() => {});
  if (tab === 'whatsapp' && canConfigureAdmin.value) whatsappStore.fetchStatus().catch(() => {});
}, { immediate: true });

onMounted(async () => {
  if (canManageSystem.value) {
    Promise.allSettled([
      fetchLeadConfig(),
      usersStore.fetchUsers(),
      pipelineStore.fetchStages(),
      executionStore.fetchTemplates(),
      executionStore.fetchConfig(),
      productsStore.fetchProducts(),
      categoryStore.fetchCategories(),
      brandStore.fetchBrands(),
      currencyStore.fetchCurrencies()
    ]).catch(() => {});
  }
  if (canConfigureAdmin.value) {
    whatsappStore.fetchStatus().catch(() => {});
  }
});

const handleExecutionSequenceToggle = async (val) => {
  try {
    await executionStore.saveConfig(val);
    ui.addToast({ title: 'Execution Sequence Updated', type: 'success' });
  } catch (err) {
    ui.addToast({ title: 'Error', text: err.message, type: 'error' });
    // Revert state if failed
    await executionStore.fetchConfig();
  }
};

// Reorder Logic (simplified)
const onPipelineDrop = async () => { /* Handle reorder via store */ };
const onExecutionDrop = async () => { /* Handle reorder via store */ };

</script>

<style scoped>
.fade-slide-enter-active, .fade-slide-leave-active {
  transition: all 0.3s ease;
}
.fade-slide-enter-from {
  opacity: 0;
  transform: translateX(10px);
}
.fade-slide-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}
</style>
