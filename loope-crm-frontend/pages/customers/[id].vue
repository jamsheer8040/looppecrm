<template>
  <div v-if="customersStore.currentCustomer" class="space-y-8 pb-20 max-w-7xl mx-auto pt-6 px-4">
    <!-- TOP SECTION: Customer Header & Quick Action Shortcuts -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-crm-border shadow-sm">
      <div class="flex items-center gap-4">
        <NuxtLink to="/customers" class="p-2.5 rounded-xl bg-crm-raised hover:bg-crm-raised/80 border border-crm-border transition-all text-crm-muted hover:text-crm-text">
          <ChevronLeft class="w-5 h-5" />
        </NuxtLink>
        <div>
          <div class="flex flex-wrap items-center gap-3">
            <h2 class="text-2xl font-bold text-crm-text">
              {{ customersStore.currentCustomer.name }}
            </h2>
            <span 
              v-if="customersStore.currentCustomer.status === 'APPROVED'" 
              class="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2.5 py-1 rounded-full"
            >
              <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600" /> Active Client
            </span>
            <span 
              v-else 
              class="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold px-2.5 py-1 rounded-full"
            >
              <Clock class="w-3.5 h-3.5 text-amber-600" /> Unapproved Prospect
            </span>

            <UiBranchBadge
              v-if="authStore.isSuperAdmin && customersStore.currentCustomer.branch"
              :code="customersStore.currentCustomer.branch.code"
              :color="customersStore.currentCustomer.branch.color"
              :name="customersStore.currentCustomer.branch.name"
            />
          </div>
          <p class="text-xs text-crm-muted mt-1">
            Customer since {{ formatDate(customersStore.currentCustomer.createdAt) }} • ID: {{ customersStore.currentCustomer.id }}
          </p>
        </div>
      </div>

      <!-- Header Action Shortcuts: +Lead, +Deal, +Quote, +Sales Order, +Document -->
      <div class="flex flex-wrap items-center gap-2">
        <UiFlag type="customer" :id="customersStore.currentCustomer.id" :label="customersStore.currentCustomer.name" />
        <button
          v-if="customersStore.currentCustomer.status !== 'APPROVED'"
          @click="approveCurrentCustomer"
          class="px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all flex items-center gap-1.5"
        >
          <CheckCircle2 class="w-4 h-4" /> Approve Customer
        </button>

        <TicketsCreateButton type="SUPPORT" field="customerId" :id="customersStore.currentCustomer.id" :label="customersStore.currentCustomer.name" text="Support Ticket" />
        <UiButton v-if="authStore.hasPermission('contracts', 'create')" variant="secondary" size="sm" @click="navigateTo({ path: '/contracts', query: { create: 1, customerId: customersStore.currentCustomer.id, label: customersStore.currentCustomer.name } })">AMC Contract</UiButton>

        <NuxtLink
          :to="{ path: '/leads', query: { create: 1, customerId: customersStore.currentCustomer.id, label: customersStore.currentCustomer.name } }"
          class="px-3 py-2 text-xs font-bold rounded-xl bg-crm-raised hover:bg-crm-raised/80 text-crm-text border border-crm-border transition-all flex items-center gap-1.5"
        >
          <Plus class="w-3.5 h-3.5 text-crm-accent" /> + Lead
        </NuxtLink>

        <NuxtLink
          to="/deals"
          class="px-3 py-2 text-xs font-bold rounded-xl bg-crm-raised hover:bg-crm-raised/80 text-crm-text border border-crm-border transition-all flex items-center gap-1.5"
        >
          <Plus class="w-3.5 h-3.5 text-crm-accent" /> + Deal
        </NuxtLink>

        <NuxtLink
          :to="{ path: '/quotes', query: { create: 1, customerId: customersStore.currentCustomer.id, label: customersStore.currentCustomer.name } }"
          class="px-3 py-2 text-xs font-bold rounded-xl bg-crm-raised hover:bg-crm-raised/80 text-crm-text border border-crm-border transition-all flex items-center gap-1.5"
        >
          <Plus class="w-3.5 h-3.5 text-crm-accent" /> + Quote
        </NuxtLink>

        <NuxtLink
          to="/orders"
          class="px-3 py-2 text-xs font-bold rounded-xl bg-crm-raised hover:bg-crm-raised/80 text-crm-text border border-crm-border transition-all flex items-center gap-1.5"
        >
          <Plus class="w-3.5 h-3.5 text-crm-accent" /> + Sales Order
        </NuxtLink>

        <button
          @click="showDocUploadModal = true"
          class="px-3 py-2 text-xs font-bold rounded-xl bg-indigo-50 text-crm-accent hover:bg-indigo-100 border border-indigo-200 transition-all flex items-center gap-1.5"
        >
          <FileUp class="w-3.5 h-3.5" /> + Document
        </button>
      </div>
    </div>

    <!-- CUSTOMER MASTER INFO GRID -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- 1. Contact & Account Manager Card -->
      <UiCard title="Contact & Account Manager" class="h-full">
        <div class="space-y-4">
          <div class="flex items-center justify-between pb-3 border-b border-crm-border/50">
            <div class="flex items-center gap-3">
              <UiAvatar :name="customersStore.currentCustomer.name" size="md" />
              <div>
                <p class="text-sm font-bold text-crm-text">{{ customersStore.currentCustomer.company || 'Individual Account' }}</p>
                <p class="text-[10px] text-crm-muted font-bold uppercase tracking-tight">{{ customersStore.currentCustomer.country || 'Global / Unspecified' }}</p>
              </div>
            </div>
            <button @click="showMasterEditModal = true" class="text-xs font-semibold text-crm-accent hover:underline flex items-center gap-1">
              <Edit3 class="w-3.5 h-3.5" /> Edit
            </button>
          </div>

          <!-- Account Manager Assignment -->
          <div class="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-1.5">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold text-crm-text uppercase tracking-wider">Account Manager (User)</span>
              <span class="flex-1" />
              <UiTakeButton v-if="!customersStore.currentCustomer.accountManager && canTake" type="customer" :id="customersStore.currentCustomer.id" class="mr-2" @taken="init" />
              <button v-if="canAssignManager" @click="openManager" class="text-[11px] font-bold text-crm-accent hover:underline">
                {{ customersStore.currentCustomer.accountManager ? 'Change' : 'Assign Manager' }}
              </button>
            </div>
            <div class="flex items-center gap-2 pt-1">
              <UserCheck class="w-4 h-4 text-crm-accent" />
              <span class="text-xs font-bold text-crm-text">
                {{ customersStore.currentCustomer.accountManager?.name || 'Unassigned (No Manager)' }}
              </span>
            </div>
            <UiTransfer type="customer" :id="customersStore.currentCustomer.id" :owner-id="customersStore.currentCustomer.accountManager?.id" @changed="init" />
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs pt-1">
            <div>
              <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Phone</p>
              <p class="font-medium text-crm-text mt-0.5">{{ customersStore.currentCustomer.phone || '-' }}</p>
            </div>
            <div>
              <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Email</p>
              <p class="font-medium text-crm-text mt-0.5 truncate">{{ customersStore.currentCustomer.email || '-' }}</p>
            </div>
            <div>
              <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Industry</p>
              <p class="font-medium text-crm-text mt-0.5 truncate">{{ customersStore.currentCustomer.industry || '-' }}</p>
            </div>
          </div>
        </div>
      </UiCard>

      <!-- 2. Shipping Address & Payment Terms Card -->
      <UiCard title="Shipping & Credit Terms" class="h-full">
        <div class="space-y-4">
          <div class="flex items-center justify-between pb-2 border-b border-crm-border/50">
            <span class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Shipping Address</span>
            <button @click="showMasterEditModal = true" class="text-[11px] text-crm-accent font-semibold hover:underline">Edit</button>
          </div>
          <p class="text-xs font-medium text-crm-text whitespace-pre-line bg-crm-raised/40 p-3 rounded-xl border border-crm-border min-h-[60px]">
            {{ customersStore.currentCustomer.shippingAddress || 'No shipping address provided' }}
          </p>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <div class="p-3 bg-crm-raised/40 rounded-xl border border-crm-border">
              <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Payment Terms</p>
              <p class="text-sm font-bold text-crm-text mt-0.5">{{ customersStore.currentCustomer.paymentTerms || 'Net 30' }}</p>
            </div>
            <div class="p-3 bg-crm-raised/40 rounded-xl border border-crm-border">
              <p class="text-[10px] text-crm-muted uppercase font-bold tracking-widest">Credit Limit</p>
              <p class="text-sm font-bold text-emerald-600 mt-0.5">{{ formatCurrency(customersStore.currentCustomer.creditLimit || 0) }}</p>
            </div>
          </div>
        </div>
      </UiCard>

      <!-- 3. Financial Summary Card -->
      <UiCard title="Financial Summary" class="h-full">
        <div class="space-y-4 flex flex-col justify-between h-full">
          <div class="grid grid-cols-2 gap-3">
            <div class="bg-indigo-50/60 p-3 rounded-xl border border-indigo-100">
              <p class="text-2xl font-black text-crm-accent">{{ customersStore.currentCustomer.quotes?.length || 0 }}</p>
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider mt-0.5">Quotations</p>
            </div>
            <div class="bg-emerald-50/60 p-3 rounded-xl border border-emerald-100">
              <p class="text-2xl font-black text-emerald-700">{{ customersStore.currentCustomer.salesorder?.length || 0 }}</p>
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-wider mt-0.5">Sales Orders</p>
            </div>
          </div>

          <div class="bg-crm-raised/50 p-4 rounded-xl border border-crm-border space-y-2">
            <div class="flex items-center justify-between text-xs">
              <span class="text-crm-muted font-medium">Deals Pipeline:</span>
              <span class="font-bold text-crm-text">{{ customersStore.currentCustomer.deals?.length || 0 }} Deals</span>
            </div>
            <div class="flex items-center justify-between text-xs">
              <span class="text-crm-muted font-medium">Documents Uploaded:</span>
              <span class="font-bold text-crm-text">{{ customersStore.currentCustomer.customerdocument?.length || 0 }} Files</span>
            </div>
          </div>
        </div>
      </UiCard>
    </div>

    <CustomersPortalAccess :customer-id="customersStore.currentCustomer.id" />

    <!-- MAIN COMPREHENSIVE TABS -->
    <div class="space-y-6">
      <div class="flex flex-wrap items-center gap-1.5 p-1 bg-crm-raised rounded-xl border border-crm-border">
        <button 
          v-for="t in [
            { id: 'quotes', label: 'Quotations', count: customersStore.currentCustomer.quotes?.length },
            { id: 'orders', label: 'Sales Orders', count: customersStore.currentCustomer.salesorder?.length },
            { id: 'deals', label: 'Deals', count: customersStore.currentCustomer.deals?.length },
            { id: 'leads', label: 'Leads / Inquiries', count: customersStore.currentCustomer.linkedLeads?.length },
            { id: 'statement', label: 'Invoices & Statement', icon: FileSpreadsheet },
            { id: 'abstract', label: 'Product Abstract', icon: PackageSearch },
            { id: 'documents', label: 'Documents & Expiry', count: customersStore.currentCustomer.customerdocument?.length }
          ]"
          :key="t.id"
          @click="activeTab = t.id"
          class="px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5"
          :class="activeTab === t.id ? 'bg-white text-crm-accent shadow-sm border border-crm-border' : 'text-crm-muted hover:text-crm-text'"
        >
          <span>{{ t.label }}</span>
          <span v-if="t.count !== undefined" class="text-[10px] px-1.5 py-0.5 rounded-full bg-crm-raised border border-crm-border">
            {{ t.count }}
          </span>
        </button>
      </div>

      <!-- Tab 1: Quotations -->
      <div v-if="activeTab === 'quotes'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm">
        <div v-if="!customersStore.currentCustomer.quotes?.length" class="text-center py-10 text-crm-muted text-sm italic">
          No quotations created or sent for this customer yet.
        </div>
        <div v-else class="space-y-4">
          <div 
            v-for="quote in customersStore.currentCustomer.quotes" 
            :key="quote.id"
            class="flex items-center justify-between p-4 rounded-xl border border-crm-border hover:bg-crm-raised/30 transition-colors cursor-pointer"
            @click="navigateTo(`/quotes/${quote.id}`)"
          >
            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <FileText class="w-5 h-5" />
              </div>
              <div>
                <p class="text-sm font-bold text-crm-text">{{ quote.quoteNumber }} — {{ quote.deal?.title }}</p>
                <p class="text-xs text-crm-muted mt-0.5">Created by {{ quote.createdBy?.name || 'User' }} on {{ formatDate(quote.createdAt) }}</p>
              </div>
            </div>
            <div class="flex items-center gap-6">
              <UiVatAmount :amount="quote.totalAmount" :quote="quote" align="right" class="text-sm font-black" />
              <UiBadge :status="quote.status">{{ quote.status }}</UiBadge>
              <ChevronRight class="w-4 h-4 text-crm-muted" />
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 2: Sales Orders -->
      <div v-if="activeTab === 'orders'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm">
        <div v-if="!customersStore.currentCustomer.salesorder?.length" class="text-center py-10 text-crm-muted text-sm italic">
          No sales orders found for this customer.
        </div>
        <div v-else class="space-y-4">
          <div 
            v-for="order in customersStore.currentCustomer.salesorder" 
            :key="order.id"
            class="flex items-center justify-between p-4 rounded-xl border border-crm-border hover:bg-crm-raised/30 transition-colors cursor-pointer"
            @click="navigateTo(`/orders/${order.id}`)"
          >
            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <Package class="w-5 h-5" />
              </div>
              <div>
                <p class="text-sm font-bold text-crm-text">{{ order.orderNumber }}</p>
                <p class="text-xs text-crm-muted mt-0.5">{{ formatDate(order.createdAt) }}</p>
              </div>
            </div>
            <div class="flex items-center gap-6">
              <UiVatAmount :amount="order.totalAmount" :branch-id="order.branchId" align="right" class="text-sm font-black" />
              <UiBadge :status="order.status">{{ order.status }}</UiBadge>
              <ChevronRight class="w-4 h-4 text-crm-muted" />
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 3: Deals -->
      <div v-if="activeTab === 'deals'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm">
        <div v-if="!customersStore.currentCustomer.deals?.length" class="text-center py-10 text-crm-muted text-sm italic">
          No deals associated with this customer.
        </div>
        <div v-else class="space-y-4">
          <div 
            v-for="deal in customersStore.currentCustomer.deals" 
            :key="deal.id"
            class="flex items-center justify-between p-4 rounded-xl border border-crm-border hover:bg-crm-raised/30 transition-colors cursor-pointer"
            @click="navigateTo(`/deals/${deal.id}`)"
          >
            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <TrendingUp class="w-5 h-5" />
              </div>
              <div>
                <p class="text-sm font-bold text-crm-text">{{ deal.title }}</p>
                <p class="text-xs text-crm-muted mt-0.5">{{ deal.stage?.name }} • {{ deal.owner ? `Assigned to ${deal.owner.name}` : 'Unassigned' }}</p>
              </div>
            </div>
            <div class="flex items-center gap-6">
              <span class="text-sm font-black">{{ formatCurrency(deal.value) }}</span>
              <UiBadge :status="deal.status">{{ deal.status }}</UiBadge>
              <ChevronRight class="w-4 h-4 text-crm-muted" />
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 3b: Leads / Inquiries -->
      <div v-if="activeTab === 'leads'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm">
        <div v-if="!customersStore.currentCustomer.linkedLeads?.length" class="text-center py-10 text-crm-muted text-sm italic">
          No inquiries linked to this customer yet.
        </div>
        <div v-else class="space-y-4">
          <div
            v-for="ld in customersStore.currentCustomer.linkedLeads"
            :key="ld.id"
            class="flex items-center justify-between p-4 rounded-xl border border-crm-border hover:bg-crm-raised/30 transition-colors cursor-pointer"
            @click="navigateTo(`/leads/${ld.id}`)"
          >
            <div>
              <div class="flex items-center gap-2">
                <p class="text-sm font-bold text-crm-text">{{ ld.subject || ld.company }}</p>
                <span v-if="ld.urgency === 'URGENT'" class="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">Urgent</span>
                <span v-else-if="ld.urgency === 'HIGH'" class="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border border-amber-200">High</span>
              </div>
              <p class="text-xs text-crm-muted mt-0.5">
                {{ ld.assignedTo?.name ? `Owner: ${ld.assignedTo.name} • ` : '' }}{{ formatDate(ld.createdAt) }}
              </p>
            </div>
            <div class="flex items-center gap-4">
              <UiBadge :status="ld.convertedAt ? 'CONVERTED' : ld.status">{{ ld.convertedAt ? 'CONVERTED' : ld.status }}</UiBadge>
              <ChevronRight class="w-4 h-4 text-crm-muted" />
            </div>
          </div>
        </div>
      </div>

      <!-- Tab 4: Invoices vs Payment & Statement -->
      <div v-if="activeTab === 'statement'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-crm-border">
          <div>
            <h3 class="text-lg font-bold text-crm-text">Account Statement & Invoices</h3>
            <p class="text-xs text-crm-muted mt-0.5">Filter by month or custom date range to review transactions and download account statement</p>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <input
              type="month"
              v-model="statementMonth"
              @change="loadStatement"
              class="text-xs bg-white border border-crm-border rounded-lg px-3 py-1.5 font-semibold text-crm-text focus:outline-none focus:border-crm-accent"
            />
            <button
              @click="printStatement"
              class="px-4 py-2 text-xs font-bold rounded-xl bg-crm-accent text-white hover:bg-crm-accent/90 shadow-sm transition-all flex items-center gap-2"
            >
              <Download class="w-3.5 h-3.5" /> Download Statement
            </button>
          </div>
        </div>

        <!-- Summary Cards -->
        <div v-if="statementData" class="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div class="bg-indigo-50/60 p-4 rounded-xl border border-indigo-100">
            <p class="text-xs font-bold text-crm-muted uppercase tracking-wider">Total Invoiced (incl. VAT)</p>
            <p class="text-2xl font-black text-crm-accent mt-1">{{ statementMoney(statementData.summary?.totalInvoiced || 0) }}</p>
          </div>
          <div class="bg-emerald-50/60 p-4 rounded-xl border border-emerald-100">
            <p class="text-xs font-bold text-crm-muted uppercase tracking-wider">Total Paid</p>
            <p class="text-2xl font-black text-emerald-700 mt-1">{{ statementMoney(statementData.summary?.totalPaid || 0) }}</p>
          </div>
          <div class="bg-rose-50/60 p-4 rounded-xl border border-rose-100">
            <p class="text-xs font-bold text-crm-muted uppercase tracking-wider">Outstanding Balance</p>
            <p class="text-2xl font-black text-rose-600 mt-1">{{ statementMoney(statementData.summary?.outstandingBalance || 0) }}</p>
          </div>
          <div class="bg-crm-raised/50 p-4 rounded-xl border border-crm-border">
            <p class="text-xs font-bold text-crm-muted uppercase tracking-wider">Credit Limit / Terms</p>
            <p class="text-sm font-bold text-crm-text mt-1">{{ formatCurrency(statementData.summary?.creditLimit || 0) }} • {{ statementData.summary?.paymentTerms }}</p>
          </div>
        </div>

        <!-- Statement Transactions Table -->
        <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm" id="printable-statement">
          <table class="w-full text-left">
            <thead class="bg-crm-raised/60 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
              <tr>
                <th class="px-4 py-3">Date</th>
                <th class="px-4 py-3">Type</th>
                <th class="px-4 py-3">Doc #</th>
                <th class="px-4 py-3 text-right">Invoiced Amount</th>
                <th class="px-4 py-3 text-right">Paid Amount</th>
                <th class="px-4 py-3 text-right">Balance Due</th>
                <th class="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-crm-border/50 text-xs">
              <tr v-for="t in statementData?.transactions || []" :key="t.id" class="hover:bg-crm-raised/30">
                <td class="px-4 py-3 font-semibold text-crm-text">{{ formatDate(t.date) }}</td>
                <td class="px-4 py-3 font-bold text-crm-muted">{{ t.type }}</td>
                <td class="px-4 py-3 font-bold text-crm-accent">{{ t.docNumber }}</td>
                <td class="px-4 py-3 text-right font-bold text-crm-text">{{ statementMoney(t.amount) }}</td>
                <td class="px-4 py-3 text-right font-bold text-emerald-600">{{ statementMoney(t.paidAmount) }}</td>
                <td class="px-4 py-3 text-right font-bold text-rose-600">{{ statementMoney(t.balance) }}</td>
                <td class="px-4 py-3 text-center">
                  <span
                    :class="[
                      'px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase',
                      t.status === 'PAID' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                    ]"
                  >
                    {{ t.status }}
                  </span>
                </td>
              </tr>
              <tr v-if="!statementData?.transactions?.length">
                <td colspan="7" class="px-4 py-8 text-center text-crm-muted italic">No statement transactions found for this period.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Tab 5: Product Abstract (Purchase History) -->
      <div v-if="activeTab === 'abstract'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-crm-border">
          <div>
            <h3 class="text-lg font-bold text-crm-text">Product Abstract & Transaction History</h3>
            <p class="text-xs text-crm-muted mt-0.5">Select a product to view line-by-line historical quotes, orders, and payment statuses</p>
          </div>

          <div class="w-full sm:w-64">
            <UiSelect v-model="selectedAbstractProductId" aria-label="Product" :options="[{ label: 'All Products', value: '' }, ...productsStore.products.map(p => ({ label: p.name, value: p.id }))]" @update:model-value="loadProductAbstract" />
          </div>
        </div>

        <!-- Product History Table -->
        <div class="border border-crm-border rounded-xl overflow-hidden shadow-sm">
          <table class="w-full text-left">
            <thead class="bg-crm-raised/60 text-[10px] font-bold text-crm-muted uppercase tracking-widest border-b border-crm-border">
              <tr>
                <th class="px-4 py-3">Date</th>
                <th class="px-4 py-3">Product / Line Item</th>
                <th class="px-4 py-3 text-center">Qty</th>
                <th class="px-4 py-3 text-right">Unit Price</th>
                <th class="px-4 py-3 text-right">Total Amount</th>
                <th class="px-4 py-3">Doc #</th>
                <th class="px-4 py-3">Type</th>
                <th class="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-crm-border/50 text-xs">
              <tr v-for="h in productAbstractData?.history || []" :key="h.id" class="hover:bg-crm-raised/30">
                <td class="px-4 py-3 font-semibold text-crm-text">{{ formatDate(h.date) }}</td>
                <td class="px-4 py-3 font-bold text-crm-text">{{ h.item }}</td>
                <td class="px-4 py-3 text-center font-bold text-crm-muted">{{ h.quantity }}</td>
                <td class="px-4 py-3 text-right font-medium">{{ formatCurrency(h.unitPrice) }}</td>
                <td class="px-4 py-3 text-right font-bold text-crm-accent">{{ formatCurrency(h.amount) }}</td>
                <td class="px-4 py-3 font-bold text-crm-text">{{ h.docNumber }}</td>
                <td class="px-4 py-3 font-semibold text-crm-muted">{{ h.docType }}</td>
                <td class="px-4 py-3 text-center">
                  <span
                    :class="[
                      'px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase',
                      ['PAID', 'WON', 'APPROVED'].includes(h.status) ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                    ]"
                  >
                    {{ h.status }}
                  </span>
                </td>
              </tr>
              <tr v-if="!productAbstractData?.history?.length">
                <td colspan="8" class="px-4 py-8 text-center text-crm-muted italic">No product purchase history found.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Tab 6: Documents & Expiry Management -->
      <div v-if="activeTab === 'documents'" class="bg-white rounded-2xl border border-crm-border p-6 shadow-sm space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-crm-border">
          <div>
            <h3 class="text-lg font-bold text-crm-text">Customer Documents & Expiry Management</h3>
            <p class="text-xs text-crm-muted mt-0.5">Manage customer contracts, licenses, and IDs with manual 1-click email expiry alerts</p>
          </div>
          <button
            @click="showDocUploadModal = true"
            class="px-4 py-2 text-xs font-bold rounded-xl bg-crm-accent text-white hover:bg-crm-accent/90 shadow-sm transition-all flex items-center gap-2"
          >
            <FileUp class="w-4 h-4" /> Upload Document
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="doc in customersStore.currentCustomer.customerdocument || []"
            :key="doc.id"
            class="p-4 rounded-xl border border-crm-border hover:border-crm-accent/50 bg-crm-raised/20 space-y-3 transition-all"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-indigo-50 text-crm-accent flex items-center justify-center shrink-0">
                  <FileText class="w-5 h-5" />
                </div>
                <div>
                  <p class="text-sm font-bold text-crm-text">{{ doc.title }}</p>
                  <p class="text-[11px] text-crm-muted mt-0.5">Type: {{ doc.fileType || 'PDF' }} • Uploaded: {{ formatDate(doc.createdAt) }}</p>
                </div>
              </div>

              <!-- Expiry Status Badge -->
              <span
                :class="[
                  'px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border',
                  doc.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : (doc.status === 'EXPIRING' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-rose-50 text-rose-700 border-rose-200')
                ]"
              >
                {{ doc.status }}
              </span>
            </div>

            <div class="flex items-center justify-between text-xs pt-2 border-t border-crm-border/60">
              <div class="flex items-center gap-1.5 text-crm-muted">
                <Calendar class="w-3.5 h-3.5" />
                <span>Expiry: {{ doc.expiryDate ? formatDate(doc.expiryDate) : 'No Expiry' }}</span>
              </div>

              <div class="flex items-center gap-2">
                <!-- 1-Click Send Alert Email -->
                <button
                  type="button"
                  @click="handleSendAlertEmail(doc)"
                  class="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 text-crm-accent hover:bg-crm-accent hover:text-white border border-indigo-200 transition-all flex items-center gap-1"
                  title="1-Click Send Expiry Alert Email to Customer"
                >
                  <Mail class="w-3 h-3" /> 1-Click Send Alert
                </button>

                <button
                  type="button"
                  @click="handleDeleteDoc(doc.id)"
                  class="p-1 rounded text-crm-muted hover:text-crm-danger"
                  title="Delete Document"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div v-if="!customersStore.currentCustomer.customerdocument?.length" class="col-span-2 py-10 text-center text-crm-muted text-sm italic border border-dashed border-crm-border rounded-xl">
            No customer documents uploaded yet. Click "+ Document" above to attach contracts or IDs.
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL 1: Account Manager Assignment Modal -->
    <UiModal v-model="showManagerModal" title="Assign Account Manager (User)" size="md">
      <div class="space-y-4">
        <p class="text-xs text-crm-muted">Select the team member (User) responsible for managing this customer account. The customer's open leads follow this choice.</p>
        <UiSelect
          v-model="managerForm.accountManagerId"
          label="Account Manager"
          :options="managerOptions"
          placeholder="Select person"
        />
        <div class="flex justify-end gap-2 pt-4">
          <UiButton variant="ghost" @click="showManagerModal = false">Cancel</UiButton>
          <UiButton @click="saveManagerAssignment">Save Manager Assignment</UiButton>
        </div>
      </div>
    </UiModal>

    <!-- MODAL 2: Master Details Edit Modal (Shipping, Terms, Credit Limit) -->
    <UiModal v-model="showMasterEditModal" title="Edit Customer Master Details" size="lg">
      <div class="space-y-5">
        <UiInput v-model="masterForm.name" label="Customer Name" required />
        <div class="grid grid-cols-2 gap-4">
          <UiInput v-model="masterForm.company" label="Company" />
          <UiInput v-model="masterForm.country" label="Country" />
        </div>
        <div>
          <label class="block text-sm font-medium text-crm-text-secondary mb-1">Shipping Address</label>
          <textarea
            v-model="masterForm.shippingAddress"
            rows="3"
            class="w-full bg-white border border-crm-border rounded-xl p-3 text-xs focus:outline-none focus:border-crm-accent"
            placeholder="Enter full delivery & shipping address..."
          ></textarea>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <UiInput v-model="masterForm.paymentTerms" label="Payment Terms" placeholder="e.g. Net 30, COD, Net 60" />
          <UiInput v-model.number="masterForm.creditLimit" type="number" :label="`Credit Limit (${currencyStore.codeFor(customersStore.currentCustomer?.branchId)})`" placeholder="10000" />
        </div>
        <div class="flex justify-end gap-2 pt-4">
          <UiButton variant="ghost" @click="showMasterEditModal = false">Cancel</UiButton>
          <UiButton @click="saveMasterDetails">Save Master Details</UiButton>
        </div>
      </div>
    </UiModal>

    <!-- MODAL 3: Document Upload Modal -->
    <UiModal v-model="showDocUploadModal" title="Upload Customer Document" size="md">
      <div class="space-y-4">
        <UiInput v-model="docForm.title" label="Document Title" placeholder="e.g. Commercial License / Contract" required />
        <UiInput v-model="docForm.fileUrl" label="File Attachment URL" placeholder="https://example.com/doc.pdf" required />
        <UiInput v-model="docForm.expiryDate" type="date" label="Expiry Date (Optional)" />
        <div class="flex justify-end gap-2 pt-4">
          <UiButton variant="ghost" @click="showDocUploadModal = false">Cancel</UiButton>
          <UiButton @click="saveDocument">Upload Document</UiButton>
        </div>
      </div>
    </UiModal>

  </div>
