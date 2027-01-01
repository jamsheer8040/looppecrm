<template>
  <div class="space-y-6">
    <!-- Header & Quick Actions -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-crm-border">
      <div>
        <h3 class="text-sm font-bold text-crm-text">
          Privilege Access Matrix
          <span v-if="roleName" class="text-xs font-semibold text-crm-accent ml-2 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded">
            {{ roleName }}
          </span>
        </h3>
        <p class="text-xs text-crm-muted mt-0.5">
          Select menu access and action permissions. Check to allow, uncheck to revoke.
        </p>
      </div>

      <div v-if="!readOnly" class="flex items-center gap-2">
        <UiButton type="button" variant="secondary" size="sm" @click="selectAll">
          Select All
        </UiButton>
        <UiButton type="button" variant="secondary" size="sm" @click="deselectAll">
          Deselect All
        </UiButton>
      </div>
    </div>

    <!-- Permission Groups & Modules -->
    <div class="space-y-6">
      <div
        v-for="group in moduleDefinitions"
        :key="group.group"
        class="bg-crm-card/50 border border-crm-border rounded-xl overflow-hidden shadow-sm"
      >
        <!-- Group Header -->
        <div class="bg-crm-raised/60 px-4 py-2.5 border-b border-crm-border flex items-center justify-between">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-crm-text uppercase tracking-wider">{{ group.group }}</span>
            <span class="text-[10px] font-bold text-crm-muted bg-white border border-crm-border px-2 py-0.5 rounded-full">
              {{ group.modules.length }} modules
            </span>
          </div>

          <div v-if="!readOnly" class="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              @click="toggleGroup(group, true)"
              class="text-crm-accent font-semibold hover:underline"
            >
              Check Group
            </button>
            <span class="text-crm-muted">•</span>
            <button
              type="button"
              @click="toggleGroup(group, false)"
              class="text-crm-muted hover:text-crm-danger font-medium"
            >
              Uncheck Group
            </button>
          </div>
        </div>

        <!-- Modules Grid -->
        <div class="divide-y divide-crm-border/60">
          <div
            v-for="module in group.modules"
            :key="module.key"
            class="p-4 hover:bg-white/50 transition-colors"
          >
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <!-- Module Label & Scope -->
              <div class="w-full lg:w-64 shrink-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-crm-text">{{ module.label }}</span>
                  <span
                    :class="[
                      'text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase',
                      isModuleEnabled(module.key) ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'
                    ]"
                  >
                    {{ isModuleEnabled(module.key) ? 'Enabled' : 'Disabled' }}
                  </span>
                </div>

                <!-- Scope Selector (ALL vs OWN) -->
                <div v-if="module.hasScope" class="mt-2 flex items-center gap-2 text-[11px]">
                  <span class="text-crm-muted font-medium">Data Scope:</span>
                  <UiSelect :model-value="getScope(module.key)" size="xs" class="!w-44" aria-label="Data access" :disabled="readOnly || !isModuleEnabled(module.key)" :options="[{ label: 'All Branch Data', value: 'ALL' }, { label: 'Assigned Only (Own)', value: 'OWN' }]" @update:model-value="v => updateScope(module.key, v)" />
                </div>
              </div>

              <!-- Action Checkboxes -->
              <div class="flex-1 flex flex-wrap items-center gap-3">
                <label
                  v-for="action in module.actions"
                  :key="action.key"
                  :class="[
                    'flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer select-none transition-all',
                    isActionChecked(module.key, action.key) 
                      ? 'bg-indigo-50/70 border-indigo-200 text-crm-accent font-semibold shadow-2xs' 
                      : 'bg-white border-crm-border text-crm-muted hover:border-crm-accent/40',
                    readOnly ? 'cursor-not-allowed opacity-75' : ''
                  ]"
                >
                  <input
                    type="checkbox"
                    :checked="isActionChecked(module.key, action.key)"
                    @change="toggleAction(module.key, action.key, $event.target.checked)"
                    :disabled="readOnly"
                    class="w-3.5 h-3.5 rounded text-crm-accent focus:ring-crm-accent border-crm-border cursor-pointer"
                  />
                  <span>{{ action.label }}</span>
                </label>
              </div>

              <!-- Quick Module Toggle -->
              <div v-if="!readOnly" class="shrink-0 flex items-center gap-1.5 border-t lg:border-t-0 pt-2 lg:pt-0 border-crm-border">
                <button
                  type="button"
                  @click="toggleModule(module, !isModuleEnabled(module.key))"
                  class="text-[11px] font-semibold text-crm-muted hover:text-crm-accent"
                >
                  {{ isModuleEnabled(module.key) ? 'Clear All' : 'Select All' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({})
  },
  readOnly: {
    type: Boolean,
    default: false
  },
  roleName: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:modelValue']);

// The server's list is complete; this one is only used if it cannot be loaded.
const privileges = usePrivilegesStore();
const moduleDefinitions = computed(() => privileges.moduleDefinitions.length ? privileges.moduleDefinitions : fallbackDefinitions);
const fallbackDefinitions = [
  {
    group: 'Overview',
    modules: [
      {
        key: 'dashboard',
        label: 'Dashboard Analytics',
        actions: [
          { key: 'view', label: 'View Dashboard' },
          { key: 'view_all_branches', label: 'View All Branches' },
          { key: 'export_reports', label: 'Export Reports' }
        ]
      }
    ]
  },
  {
    group: 'Sales',
    modules: [
      {
        key: 'leads',
        label: 'Leads & Prospects',
        actions: [
          { key: 'view', label: 'View Leads' },
          { key: 'create', label: 'Create Leads' },
          { key: 'edit', label: 'Edit Leads' },
          { key: 'delete', label: 'Delete Leads' },
          { key: 'export', label: 'Export Leads' },
          { key: 'assign', label: 'Assign Leads' },
          { key: 'convert_deal', label: 'Convert to Deal' }
        ],
        hasScope: true
      },
      {
        key: 'customers',
        label: 'Customers & Accounts',
        actions: [
          { key: 'view', label: 'View Customers' },
          { key: 'create', label: 'Create Customers' },
          { key: 'edit', label: 'Edit Customers' },
          { key: 'delete', label: 'Delete Customers' },
          { key: 'approve_customer', label: 'Approve Prospect' },
          { key: 'export', label: 'Export Customers' }
        ],
        hasScope: true
      },
      {
        key: 'deals',
        label: 'Sales Pipeline (Deals)',
        actions: [
          { key: 'view', label: 'View Deals' },
          { key: 'create', label: 'Create Deals' },
          { key: 'edit', label: 'Edit Deals' },
          { key: 'delete', label: 'Delete Deals' },
          { key: 'change_stage', label: 'Change Stage' },
          { key: 'export', label: 'Export Deals' }
        ],
        hasScope: true
      },
      {
        key: 'quotes',
        label: 'Quotes & Proposals',
        actions: [
          { key: 'view', label: 'View Quotations' },
          { key: 'create', label: 'Create Quotations' },
          { key: 'edit', label: 'Edit Quotations' },
          { key: 'delete', label: 'Delete Quotations' },
          { key: 'approve_quote', label: 'Approve Quotations' },
          { key: 'convert_order', label: 'Convert to Sales Order' },
          { key: 'export', label: 'Export Quotations' }
        ]
      }
    ]
  },
  {
    group: 'Operations',
    modules: [
      {
        key: 'orders',
        label: 'Sales Orders',
        actions: [
          { key: 'view', label: 'View Orders' },
          { key: 'create', label: 'Create Orders' },
          { key: 'edit', label: 'Edit Orders' },
          { key: 'delete', label: 'Delete Orders' },
          { key: 'update_stage', label: 'Update Execution Stage' },
          { key: 'export', label: 'Export Orders' }
        ]
      },
      {
        key: 'tasks',
        label: 'Tasks & Follow-ups',
        actions: [
          { key: 'view', label: 'View Tasks' },
          { key: 'create', label: 'Create Tasks' },
          { key: 'edit', label: 'Edit Tasks' },
          { key: 'delete', label: 'Delete Tasks' },
          { key: 'assign_tasks', label: 'Assign Tasks to Others' }
        ]
      },
      { key: 'purchases', label: 'Purchase Management', hasScope: true,
        actions: [{ key: 'view', label: 'View Purchases' }, { key: 'create', label: 'Create Purchases' },
          { key: 'edit', label: 'Edit and Submit Purchases' }, { key: 'approve', label: 'Approve or Return Purchases' },
          { key: 'receive', label: 'Record Goods Receipt' }, { key: 'suppliers', label: 'Manage Suppliers' }] },
      { key: 'pocs', label: 'POC (Proof of Concept)', hasScope: true,
        actions: [{ key: 'view', label: 'View POCs' }, { key: 'create', label: 'Create POCs' },
          { key: 'edit', label: 'Start, Comment and Complete POCs' }, { key: 'assign', label: 'Assign POCs to Others' }]
      }
    ]
  },
  {
    group: 'Communication',
    modules: [
      {
        key: 'chat',
        label: 'WhatsApp Chat',
        actions: [
          { key: 'view', label: 'View Messages' },
          { key: 'send_message', label: 'Send Messages' },
          { key: 'manage_templates', label: 'Manage Templates' }
        ]
      }
    ]
  },
  {
    group: 'System',
    modules: [
      {
        key: 'reports',
        label: 'Reports & Analytics',
        actions: [
          { key: 'view', label: 'View Reports' },
          { key: 'export_pdf', label: 'Export PDF Reports' },
          { key: 'export_excel', label: 'Export Excel Reports' }
        ]
      },
      {
        key: 'settings',
        label: 'System Settings',
        actions: [
          { key: 'view', label: 'View Settings' },
          { key: 'edit_general', label: 'Edit General Settings' },
          { key: 'manage_roles', label: 'Manage Role Privileges' },
          { key: 'manage_products', label: 'Manage Products & Brands' }
        ]
      }
    ]
  },
  {
    group: 'Super Admin',
    modules: [
      {
        key: 'branches',
        label: 'Branch Management',
        actions: [
          { key: 'view', label: 'View Branches' },
          { key: 'create', label: 'Create Branches' },
          { key: 'edit', label: 'Edit Branches' },
          { key: 'delete', label: 'Delete Branches' }
        ]
      },
      {
        key: 'users',
        label: 'User Management',
        actions: [
          { key: 'view', label: 'View Users' },
          { key: 'create', label: 'Create Users' },
          { key: 'edit', label: 'Edit Users' },
          { key: 'delete', label: 'Delete Users' },
          { key: 'customize_user_privileges', label: 'Customize User Privileges' }
        ]
      }
    ]
  }
];

const currentMatrix = computed(() => props.modelValue || {});

const isActionChecked = (moduleKey, actionKey) => {
  return !!currentMatrix.value[moduleKey]?.[actionKey];
};

const isModuleEnabled = (moduleKey) => {
  const mod = currentMatrix.value[moduleKey];
  if (!mod) return false;
  return Object.values(mod).some(val => val === true);
};

const getScope = (moduleKey) => {
  return currentMatrix.value[moduleKey]?.scope || 'ALL';
};

const updateMatrix = (updated) => {
  emit('update:modelValue', updated);
};

const toggleAction = (moduleKey, actionKey, checked) => {
  const updated = JSON.parse(JSON.stringify(currentMatrix.value));
  if (!updated[moduleKey]) updated[moduleKey] = {};
  updated[moduleKey][actionKey] = checked;

  // Auto-check view if any write action is checked
  const hasView = moduleDefinitions.value.some(g => g.modules.some(m => m.key === moduleKey && m.actions.some(a => a.key === 'view')));
  if (checked && actionKey !== 'view' && hasView) {
    updated[moduleKey]['view'] = true;
  }
  updateMatrix(updated);
};

const updateScope = (moduleKey, scopeVal) => {
  const updated = JSON.parse(JSON.stringify(currentMatrix.value));
  if (!updated[moduleKey]) updated[moduleKey] = {};
  updated[moduleKey].scope = scopeVal;
  updateMatrix(updated);
};

const toggleModule = (module, enable) => {
  const updated = JSON.parse(JSON.stringify(currentMatrix.value));
  if (!updated[module.key]) updated[module.key] = {};

  module.actions.forEach(action => {
    updated[module.key][action.key] = enable;
  });
  if (module.hasScope && enable && !updated[module.key].scope) {
    updated[module.key].scope = 'ALL';
  }
  updateMatrix(updated);
};

const toggleGroup = (group, enable) => {
  const updated = JSON.parse(JSON.stringify(currentMatrix.value));
  group.modules.forEach(module => {
    if (!updated[module.key]) updated[module.key] = {};
    module.actions.forEach(action => {
      updated[module.key][action.key] = enable;
    });
    if (module.hasScope && enable && !updated[module.key].scope) {
      updated[module.key].scope = 'ALL';
    }
  });
  updateMatrix(updated);
};

const selectAll = () => {
  const updated = {};
  moduleDefinitions.value.forEach(group => {
    group.modules.forEach(module => {
      updated[module.key] = {};
      module.actions.forEach(action => {
        updated[module.key][action.key] = true;
      });
      if (module.hasScope) {
        updated[module.key].scope = 'ALL';
      }
    });
  });
  updateMatrix(updated);
};

const deselectAll = () => {
  updateMatrix({});
};
</script>
