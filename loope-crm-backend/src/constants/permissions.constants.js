/**
 * Comprehensive Permissions Constants & Default Matrix Definitions
 */

const MODULE_DEFINITIONS = [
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
        hasScope: true // Scope: ALL vs OWN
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
      },
      { key: 'transfers', label: 'Transfer Requests',
        actions: [{ key: 'request', label: 'Ask a Colleague to Take Over Own Records' }] }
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
          { key: 'export', label: 'Export Orders' },
          { key: 'view_financials', label: 'View Financial Amounts & Margins' }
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
      },
      { key: 'tickets', label: 'Service Tickets', hasScope: true,
        actions: [{ key: 'view', label: 'View Tickets' }, { key: 'create', label: 'Create Tickets' },
          { key: 'edit', label: 'Update, Comment and Progress Tickets' }, { key: 'assign', label: 'Assign Tickets to Others' },
          { key: 'close', label: 'Close, Cancel, Reopen and Merge Tickets' }, { key: 'configure', label: 'Configure Service Settings' }] },
      { key: 'contracts', label: 'AMC Contracts', hasScope: true,
        actions: [{ key: 'view', label: 'View Contracts' }, { key: 'create', label: 'Create and Edit Draft Contracts' },
          { key: 'edit', label: 'Edit Active Contracts and Schedules' }, { key: 'manage', label: 'Activate, Cancel and Renew Contracts' },
          { key: 'override', label: 'Allow Calls Beyond the Allowance' }] }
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

// Preloaded Role Privilege Matrices
const DEFAULT_ROLE_PERMISSIONS = {
  SUPER: {
    // SUPER has full bypass authorization everywhere
  },
  ADMIN: {
    dashboard: { view: true, view_all_branches: true, export_reports: true },
    leads: { view: true, create: true, edit: true, delete: true, export: true, assign: true, convert_deal: true, scope: 'ALL' },
    customers: { view: true, create: true, edit: true, delete: true, approve_customer: true, export: true, scope: 'ALL' },
    deals: { view: true, create: true, edit: true, delete: true, change_stage: true, export: true, scope: 'ALL' },
    quotes: { view: true, create: true, edit: true, delete: true, approve_quote: true, convert_order: true, export: true },
    orders: { view: true, create: true, edit: true, delete: true, update_stage: true, export: true, view_financials: true },
    tasks: { view: true, create: true, edit: true, delete: true, assign_tasks: true },
    chat: { view: true, send_message: true, manage_templates: true },
    reports: { view: true, export_pdf: true, export_excel: true },
    settings: { view: true, edit_general: true, manage_roles: true, manage_products: true },
    branches: { view: true, create: false, edit: false, delete: false },
    users: { view: true, create: true, edit: true, delete: true, customize_user_privileges: true }
  },
  MANAGER: {
    dashboard: { view: true, view_all_branches: false, export_reports: true },
    leads: { view: true, create: true, edit: true, delete: false, export: true, assign: true, convert_deal: true, scope: 'ALL' },
    customers: { view: true, create: true, edit: true, delete: false, approve_customer: true, export: true, scope: 'ALL' },
    deals: { view: true, create: true, edit: true, delete: false, change_stage: true, export: true, scope: 'ALL' },
    quotes: { view: true, create: true, edit: true, delete: false, approve_quote: true, convert_order: true, export: true },
    orders: { view: true, create: true, edit: true, delete: false, update_stage: true, export: true, view_financials: true },
    tasks: { view: true, create: true, edit: true, delete: true, assign_tasks: true },
    chat: { view: true, send_message: true, manage_templates: false },
    reports: { view: true, export_pdf: true, export_excel: true },
    settings: { view: true, edit_general: false, manage_roles: false, manage_products: true },
    branches: { view: false, create: false, edit: false, delete: false },
    users: { view: true, create: false, edit: false, delete: false, customize_user_privileges: false }
  },
  AGENT: {
    dashboard: { view: true, view_all_branches: false, export_reports: false },
    leads: { view: true, create: true, edit: true, delete: false, export: false, assign: false, convert_deal: true, scope: 'OWN' },
    customers: { view: true, create: true, edit: true, delete: false, approve_customer: false, export: false, scope: 'OWN' },
    deals: { view: true, create: true, edit: true, delete: false, change_stage: true, export: false, scope: 'OWN' },
    quotes: { view: true, create: true, edit: true, delete: false, approve_quote: false, convert_order: true, export: false },
    orders: { view: true, create: false, edit: false, delete: false, update_stage: true, export: false, view_financials: true },
    tasks: { view: true, create: true, edit: true, delete: false, assign_tasks: false },
    chat: { view: true, send_message: true, manage_templates: false },
    reports: { view: false, export_pdf: false, export_excel: false },
    settings: { view: false, edit_general: false, manage_roles: false, manage_products: false },
    branches: { view: false, create: false, edit: false, delete: false },
    users: { view: false, create: false, edit: false, delete: false, customize_user_privileges: false }
  },
  // Subcontractor engineers: no CRM modules; ticket access is granted per AMC contract.
  EXTERNAL_ENGINEER: {},
  ENGINEER: {
    dashboard: { view: false, view_all_branches: false, export_reports: false },
    leads: { view: false, create: false, edit: false, delete: false, export: false, assign: false, convert_deal: false, scope: 'OWN' },
    customers: { view: false, create: false, edit: false, delete: false, approve_customer: false, export: false, scope: 'OWN' },
    deals: { view: false, create: false, edit: false, delete: false, change_stage: false, export: false, scope: 'OWN' },
    quotes: { view: false, create: false, edit: false, delete: false, approve_quote: false, convert_order: false, export: false },
    orders: { view: true, create: false, edit: false, delete: false, update_stage: true, export: false, view_financials: false },
    tasks: { view: true, create: true, edit: true, delete: false, assign_tasks: false },
    chat: { view: false, send_message: false, manage_templates: false },
    reports: { view: false, export_pdf: false, export_excel: false },
    settings: { view: false, edit_general: false, manage_roles: false, manage_products: false },
    branches: { view: false, create: false, edit: false, delete: false },
    users: { view: false, create: false, edit: false, delete: false, customize_user_privileges: false }
  }
};

module.exports = {
  MODULE_DEFINITIONS,
  DEFAULT_ROLE_PERMISSIONS
};