</template>

<script setup>
import { 
  ChevronLeft, ChevronRight, User, Package, TrendingUp, FileText, CheckCircle2, Clock,
  Plus, FileUp, Edit3, UserCheck, FileSpreadsheet, PackageSearch, Download, Mail, Trash2, Calendar
} from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const route = useRoute();
const currencyStore = useCurrencyStore();
const customersStore = useCustomersStore();
const authStore = useAuthStore();
const productsStore = useProductsStore();
const toast = useToast();

const activeTab = ref('quotes');

// Modal controls & forms
const showManagerModal = ref(false);
const managerForm = ref({ accountManagerId: '' });
const managers = ref([]);
const { canTake } = useAssignees();
const canAssignManager = computed(() => ['SUPER', 'ADMIN', 'MANAGER'].includes(authStore.user?.role) && authStore.hasPermission('leads', 'assign'));
const managerOptions = computed(() => [{ label: 'Unassigned', value: UNASSIGNED }, ...managers.value.map(u => ({ label: u.name, value: u.id }))]);
const openManager = async () => {
  managerForm.value.accountManagerId = customersStore.currentCustomer?.accountManagerId || UNASSIGNED;
  showManagerModal.value = true;
  try {
    const res = await useApi().get('/users', { limit: 200, status: 'ACTIVE' });
    managers.value = (res?.data || res || []).filter(u => u.role !== 'EXTERNAL_ENGINEER');
  } catch { managers.value = []; }
};

const showMasterEditModal = ref(false);
const masterForm = ref({
  name: '', company: '', country: '', shippingAddress: '', paymentTerms: 'Net 30', creditLimit: 0
});

const showDocUploadModal = ref(false);
const docForm = ref({ title: '', fileUrl: '', expiryDate: '' });

// Statement & Product Abstract state
const statementMonth = ref('');
const statementData = ref(null);
const selectedAbstractProductId = ref('');
const productAbstractData = ref(null);

onMounted(() => {
  init();
  productsStore.fetchProducts();
});

const init = async () => {
  const id = route.params.id;
  await customersStore.fetchCustomerById(id);
  if (customersStore.currentCustomer) {
    managerForm.value.accountManagerId = customersStore.currentCustomer.accountManagerId || '';
    masterForm.value = {
      name: customersStore.currentCustomer.name || '',
      company: customersStore.currentCustomer.company || '',
      country: customersStore.currentCustomer.country || '',
      shippingAddress: customersStore.currentCustomer.shippingAddress || '',
      paymentTerms: customersStore.currentCustomer.paymentTerms || 'Net 30',
      creditLimit: Number(customersStore.currentCustomer.creditLimit) || 0
    };
    loadStatement();
    loadProductAbstract();
  }
};

const saveManagerAssignment = async () => {
  try {
    await customersStore.updateCustomer(customersStore.currentCustomer.id, {
      accountManagerId: assigneeValue(managerForm.value.accountManagerId) ?? null
    });
    toast.showSuccess('Account manager updated successfully');
    showManagerModal.value = false;
    await customersStore.fetchCustomerById(customersStore.currentCustomer.id);
  } catch (err) {
    toast.showError(err.data?.message || err.response?._data?.message || 'Could not change the account manager');
  }
};

const saveMasterDetails = async () => {
  try {
    await customersStore.updateCustomer(customersStore.currentCustomer.id, masterForm.value);
    toast.showSuccess('Master details updated successfully');
    showMasterEditModal.value = false;
    await customersStore.fetchCustomerById(customersStore.currentCustomer.id);
  } catch (err) {
    toast.showError('Failed to update master details');
  }
};

const { money: statementMoney } = useVat(() => currencyStore.codeFor(customersStore.currentCustomer?.branchId));
const loadStatement = async () => {
  if (!customersStore.currentCustomer) return;
  try {
    statementData.value = await customersStore.fetchCustomerStatement(
      customersStore.currentCustomer.id, 
      { month: statementMonth.value }
    );
  } catch (e) {}
};

const loadProductAbstract = async () => {
  if (!customersStore.currentCustomer) return;
  try {
    productAbstractData.value = await customersStore.fetchProductAbstract(
      customersStore.currentCustomer.id, 
      selectedAbstractProductId.value
    );
  } catch (e) {}
};

const saveDocument = async () => {
  if (!docForm.value.title || !docForm.value.fileUrl) {
    toast.showError('Title and Attachment URL are required');
    return;
  }
  try {
    await customersStore.uploadDocument(customersStore.currentCustomer.id, docForm.value);
    showDocUploadModal.value = false;
    docForm.value = { title: '', fileUrl: '', expiryDate: '' };
  } catch (e) {}
};

const handleDeleteDoc = async (docId) => {
  if (confirm('Delete this document?')) {
    await customersStore.deleteDocument(customersStore.currentCustomer.id, docId);
  }
};

const handleSendAlertEmail = async (doc) => {
  try {
    await customersStore.sendExpiryAlert(doc.id);
  } catch (e) {}
};

const printStatement = () => {
  window.print();
};

const approveCurrentCustomer = async () => {
  if (!customersStore.currentCustomer) return;
  try {
    await customersStore.updateCustomer(customersStore.currentCustomer.id, { status: 'APPROVED' });
    await customersStore.fetchCustomerById(customersStore.currentCustomer.id);
  } catch (err) {
    console.error('Failed to approve customer:', err);
  }
};

const formatDate = (date) => {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

const formatCurrency = (value) => {
  return currencyStore.formatCurrency(value, currencyStore.codeFor(customersStore.currentCustomer?.branchId));
};
</script>
