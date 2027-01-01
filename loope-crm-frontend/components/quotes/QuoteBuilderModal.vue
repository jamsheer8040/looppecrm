<template>
  <UiModal 
    :model-value="modelValue" 
    @update:model-value="$emit('update:modelValue', $event)" 
    size="full" 
    full-height
    :title="quoteId ? 'Edit Quote' : 'New Quote'"
  >
    <div class="space-y-3.5">
      <!-- 1. Quote For & Quote Dates Strip -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start p-2.5 bg-indigo-50/50 rounded-xl border border-indigo-100">
        <!-- Left Half: Quote For + Address Preview Underneath -->
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="p-2 bg-indigo-100 rounded-lg text-indigo-600 shrink-0 mt-0.5">
            <Briefcase class="w-4 h-4" />
          </div>
          <div class="min-w-0 flex-1 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-[10px] font-black uppercase tracking-widest text-indigo-400">Quote for</p>
              <span class="lg:hidden text-[10px] font-black uppercase tracking-widest text-indigo-500 bg-white border border-indigo-100 px-2 py-0.5 rounded-full shrink-0">{{ quoteCurrency }}</span>
            </div>
            <p v-if="props.dealId || props.deal?.title" class="text-xs font-bold text-crm-text truncate">{{ deal?.title || 'Linked Deal' }}</p>
            <p v-else-if="props.quoteId" class="text-xs font-bold text-crm-text truncate">{{ props.targetLabel || 'Customer / lead' }}</p>
            <div v-else class="space-y-1.5" data-quote-target>
              <!-- Unified Searchable Dropdown for Customer / Deal / Lead -->
              <div ref="targetDropdownRef" class="relative">
                <div class="relative flex items-center">
                  <Search class="absolute left-2.5 w-3.5 h-3.5 text-crm-muted pointer-events-none" />
                  <input
                    v-model="targetQuery"
                    type="text"
                    placeholder="Search customer, deal, or lead..."
                    class="w-full text-xs font-semibold text-crm-text bg-white border border-crm-border rounded-lg pl-8 pr-8 py-1.5 focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
                    :class="selectedOption ? 'pr-24' : ''"
                    data-quote-target-search
                    @focus="openTargetDropdown"
                    @input="onTargetInput"
                    @keydown.enter.prevent="selectFirstTarget"
                    @keydown.escape="targetDropdownOpen = false"
                  />
                  <span
                    v-if="selectedOption"
                    class="absolute right-7 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide pointer-events-none"
                    :class="tagClass(selectedOption.kind)"
                  >
                    {{ selectedOption.tagLabel }}
                  </span>
                  <button
                    v-if="targetQuery || activeTargetId"
                    type="button"
                    class="absolute right-2 p-0.5 rounded text-crm-muted hover:text-crm-text"
                    title="Clear selection"
                    @click="clearTargetSelection"
                  >
                    <X class="w-3.5 h-3.5" />
                  </button>
                  <button
                    v-else
                    type="button"
                    class="absolute right-2 p-0.5 rounded text-crm-muted hover:text-crm-text"
                    title="Show options"
                    @click="toggleTargetDropdown"
                  >
                    <ChevronDown class="w-3.5 h-3.5 transition-transform" :class="targetDropdownOpen ? 'rotate-180' : ''" />
                  </button>
                </div>

                <div
                  v-if="targetDropdownOpen"
                  class="absolute z-50 left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-white border border-crm-border rounded-lg shadow-lg py-1 text-xs"
                  data-quote-target-select
                >
                  <div v-if="targetLoading" class="px-3 py-2.5 text-crm-muted">Searching...</div>
                  <template v-else-if="filteredTargetOptions.length">
                    <button
                      v-for="opt in filteredTargetOptions"
                      :key="`${opt.kind}:${opt.value}`"
                      type="button"
                      class="w-full text-left px-3 py-2 hover:bg-crm-raised flex items-center justify-between gap-2 transition-colors"
                      :class="selectedOption?.kind === opt.kind && activeTargetId === opt.value ? 'bg-indigo-50/70 text-crm-accent font-bold' : 'text-crm-text'"
                      @click.stop="chooseTarget(opt)"
                    >
                      <div class="flex items-center gap-2 min-w-0">
                        <span
                          class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide shrink-0"
                          :class="tagClass(opt.kind)"
                        >
                          {{ opt.tagLabel }}
                        </span>
                        <span class="truncate">{{ opt.label }}</span>
                      </div>
                      <Check v-if="selectedOption?.kind === opt.kind && activeTargetId === opt.value" class="w-3.5 h-3.5 shrink-0 text-crm-accent" />
                    </button>
                  </template>
                  <div v-else class="px-3 py-2.5 space-y-2">
                    <p class="text-crm-muted italic">No matching customer, deal, or lead found.</p>
                    <div v-if="hasUnmatchedTypedQuery" class="flex flex-wrap gap-1.5" data-quote-empty-create-btn>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white border border-amber-200 font-bold transition-colors cursor-pointer"
                        @click.stop="openQuickCreate('LEAD')"
                      >
                        <Plus class="w-3 h-3" />
                        <span>New Lead{{ seedSuffix }}</span>
                      </button>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white border border-indigo-200 font-bold transition-colors cursor-pointer"
                        @click.stop="openQuickCreate('DEAL')"
                      >
                        <Plus class="w-3 h-3" />
                        <span>New Deal{{ seedSuffix }}</span>
                      </button>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200 font-bold transition-colors cursor-pointer"
                        @click.stop="openQuickCreate('CUSTOMER')"
                      >
                        <Plus class="w-3 h-3" />
                        <span>New Customer{{ seedSuffix }}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <p v-if="targetKind === 'LEAD' && selectedTargetId" class="text-[11px] font-medium text-amber-700 bg-amber-50/80 border border-amber-200/70 rounded-lg px-2.5 py-1">
                Lead selected — a Deal will be created automatically when saving this quotation.
              </p>
            </div>

            <!-- Selected Recipient & Address (compact, under Quote For) -->
            <div v-if="quoteTo" class="bg-white/80 rounded-lg border border-indigo-100 px-2.5 py-1.5 text-[11px] leading-snug space-y-0.5" data-quote-to>
              <div class="flex flex-wrap items-center gap-x-1.5 min-w-0">
                <span class="font-bold text-crm-text truncate">{{ quoteTo.name }}</span>
                <span v-if="quoteTo.contact" class="text-crm-text-secondary truncate">· {{ quoteTo.contact }}</span>
              </div>
              <p class="text-crm-muted truncate" :title="quoteTo.address || 'No address on record'">{{ quoteTo.address || 'No address on record' }}</p>
            </div>
            <p v-else class="text-[11px] text-crm-muted italic pl-0.5" data-quote-to>
              Select a deal, customer, or lead to preview recipient &amp; address.
            </p>
          </div>
        </div>

        <!-- Right Half: Quote Number, Dates & Currency -->
        <div class="bg-white rounded-lg border border-indigo-100 p-2.5 min-w-0">
          <div class="hidden lg:flex items-center justify-between gap-2 mb-1.5">
            <p class="text-[10px] font-black uppercase tracking-widest text-indigo-400">Quote Details</p>
            <span class="text-[10px] font-black uppercase tracking-widest text-indigo-500 bg-indigo-50 px-2 py-0.5 rounded-full shrink-0">{{ quoteCurrency }}</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label class="block text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">Quote No. (Auto)</label>
              <input :value="quoteNumber || 'Auto'" readonly class="w-full bg-indigo-50/50 border border-indigo-100 rounded-lg px-2.5 py-1.5 text-xs font-bold text-crm-text cursor-default" data-quote-number />
            </div>
            <div>
              <label class="block text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">Quotation Date</label>
              <input type="date" v-model="quoteDate" class="w-full bg-white border border-crm-border rounded-lg px-2 py-1.5 text-xs font-semibold text-crm-text focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent" data-quote-date />
            </div>
            <div>
              <label class="block text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">Valid Until</label>
              <input type="date" v-model="validUntil" class="w-full bg-white border border-crm-border rounded-lg px-2 py-1.5 text-xs font-semibold text-crm-text focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent" data-quote-valid-until />
            </div>
            <div data-quote-currency>
              <label class="block text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">Currency</label>
              <UiSelect :model-value="quoteCurrency" size="xs" aria-label="Quotation currency" :options="currencyOptions" @update:model-value="changeCurrency" />
            </div>
            <p v-if="isForeign" class="col-span-2 sm:col-span-4 text-[11px] text-crm-muted" data-quote-rate>
              {{ currencyStore.rateText(quoteCurrency, baseCurrency, rate) }}. Enter prices in {{ quoteCurrency }} and costs in {{ baseCurrency }}. The sales order will be in {{ baseCurrency }}.
            </p>
            <div v-if="!quoteId && assignees.isManager.value" class="col-span-2 sm:col-span-4" data-quote-assign>
              <label class="block text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-1">Assigned To</label>
              <UiSelect v-model="assignedToId" size="xs" aria-label="Assigned to" :options="withOwner(assignees.options.value, usual)" />
            </div>
          </div>
        </div>
      </div>


      <!-- 2. Mode Switch Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 p-1 bg-crm-raised rounded-2xl border border-crm-border">
        <div class="flex gap-1">
          <button 
            @click="requestModeSwitch('SIMPLE')"
            class="px-5 py-1.5 rounded-xl text-xs font-black uppercase tracking-tight transition-all"
            :class="mode === 'SIMPLE' ? 'bg-indigo-600 text-white shadow-lg' : 'text-crm-muted hover:bg-white'"
          >
            Simple List
          </button>
          <button 
            @click="requestModeSwitch('SECTIONED')"
            class="px-5 py-1.5 rounded-xl text-xs font-black uppercase tracking-tight transition-all"
            :class="mode === 'SECTIONED' ? 'bg-indigo-600 text-white shadow-lg' : 'text-crm-muted hover:bg-white'"
          >
            Sectioned
          </button>
        </div>
        <div class="flex items-center gap-3 pr-1.5">
          <p class="hidden sm:block text-[10px] font-bold text-crm-muted italic">
            {{ mode === 'SIMPLE' ? 'Single flat list of items' : 'Group items into customized sections' }}
          </p>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-crm-border text-xs font-bold text-crm-text hover:border-crm-accent/60 hover:text-crm-accent shadow-xs transition-colors"
            title="Configure visible quote table columns"
            data-quote-builder-settings-btn
            @click="showColumnSettings = true"
          >
            <Settings class="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      <!-- 3. Convert Toast -->
      <transition 
        enter-active-class="transition duration-300 ease-out"
        enter-from-class="transform -translate-y-4 opacity-0"
        enter-to-class="transform translate-y-0 opacity-100"
        leave-active-class="transition duration-200 ease-in"
        leave-from-class="transform translate-y-0 opacity-100"
        leave-to-class="transform -translate-y-4 opacity-0"
      >
        <div v-if="showConvertToast" class="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-4">
          <div class="p-2 bg-amber-100 rounded-full text-amber-600">
            <AlertTriangle class="w-5 h-5" />
          </div>
          <div class="flex-1">
            <h5 class="text-sm font-black text-amber-900 uppercase tracking-tight">{{ convertToastTitle }}</h5>
            <p class="text-xs text-amber-700 mt-1 leading-relaxed">{{ convertToastBody }}</p>
          </div>
          <div class="flex gap-2">
            <button @click="cancelConvert" class="px-4 py-2 text-xs font-bold text-amber-600 hover:bg-amber-100 rounded-lg transition-colors">Cancel</button>
            <button @click="confirmConvert" class="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-lg shadow-md hover:bg-indigo-700 transition-colors">Convert</button>
          </div>
        </div>
      </transition>

      <!-- 4. Content Area -->
      <div v-if="mode === 'SIMPLE'" class="space-y-4">
        <div class="flex items-center justify-between px-1">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Quote Line Items</h4>
        </div>
        <QuotesQuoteItemsTable
          v-model:items="simpleItems"
          :currency="quoteCurrency"
          :base-currency="baseCurrency"
          :rate="rate"
          :products="productsStore.products"
        />
      </div>

      <div v-else class="space-y-6">
        <div class="flex items-center justify-between px-1">
          <h4 class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Quote Sections</h4>
        </div>
        
        <div class="space-y-4">
          <QuotesQuoteSectionBlock
            v-for="(section, idx) in sections"
            :key="section._lid"
            :section="section"
            :index="idx"
            :total-sections="sections.length"
            :currency="quoteCurrency"
            :base-currency="baseCurrency"
            :rate="rate"
            @update:section="updateSection(idx, $event)"
            @delete="deleteSection(idx)"
            @duplicate="duplicateSection(idx)"
            @move="moveSection(idx, $event)"
            :products="productsStore.products"
          />
        </div>

        <button 
          @click="addSection" 
          class="w-full py-4 border-2 border-dashed border-crm-border rounded-2xl text-crm-muted hover:text-crm-accent hover:border-crm-accent hover:bg-indigo-50/20 transition-all flex items-center justify-center gap-2 font-bold text-sm group"
        >
          <Plus class="w-4 h-4 group-hover:scale-125 transition-transform" /> Add New Section
        </button>
      </div>

      <!-- 5. Commercial Terms & Notes -->
      <div class="space-y-2 pt-2">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <!-- Payment Terms (Parallel + Horizontal) -->
          <div class="bg-white px-2 py-1.5 rounded-lg border border-crm-border/80 space-y-1.5 min-w-0">
            <div class="flex items-center gap-2 min-w-0">
              <label class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-crm-text cursor-pointer shrink-0 whitespace-nowrap">
                <input v-model="termsConfig.paymentTerms.enabled" type="checkbox" class="w-3.5 h-3.5 shrink-0 rounded border-crm-border text-indigo-600 focus:ring-indigo-500" />
                <span>Payment Terms</span>
              </label>
              <div class="flex items-center gap-1 flex-1 min-w-0">
                <UiSelect v-model="termsConfig.paymentTerms.value" size="xs" class="flex-1 min-w-0" aria-label="Payment terms" :disabled="!termsConfig.paymentTerms.enabled" :options="[{ label: 'Select…', value: '' }, ...paymentTermOptions.map(pt => ({ label: pt, value: pt }))]" />
                <button
                  v-if="termsConfig.paymentTerms.enabled"
                  type="button"
                  class="shrink-0 px-1.5 py-0.5 text-xs font-black text-indigo-600 hover:bg-indigo-50 rounded border border-indigo-200 leading-tight"
                  :title="addingPaymentTerm ? 'Cancel' : 'Add payment term'"
                  @click="addingPaymentTerm = !addingPaymentTerm"
                >
                  {{ addingPaymentTerm ? '×' : '+' }}
                </button>
              </div>
            </div>
            <div v-if="termsConfig.paymentTerms.enabled && addingPaymentTerm" class="flex gap-1.5">
              <input v-model="newPaymentTerm" type="text" maxlength="120" placeholder="New payment term…" class="flex-1 min-w-0 border border-crm-border rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-crm-accent" @keydown.enter.prevent="createInlinePaymentTerm" />
              <button type="button" class="px-2 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-50" :disabled="!newPaymentTerm.trim()" @click="createInlinePaymentTerm">Add</button>
            </div>
          </div>

          <!-- Delivery Method -->
          <div class="flex items-center gap-2 bg-white px-2 py-1.5 rounded-lg border border-crm-border/80 min-w-0">
            <label class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-crm-text cursor-pointer shrink-0 whitespace-nowrap">
              <input v-model="termsConfig.deliveryMethod.enabled" type="checkbox" class="w-3.5 h-3.5 shrink-0 rounded border-crm-border text-indigo-600 focus:ring-indigo-500" />
              <span>Delivery Method</span>
            </label>
            <input
              v-model="termsConfig.deliveryMethod.value"
              type="text"
              maxlength="200"
              :disabled="!termsConfig.deliveryMethod.enabled"
              placeholder="e.g. Courier / On-site..."
              class="flex-1 min-w-0 bg-white border border-crm-border rounded-lg px-2 py-1 text-xs text-crm-text disabled:opacity-50 disabled:bg-crm-raised/40 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent"
            />
          </div>

          <!-- Delivery Period -->
          <div class="flex items-center gap-2 bg-white px-2 py-1.5 rounded-lg border border-crm-border/80 min-w-0">
            <label class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-crm-text cursor-pointer shrink-0 whitespace-nowrap">
              <input v-model="termsConfig.deliveryPeriod.enabled" type="checkbox" class="w-3.5 h-3.5 shrink-0 rounded border-crm-border text-indigo-600 focus:ring-indigo-500" />
              <span>Delivery Period</span>
            </label>
            <input
              v-model="termsConfig.deliveryPeriod.value"
              type="text"
              maxlength="200"
              :disabled="!termsConfig.deliveryPeriod.enabled"
              placeholder="e.g. 1-2 weeks..."
              class="flex-1 min-w-0 bg-white border border-crm-border rounded-lg px-2 py-1 text-xs text-crm-text disabled:opacity-50 disabled:bg-crm-raised/40 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent"
            />
          </div>

          <!-- Warranty -->
          <div class="flex items-center gap-2 bg-white px-2 py-1.5 rounded-lg border border-crm-border/80 min-w-0">
            <label class="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-crm-text cursor-pointer shrink-0 whitespace-nowrap">
              <input v-model="termsConfig.warranty.enabled" type="checkbox" class="w-3.5 h-3.5 shrink-0 rounded border-crm-border text-indigo-600 focus:ring-indigo-500" />
              <span>Warranty</span>
            </label>
            <input
              v-model="termsConfig.warranty.value"
              type="text"
              maxlength="200"
              :disabled="!termsConfig.warranty.enabled"
              placeholder="e.g. 1 Year..."
              class="flex-1 min-w-0 bg-white border border-crm-border rounded-lg px-2 py-1 text-xs text-crm-text disabled:opacity-50 disabled:bg-crm-raised/40 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent"
            />
          </div>
        </div>

        <div class="flex items-center gap-2.5">
          <label class="text-[10px] font-black uppercase tracking-widest text-crm-muted shrink-0 pl-1">Internal Notes</label>
          <textarea v-model="notes" rows="1" placeholder="These notes appear on the PDF..." class="flex-1 min-w-0 bg-crm-raised/50 border border-crm-border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-crm-accent transition-all resize-none"></textarea>
        </div>
      </div>

    </div>

    <!-- 7. Grand Total Bar (pinned cleanly above footer, never overlapping rows/terms) -->
    <template #below-body>
      <div class="shrink-0 bg-indigo-600 shadow-lg transition-all duration-300 overflow-hidden" :class="barExpanded ? 'pb-3' : 'pb-0'">
        <!-- Collapsed Trigger -->
        <div 
          @click="barExpanded = !barExpanded"
          class="flex items-center justify-between px-5 py-2.5 cursor-pointer hover:bg-indigo-900 transition-colors"
        >
          <div class="flex items-center gap-3">
            <ChevronUp class="w-5 h-5 text-indigo-400 transition-transform" :class="barExpanded ? 'rotate-180' : ''" />
            <div>
              <p class="text-[10px] font-black uppercase tracking-widest text-indigo-400">Grand Total Preview</p>
              <p class="text-[10px] text-slate-300 font-medium">
                {{ mode === 'SIMPLE' ? `${simpleItems.length} items` : `${sections.length} sections / ${sections.reduce((n,s) => n + s.items.length, 0)} items` }}
              </p>
            </div>
          </div>
          <div class="text-right">
            <span class="block text-xl font-black text-white tabular-nums" data-quote-total>{{ vatMoney(withVat(grandTotal)) }}</span>
            <span class="block text-[10px] font-medium text-slate-300 tabular-nums">{{ vatRate === null ? 'before VAT' : `incl. ${vatRate}% VAT ${vatMoney(vatOf(grandTotal))}` }}</span>
            <span v-if="isForeign" class="block text-[10px] font-medium text-slate-300 tabular-nums" data-quote-company-total>Order: {{ currencyStore.formatCurrency(baseTotal, baseCurrency, 2) }} before VAT</span>
          </div>
        </div>

        <!-- Expanded Details -->
        <div v-show="barExpanded" class="px-5 space-y-2 border-t border-indigo-900/50 pt-3">
          <div v-if="mode === 'SECTIONED'" class="space-y-1">
            <div v-for="(s, i) in sections" :key="s._lid" class="flex justify-between text-[11px] text-slate-300">
              <span>{{ s.title || `Section ${i+1}` }}</span>
              <span class="tabular-nums">{{ formatCurrency(sectionTotals[i]) }}</span>
            </div>
          </div>
          <div class="flex justify-between text-xs font-bold text-slate-200 pt-1.5 border-t border-indigo-900/30">
            <span>Subtotal</span>
            <span class="tabular-nums">{{ formatCurrency(subtotal) }}</span>
          </div>
          <div v-if="overallDiscount > 0" class="flex justify-between text-xs text-rose-300 font-bold">
            <span>Global Discount ({{ overallDiscount }}%)</span>
            <span class="tabular-nums">- {{ formatCurrency(discountAmount) }}</span>
          </div>
          <div v-if="vatRate !== null" class="flex justify-between text-xs font-bold text-slate-200">
            <span>VAT {{ vatRate }}%</span>
            <span class="tabular-nums">{{ vatMoney(vatOf(grandTotal)) }}</span>
          </div>
          <div class="flex justify-between text-base font-black text-white pt-1.5 border-t border-indigo-900">
            <span>{{ vatRate === null ? 'TOTAL BEFORE VAT' : 'GRAND TOTAL' }}</span>
            <span class="tabular-nums">{{ vatMoney(withVat(grandTotal)) }}</span>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex-1 flex items-center gap-6">
        <div class="flex items-center gap-3">
          <label class="text-[10px] font-black uppercase tracking-widest text-crm-muted">Global Disc.</label>
          <div class="flex items-center gap-2 bg-white border border-crm-border rounded-lg px-2 py-1 shadow-sm focus-within:ring-2 focus-within:ring-indigo-100 focus-within:border-crm-accent group transition-all">
            <input type="number" v-model.number="overallDiscount" min="0" max="100" step="0.5" class="w-12 text-sm font-black text-rose-500 border-0 focus:ring-0 p-0 text-center" />
            <span class="text-xs font-black text-crm-muted">%</span>
          </div>
        </div>
        <div v-if="overallDiscount > 20" class="flex items-center gap-2 px-3 py-1.5 bg-rose-50 border border-rose-100 rounded-lg animate-pulse">
          <AlertTriangle class="w-4 h-4 text-rose-500" />
          <span class="text-[10px] font-black text-rose-600 uppercase tracking-tight">Requires Manager Approval</span>
        </div>
      </div>

      <div class="flex items-center gap-3">
        <button class="px-5 py-2 text-sm font-bold text-crm-muted hover:text-crm-text transition-colors" @click="$emit('update:modelValue', false)">Cancel</button>
        <UiButton
          size="md"
          variant="secondary"
          :disabled="saving"
          @click="save"
        >
           {{ quoteId ? 'Update Draft' : 'Save as Draft' }}
        </UiButton>
        <UiButton
          size="md"
          class="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200"
          :disabled="saving || (mode === 'SIMPLE' && simpleItems.length === 0) || (mode === 'SECTIONED' && sections.length === 0)"
          @click="save"
        >
           <RefreshCw v-if="saving" class="w-4 h-4 animate-spin mr-2" />
           {{ quoteId ? 'Save Changes' : 'Create Quote' }}
        </UiButton>
      </div>
    </template>
  </UiModal>

  <QuotesQuoteColumnSettingsModal v-model="showColumnSettings" />
  <LeadsLeadFormModal
    v-model="showQuickLeadModal"
    :initial-name="quickCreateSeed"
    @saved="onQuickLeadSaved"
  />
  <DealsDealFormModal
    v-model="showQuickDealModal"
    :initial-title="quickCreateSeed"
    @saved="onQuickDealSaved"
  />
  <CustomersCustomerFormModal
    v-model="showQuickCustomerModal"
    :initial-name="quickCreateSeed"
    @saved="onQuickCustomerSaved"
  />
  <!-- Lead -> Deal Details Popup before Saving Quote -->
  <UiModal
    v-model="showLeadDealConfirmModal"
    title="Create Deal for Lead"
    size="md"
  >
    <form @submit.prevent="confirmLeadDealAndSave" class="space-y-4">
      <p class="text-xs text-crm-text-secondary bg-indigo-50/70 border border-indigo-100 rounded-xl px-3.5 py-2.5">
        A Deal will be created automatically in the background for this Lead before saving your quotation.
      </p>

      <UiInput
        v-model="leadDealForm.title"
        label="Deal Title"
        placeholder="e.g. Server Upgrade - Deal"
        required
        :disabled="savingLeadDeal"
      />

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-xs font-bold text-crm-text mb-1.5">
            Expected Close Date <span class="text-rose-500">*</span>
          </label>
          <input
            v-model="leadDealForm.expectedCloseDate"
            type="date"
            required
            max="2099-12-31"
            :disabled="savingLeadDeal"
            class="w-full bg-white border border-crm-border rounded-xl px-3 py-2 text-sm text-crm-text focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
            data-lead-deal-expected-date
          />
        </div>

        <UiSelect
          v-model="leadDealForm.stageId"
          label="Pipeline Stage"
          :options="dealStageOptions"
          :disabled="savingLeadDeal"
        />
      </div>

      <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-crm-raised/60 border border-crm-border text-xs">
        <span class="font-semibold text-crm-muted">Deal Value (quote total before VAT)</span>
        <span class="font-black text-crm-text">{{ currencyStore.formatCurrency(baseTotal, baseCurrency) }}</span>
      </div>

      <p v-if="leadDealError" class="text-xs text-rose-600 font-medium bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
        {{ leadDealError }}
      </p>

      <div class="flex justify-end gap-2 pt-3 border-t border-crm-border">
        <UiButton type="button" variant="secondary" :disabled="savingLeadDeal" @click="showLeadDealConfirmModal = false">
          Cancel
        </UiButton>
        <UiButton type="submit" :loading="savingLeadDeal" data-lead-deal-confirm-btn>
          Create Deal &amp; Save Quote
        </UiButton>
      </div>
    </form>
  </UiModal>

  <QuotesSupplierCostMapModal
    v-model="showCostMapModal"
    :item="costMapItem"
    :currency="baseCurrency"
    @save="onCostMapSaved"
  />
</template>

<script setup>
const currencyStore = useCurrencyStore();
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch, provide } from 'vue';
import { 
  Briefcase, Plus, RefreshCw, AlertTriangle, 
  Calendar, ChevronUp, ChevronDown, BriefcaseBusiness, Search, X, Check, Settings
} from 'lucide-vue-next';
import { useQuotesStore, newLid } from '@/stores/quotes.store';
import { currencyDecimals, roundTo } from '@/stores/currency.store';

const props = defineProps({
  modelValue: Boolean,
  dealId: { type: String, default: null },
  quoteId: { type: String, default: null },
  deal: { type: Object, default: () => ({}) },
  // Prefill a quotation without a deal (e.g. from a customer page or a contract renewal).
  customerId: { type: String, default: null },
  leadId: { type: String, default: null },
  targetLabel: { type: String, default: '' }
});

const emit = defineEmits(['close', 'saved', 'update:modelValue']);

const quotesStore = useQuotesStore();
const productsStore = useProductsStore();
const dealsStore = useDealsStore();
const toast = useToast();

const selectedDealId = ref(props.dealId || props.deal?.id || '');
const openDeals = computed(() => dealsStore.deals || []);
const targetKind = ref(props.dealId || props.deal?.id ? 'DEAL' : props.leadId ? 'LEAD' : 'CUSTOMER');
const selectedTargetId = ref(props.customerId || props.leadId || '');
const targetQuery = ref(props.targetLabel || '');
const selectedOption = ref(props.customerId || props.leadId
  ? {
      kind: props.leadId ? 'LEAD' : 'CUSTOMER',
      tagLabel: props.leadId ? 'Lead' : 'Customer',
      value: props.customerId || props.leadId,
      label: props.targetLabel || 'Selected',
      raw: null
    }
  : null);
const customerPool = ref([]);
const leadPool = ref([]);
const targetDropdownOpen = ref(false);
const targetLoading = ref(false);
const targetDropdownRef = ref(null);
const prefilledTarget = ref(null);
const fixedTarget = computed(() => !!(props.dealId || props.deal?.id || props.quoteId));
const api = useApi();
let targetTimer;

const activeTargetId = computed(() => targetKind.value === 'DEAL' ? selectedDealId.value : selectedTargetId.value);

function tagClass(kind) {
  if (kind === 'DEAL') return 'bg-indigo-100 text-indigo-700';
  if (kind === 'LEAD') return 'bg-amber-100 text-amber-700';
  return 'bg-emerald-100 text-emerald-700';
}

function mapDealOption(d) {
  const company = d.lead?.company || `${d.lead?.firstName || ''} ${d.lead?.lastName || ''}`.trim() || 'No Company';
  const label = `${d.title} (${company})`;
  return { kind: 'DEAL', tagLabel: 'Deal', value: d.id, label, searchText: `${label} ${d.lead?.phone || ''} ${d.lead?.email || ''}`, raw: d };
}

function mapCustomerOption(c) {
  const primary = c.company || c.name;
  const sub = c.company && c.name && c.name.toLowerCase() !== c.company.toLowerCase() ? c.name : '';
  const label = [primary, sub, c.phone].filter(Boolean).join(' · ');
  return { kind: 'CUSTOMER', tagLabel: 'Customer', value: c.id, label, searchText: [c.company, c.name, c.phone, c.email].filter(Boolean).join(' '), raw: c };
}

function mapLeadOption(l) {
  const person = [l.firstName, l.lastName].filter(Boolean).join(' ').trim();
  const primary = l.company || person;
  const sub = [l.subject, l.company && person && person.toLowerCase() !== l.company.toLowerCase() ? person : ''].filter(Boolean).join(' · ');
  const label = [primary, sub, l.phone].filter(Boolean).join(' · ');
  return { kind: 'LEAD', tagLabel: 'Lead', value: l.id, label, searchText: [l.company, l.subject, person, l.phone, l.email].filter(Boolean).join(' '), raw: l };
}

const dealOptions = computed(() => openDeals.value.map(mapDealOption));

const showQuickLeadModal = ref(false);
const showQuickDealModal = ref(false);
const showQuickCustomerModal = ref(false);
const quickCreateSeed = ref('');

const showLeadDealConfirmModal = ref(false);
const savingLeadDeal = ref(false);
const leadDealError = ref('');
const leadDealForm = reactive({ title: '', expectedCloseDate: '', stageId: '' });
const dealStageOptions = computed(() => (dealsStore.stages || []).map(s => ({ label: `${s.name} (${s.probability}%)`, value: s.id })));

const hasUnmatchedTypedQuery = computed(() => {
  const q = targetQuery.value.trim();
  return Boolean(q) && !(selectedOption.value && q === selectedOption.value.label);
});

const seedSuffix = computed(() => {
  const q = (selectedOption.value && targetQuery.value === selectedOption.value.label) ? '' : targetQuery.value.trim();
  return q ? ` "${q.slice(0, 18)}${q.length > 18 ? '…' : ''}"` : '';
});

function openQuickCreate(kind) {
  const raw = targetQuery.value.trim();
  quickCreateSeed.value = (selectedOption.value && raw === selectedOption.value.label) ? '' : raw;
  targetDropdownOpen.value = false;
  if (kind === 'DEAL') showQuickDealModal.value = true;
  else if (kind === 'CUSTOMER') showQuickCustomerModal.value = true;
  else showQuickLeadModal.value = true;
}

async function onQuickLeadSaved(saved) {
  if (!saved?.id) {
    await loadTargetPool(quickCreateSeed.value);
    return;
  }
  const opt = mapLeadOption(saved);
  leadPool.value = [opt, ...leadPool.value.filter(o => o.value !== opt.value)];
  chooseTarget(opt);
}

async function onQuickCustomerSaved(saved) {
  if (!saved?.id) {
    await loadTargetPool(quickCreateSeed.value);
    return;
  }
  const opt = mapCustomerOption(saved);
  customerPool.value = [opt, ...customerPool.value.filter(o => o.value !== opt.value)];
  chooseTarget(opt);
}

async function onQuickDealSaved(saved) {
  if (!saved?.id) {
    await dealsStore.fetchDeals({ limit: 100 });
    return;
  }
  let fullDeal = saved;
  if (!fullDeal.lead) {
    try { fullDeal = await api.get(`/deals/${saved.id}`); } catch { /* keep saved */ }
  }
  if (!dealsStore.deals.some(d => d.id === fullDeal.id)) {
    dealsStore.deals.unshift(fullDeal);
  }
  const opt = mapDealOption(fullDeal);
  chooseTarget(opt);
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[a.length][b.length];
}

function matchScore(haystack, needle) {
  const h = (haystack || '').toLowerCase();
  const q = needle.toLowerCase().trim();
  if (!q) return 0;
  if (h.includes(q)) return 0;
  const digitsH = h.replace(/\D/g, '');
  const digitsQ = q.replace(/\D/g, '');
  if (digitsQ.length >= 3 && digitsH.includes(digitsQ)) return 0;
  const words = h.split(/[\s·(),\-_/]+/).filter(Boolean);
  const qTokens = q.split(/\s+/).filter(Boolean);
  let matchedAll = true;
  for (const qt of qTokens) {
    const tokenOk = words.some(w => {
      if (w.startsWith(qt) || w.includes(qt)) return true;
      const maxEdits = qt.length >= 5 ? 2 : qt.length >= 3 ? 1 : 0;
      if (maxEdits === 0) return false;
      const prefix = w.slice(0, qt.length + maxEdits);
      return editDistance(qt, w) <= maxEdits || editDistance(qt, prefix) <= maxEdits;
    });
    if (!tokenOk) { matchedAll = false; break; }
  }
  if (matchedAll) return 1;
  // Subsequence fallback (characters appear in order)
  let qi = 0;
  for (let i = 0; i < h.length && qi < q.length; i++) {
    if (h[i] === q[qi]) qi++;
  }
  return qi === q.length ? 2 : -1;
}

const currentPool = computed(() => {
  const openLeadIdsWithDeal = new Set(
    openDeals.value.filter(d => d.status === 'OPEN' && d.leadId).map(d => d.leadId)
  );
  const customerOriginLeadIds = new Set(
    customerPool.value.map(c => c.raw?.leadId).filter(Boolean)
  );
  const filteredLeads = leadPool.value.filter(opt => {
    if (openLeadIdsWithDeal.has(opt.value)) return false;
    if (customerOriginLeadIds.has(opt.value)) return false;
    if (opt.raw?.convertedAt) return false;
    return true;
  });
  return [...customerPool.value, ...dealOptions.value, ...filteredLeads];
});

const filteredTargetOptions = computed(() => {
  const pool = currentPool.value;
  const rawQuery = targetQuery.value.trim();
  const q = selectedOption.value && rawQuery === selectedOption.value.label ? '' : rawQuery;
  if (!q) return pool;
  return pool
    .map(opt => ({ opt, score: matchScore(opt.searchText || opt.label, q) }))
    .filter(x => x.score >= 0)
    .sort((a, b) => a.score - b.score)
    .map(x => x.opt);
});

function mergeOptions(existing, fetched) {
  const ids = new Set(existing.map(o => o.value));
  const out = [...existing];
  for (const item of fetched) {
    if (!ids.has(item.value)) out.push(item);
  }
  return out;
}

async function loadTargetPool(search = '') {
  const q = { search: search || undefined, limit: 100 };
  const list = r => Array.isArray(r) ? r : (r?.items || r?.data || []);
  targetLoading.value = customerPool.value.length === 0 && leadPool.value.length === 0 && dealOptions.value.length === 0;
  try {
    const [custRes, leadRes] = await Promise.allSettled([
      api.get('/customers', q),
      api.get('/leads', q)
    ]);
    if (custRes.status === 'fulfilled') {
      const fetchedCust = list(custRes.value).map(mapCustomerOption);
      customerPool.value = search ? mergeOptions(customerPool.value, fetchedCust) : fetchedCust;
    }
    if (leadRes.status === 'fulfilled') {
      const fetchedLeads = list(leadRes.value).map(mapLeadOption);
      leadPool.value = search ? mergeOptions(leadPool.value, fetchedLeads) : fetchedLeads;
    }
  } finally {
    targetLoading.value = false;
  }
}

function openTargetDropdown() {
  targetDropdownOpen.value = true;
  if (!customerPool.value.length && !leadPool.value.length) loadTargetPool();
}

function toggleTargetDropdown() {
  if (targetDropdownOpen.value) targetDropdownOpen.value = false;
  else openTargetDropdown();
}

function onTargetInput() {
  targetDropdownOpen.value = true;
  if (selectedOption.value && targetQuery.value !== selectedOption.value.label) {
    selectedOption.value = null;
    selectedDealId.value = '';
    selectedTargetId.value = '';
  }
  clearTimeout(targetTimer);
  const q = targetQuery.value.trim();
  if (q) {
    targetTimer = setTimeout(() => loadTargetPool(q), 200);
  }
}

function chooseTarget(opt) {
  selectedOption.value = opt;
  targetKind.value = opt.kind;
  targetQuery.value = opt.label;
  if (opt.kind === 'DEAL') {
    selectedDealId.value = opt.value;
    selectedTargetId.value = '';
  } else {
    selectedTargetId.value = opt.value;
    selectedDealId.value = '';
  }
  targetDropdownOpen.value = false;
}

function selectFirstTarget() {
  if (targetDropdownOpen.value && filteredTargetOptions.value.length) {
    chooseTarget(filteredTargetOptions.value[0]);
  }
}

function clearTargetSelection() {
  selectedOption.value = null;
  targetQuery.value = '';
  selectedDealId.value = '';
  selectedTargetId.value = '';
  openTargetDropdown();
}

function handleTargetClickOutside(e) {
  if (targetDropdownRef.value && !targetDropdownRef.value.contains(e.target)) {
    targetDropdownOpen.value = false;
  }
}

function formatRecipient(primary, fallback) {
  if (!primary && !fallback) return null;
  const p = primary || {};
  const f = fallback || {};
  const personName = obj => obj.name || [obj.firstName, obj.lastName].filter(Boolean).join(' ').trim();
  const name = p.company || personName(p) || f.company || personName(f) || 'Unnamed';
  const contactPerson = personName(p) || personName(f);
  const contact = [
    contactPerson && contactPerson.toLowerCase() !== name.toLowerCase() ? contactPerson : '',
    p.phone || f.phone || '',
    p.email || f.email || ''
  ].filter(Boolean).join(' · ');
  const rawAddr = (p.shippingAddress || p.address || f.shippingAddress || f.address || '').trim();
  const addrParts = rawAddr ? [rawAddr] : [];
  const lowerAddr = rawAddr.toLowerCase();
  const city = (p.city || f.city || '').trim();
  const country = (p.country || f.country || '').trim();
  if (city && !lowerAddr.includes(city.toLowerCase())) addrParts.push(city);
  if (country && !lowerAddr.includes(country.toLowerCase())) addrParts.push(country);
  const address = addrParts.join(', ');
  return { name, contact, address };
}

const chosenDeal = computed(() => props.deal?.id
  ? props.deal
  : (openDeals.value.find(item => item.id === selectedDealId.value)
    || (selectedOption.value?.kind === 'DEAL' && selectedOption.value?.value === selectedDealId.value ? selectedOption.value?.raw : null)));
const chosenRecord = computed(() => {
  if (props.dealId || props.deal?.id || targetKind.value === 'DEAL') return chosenDeal.value;
  const poolHit = targetKind.value === 'CUSTOMER'
    ? customerPool.value.find(o => o.value === selectedTargetId.value)?.raw
    : leadPool.value.find(o => o.value === selectedTargetId.value)?.raw;
  return selectedOption.value?.raw || poolHit || prefilledTarget.value;
});

const quoteTo = computed(() => {
  if (props.quoteId) {
    const q = quotesStore.currentQuote;
    return q ? formatRecipient(q.lead?.customer || q.lead, q.lead) : null;
  }
  if (props.dealId || props.deal?.id || targetKind.value === 'DEAL') {
    const d = chosenDeal.value;
    if (!d) return null;
    return formatRecipient(d.lead?.customer || d.lead?.linkedCustomer || d.lead, d.lead);
  }
  const hit = chosenRecord.value;
  if (!hit) return props.targetLabel ? { name: props.targetLabel, contact: '', address: '' } : null;
  return targetKind.value === 'CUSTOMER'
    ? formatRecipient(hit, hit.lead)
    : formatRecipient(hit, hit.customer);
});

// REACTIVE STATE
const assignees = useAssignees();
let ownerTurn = 0;
const assignedToId = ref(''); // new quotations only; '' = the customer's owner
const usual = ref(null);
watch(() => [targetKind.value, selectedTargetId.value, selectedDealId.value, props.dealId, props.deal?.id], async () => {
  usual.value = null;
  const dealId = props.dealId || props.deal?.id || (targetKind.value === 'DEAL' ? selectedDealId.value : '');
  const key = dealId ? { dealId } : !selectedTargetId.value ? null : targetKind.value === 'CUSTOMER' ? { customerId: selectedTargetId.value } : { leadId: selectedTargetId.value };
  if (props.quoteId || !key || !assignees.isManager.value) return;
  const turn = ++ownerTurn;
  const owner = await api.get('/quotes/default-owner', key).catch(() => null);
  if (turn === ownerTurn) usual.value = owner;
}, { immediate: true });
onMounted(() => { if (!props.quoteId && assignees.isManager.value) assignees.load(); });
const mode = ref('SIMPLE');
const pendingMode = ref(null);
const showConvertToast = ref(false);
const convertToastTitle = ref('');
const convertToastBody = ref('');
const overallDiscount = ref(0);
const quoteNumber = ref('');
const quoteDate = ref('');
const validUntil = ref('');
const notes = ref('');
const defaultTermsConfig = () => ({
  paymentTerms: { enabled: false, value: '' },
  deliveryMethod: { enabled: false, value: '' },
  deliveryPeriod: { enabled: false, value: '' },
  warranty: { enabled: false, value: '' }
});
const termsConfig = ref(defaultTermsConfig());
const paymentTermsList = ref([]);
const addingPaymentTerm = ref(false);
const newPaymentTerm = ref('');
const paymentTermOptions = computed(() => {
  const cur = termsConfig.value.paymentTerms.value;
  return cur && !paymentTermsList.value.includes(cur) ? [cur, ...paymentTermsList.value] : paymentTermsList.value;
});
async function createInlinePaymentTerm() {
  const name = newPaymentTerm.value.trim();
  if (!name) return;
  try {
    paymentTermsList.value = await api.post('/payment-terms', { name });
    termsConfig.value.paymentTerms.value = name;
    newPaymentTerm.value = '';
    addingPaymentTerm.value = false;
  } catch (err) { toast.showError(err.data?.message || 'Could not add payment term'); }
}
const saving = ref(false);
const showColumnSettings = ref(false);
const showCostMapModal = ref(false);
const costMapItem = ref(null);
let costMapApplyFn = null;
function openUnitCostMapper(item, applyFn) {
  costMapItem.value = item;
  costMapApplyFn = applyFn;
  showCostMapModal.value = true;
}
function onCostMapSaved(mapped) {
  if (typeof costMapApplyFn === 'function') {
    costMapApplyFn(mapped);
  }
}
provide('openUnitCostMapper', openUnitCostMapper);
const barExpanded = ref(false);
const simpleItems = ref([]);
const sections = ref([]);

// Costs and the sales order are in the base currency of the branch the quotation will belong to: that of its deal, customer or lead.
const savedBranchId = ref(''); // of the quotation being edited
const targetBranchId = computed(() => savedBranchId.value || chosenRecord.value?.branchId || '');
const baseCurrency = computed(() => currencyStore.codeFor(targetBranchId.value));
// The currency the customer is quoted in. Prices on this form are in it.
const chosenCurrency = ref(''); // '' = base currency
const savedRate = ref(null); // the draft's own rate, used only if the currency is no longer in Settings
const quoteCurrency = computed(() => chosenCurrency.value || baseCurrency.value);
const isForeign = computed(() => quoteCurrency.value !== baseCurrency.value);
// Base currency for one unit, as the server works it out.
const rateOf = code => code === baseCurrency.value ? 1
  : roundTo(currencyStore.rateOf(code) / (currencyStore.rateOf(baseCurrency.value) || Infinity), 8) || (savedRate.value?.code === code ? savedRate.value.rate : 0);
const rate = computed(() => rateOf(quoteCurrency.value) || 1);
const decimals = computed(() => currencyDecimals(quoteCurrency.value));
const currencyOptions = computed(() => [...new Set([baseCurrency.value, ...currencyStore.currencies.map(c => c.code), quoteCurrency.value])]
  .filter(code => rateOf(code)).map(code => ({ label: code, value: code })));

// Prices already entered are converted, so the quotation keeps its value.
function changeCurrency(code) {
  if (!code || code === quoteCurrency.value) return;
  const from = rate.value;
  chosenCurrency.value = code === baseCurrency.value ? '' : code;
  repriceFrom(from);
}

// from: base currency for one unit of the currency the prices were in. moveCost: when the base currency itself changed.
function repriceFrom(from, moveCost = null) {
  const converted = (record, key) => {
    const shown = Number(record[key]) || 0;
    // Start from the exact earlier price while it is unedited, so switching back and forth does not drift.
    const price = !moveCost && record._base?.shown === shown ? record._base.price : shown * from;
    const value = roundTo(price / rate.value, decimals.value);
    return { ...record, [key]: value, _base: { price, shown: value }, ...(moveCost && 'unitCost' in record ? { unitCost: moveCost(record.unitCost) } : {}) };
  };
  simpleItems.value = simpleItems.value.map(it => converted(it, 'unitPrice'));
  sections.value = sections.value.map(s => ({ ...converted(s, 'groupPrice'), _lid: newLid(), items: s.items.map(it => converted(it, 'unitPrice')) }));
}

// Choosing a customer of a branch with another currency: what is already entered is converted to it.
watch(targetBranchId, (id, oldId) => {
  const to = currencyStore.codeFor(id), was = currencyStore.codeFor(oldId);
  if (to === was || props.quoteId) return;
  const shown = chosenCurrency.value || was;
  if (chosenCurrency.value === to) chosenCurrency.value = '';
  repriceFrom(currencyStore.convert(1, shown, to), cost => roundTo(currencyStore.convert(cost, was, to), currencyDecimals(to)));
});

const mapLoadedCostMeta = (it) => ({
  costSource: it.costSource || null,
  supplierId: it.supplierId || null,
  supplierName: it.costSource === 'MANAGER' ? 'Provided by Manager' : (it.supplier?.name || null),
  supplierQuoteDate: it.supplierQuoteDate ? String(it.supplierQuoteDate).slice(0, 10) : null,
  supplierQuoteRef: it.supplierQuoteRef || null,
  supplierQuoteNotes: it.supplierQuoteNotes || null
});

const serializeCostMeta = (it) => ({
  costSource: it.costSource || undefined,
  supplierId: it.supplierId || undefined,
  supplierQuoteDate: it.supplierQuoteDate || undefined,
  supplierQuoteRef: it.supplierQuoteRef || undefined,
  supplierQuoteNotes: it.supplierQuoteNotes || undefined
});

// ON MOUNTED
onMounted(async () => {
  document.addEventListener('click', handleTargetClickOutside);
  quotesStore.fetchBuilderSettings();
  const ratesLoaded = currencyStore.fetchCurrencies(); // an admin may have changed a rate
  productsStore.fetchProducts({ limit: 100 }); // Fetch master products
  api.get('/payment-terms').then(list => { if (Array.isArray(list)) paymentTermsList.value = list; }).catch(() => {});
  if (!props.dealId) {
    await dealsStore.fetchDeals({ limit: 100 });
  }
  if (!dealsStore.stages?.length) {
    dealsStore.fetchStages();
  }
  if (!fixedTarget.value && !props.customerId && !props.leadId) {
    loadTargetPool();
  }
  if (!props.quoteId && !props.dealId && (props.customerId || props.leadId)) {
    try {
      prefilledTarget.value = await api.get(props.customerId ? `/customers/${props.customerId}` : `/leads/${props.leadId}`);
      if (prefilledTarget.value && !targetQuery.value) {
        const opt = props.customerId ? mapCustomerOption(prefilledTarget.value) : mapLeadOption(prefilledTarget.value);
        selectedOption.value = opt;
        targetQuery.value = opt.label;
      }
    } catch { /* fallback to targetLabel */ }
  }
  if (props.quoteId) {

    await Promise.all([quotesStore.fetchQuoteById(props.quoteId), ratesLoaded]);
    const quote = quotesStore.currentQuote;
    if (quote) {
      savedBranchId.value = quote.branchId || '';
      chosenCurrency.value = quote.currency || '';
      savedRate.value = quote.currency ? { code: quote.currency, rate: Number(quote.exchangeRate) } : null;
      const priceOf = it => (quote.currency ? Number(it.currencyUnitPrice) : it.unitPrice);
      if (quote.mode === 'SIMPLE') {
        mode.value = 'SIMPLE';
        simpleItems.value = (quote.items || []).map(it => ({
          _lid: newLid(),
          id: it.id,
          product: it.productName,
          desc: it.description || '',
          qty: it.quantity,
          unitCost: it.unitCost,
          unitPrice: priceOf(it),
          disc: it.discountPercent,
          ...mapLoadedCostMeta(it)
        }));
      } else if (quote.mode === 'SECTIONED') {
        mode.value = 'SECTIONED';
        sections.value = (quote.sections || []).map(s => ({
          _lid: newLid(),
          id: s.id,
          title: s.title,
          pricingMode: s.pricingMode,
          groupPrice: Number(quote.currency ? s.currencyGroupPrice : s.groupPrice) || 0,
          showSubtotal: s.showSubtotal,
          collapsed: false,
          items: (s.items || []).map(it => ({
            _lid: newLid(),
            id: it.id,
            product: it.productName,
            desc: it.description || '',
            qty: it.quantity || 1,
            unitCost: it.unitCost || 0,
            unitPrice: priceOf(it) || 0,
            disc: it.discountPercent || 0,
            ...mapLoadedCostMeta(it)
          }))
        }));
      }
      overallDiscount.value = Number(quote.globalDiscount) || 0;
      quoteNumber.value = quote.quoteNumber || '';
      quoteDate.value = quote.createdAt ? quote.createdAt.slice(0, 10) : '';
      validUntil.value = quote.validUntil ? quote.validUntil.slice(0, 10) : '';
      notes.value = quote.notes || '';
      const tc = quote.termsConfig && typeof quote.termsConfig === 'object' ? quote.termsConfig : {};
      termsConfig.value = {
        paymentTerms: { enabled: Boolean(tc.paymentTerms?.enabled), value: tc.paymentTerms?.value || '' },
        deliveryMethod: { enabled: Boolean(tc.deliveryMethod?.enabled), value: tc.deliveryMethod?.value || '' },
        deliveryPeriod: { enabled: Boolean(tc.deliveryPeriod?.enabled), value: tc.deliveryPeriod?.value || '' },
        warranty: { enabled: Boolean(tc.warranty?.enabled), value: tc.warranty?.value || '' }
      };
    }
  } else {
    mode.value = 'SIMPLE';
    simpleItems.value = [];
    termsConfig.value = defaultTermsConfig();
    quoteDate.value = new Date().toISOString().split('T')[0];
    validUntil.value = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    try {
      const next = await api.get('/quotes/next-number');
      quoteNumber.value = next?.quoteNumber || '';
    } catch { /* auto-generated on save */ }
  }
});

// MODE SWITCH HANDLER
function requestModeSwitch(targetMode) {
  if (targetMode === mode.value) return;
  pendingMode.value = targetMode;

  if (targetMode === 'SECTIONED') {
    if (simpleItems.value.length === 0) {
      confirmConvert();
      return;
    }
    convertToastTitle.value = 'Convert to Sectioned?';
    convertToastBody.value = `Your ${simpleItems.value.length} item(s) will move into "Section 1". You can rename it and add more sections.`;
  }

  if (targetMode === 'SIMPLE') {
    if (sections.value.length === 0) {
      confirmConvert();
      return;
    }
    const groupCount = sections.value.filter(s => s.pricingMode === 'GROUP_PRICE').length;
    const totalItems = sections.value.reduce((n, s) => n + s.items.length, 0);
    convertToastTitle.value = 'Convert to Simple List?';
    if (groupCount > 0) {
      convertToastBody.value = `${groupCount} section(s) use Group Pricing and will become single line items. All ${totalItems} items will merge into a flat list.`;
    } else {
      convertToastBody.value = `All items from ${sections.value.length} section(s) will merge into a flat list. Section titles will be removed.`;
    }
  }

  showConvertToast.value = true;
}

function cancelConvert() {
  pendingMode.value = null;
  showConvertToast.value = false;
}

function confirmConvert() {
  showConvertToast.value = false;
  const target = pendingMode.value;
  pendingMode.value = null;
  if (!target) return;

  if (target === 'SECTIONED') {
    if (simpleItems.value.length > 0) {
      sections.value = [{
        _lid: newLid(),
        title: 'Section 1',
        pricingMode: 'PER_ITEM',
        groupPrice: 0,
        showSubtotal: true,
        collapsed: false,
        items: simpleItems.value.map(it => ({ ...it, _lid: newLid() }))
      }];
      simpleItems.value = [];
    } else {
      sections.value = [emptySection('Section 1')];
    }
  }

  if (target === 'SIMPLE') {
    const flat = [];
    sections.value.forEach(s => {
      if (s.pricingMode === 'PER_ITEM') {
        s.items.forEach(it => flat.push({ ...it, _lid: newLid() }));
      } else {
        const scopeNames = s.items.map(it => it.product).filter(Boolean).join(', ');
        flat.push({
          _lid: newLid(),
          product: s.title || 'Group Service',
          desc: scopeNames || '',
          qty: 1,
          unitCost: 0,
          unitPrice: s.groupPrice || 0,
          disc: 0
        });
      }
    });
    simpleItems.value = flat;
    sections.value = [];
  }

  mode.value = target;
}

function emptySection(title) {
  return {
    _lid: newLid(),
    title,
    pricingMode: 'PER_ITEM',
    groupPrice: 0,
    showSubtotal: true,
    collapsed: false,
    items: []
  };
}

// SECTION MANAGEMENT
function addSection() {
  sections.value.push(emptySection(''));
  nextTick(() => {
    const inputs = document.querySelectorAll('.section-title-input');
    if (inputs.length > 0) inputs[inputs.length - 1].focus();
  });
}

function deleteSection(idx) {
  if (sections.value[idx].items.length > 0) {
    if (!confirm('This section has items. Delete anyway?')) return;
  }
  sections.value.splice(idx, 1);
}

function duplicateSection(idx) {
  const original = sections.value[idx];
  const clone = JSON.parse(JSON.stringify(original));
  clone._lid = newLid();
  clone.id = undefined;
  clone.title = (clone.title || 'Section') + ' (Copy)';
  clone.items.forEach(it => {
    it._lid = newLid();
    it.id = undefined;
  });
  sections.value.splice(idx + 1, 0, clone);
}

function moveSection(idx, direction) {
  const newIdx = idx + direction;
  if (newIdx < 0 || newIdx >= sections.value.length) return;
  const [moved] = sections.value.splice(idx, 1);
  sections.value.splice(newIdx, 0, moved);
}

function updateSection(idx, updatedSection) {
  sections.value[idx] = updatedSection;
}

// SAVE METHOD
async function save() {
  saving.value = true;
  let payload = {};

  if (mode.value === 'SIMPLE') {
    const validItems = simpleItems.value.filter(it => it.product && it.product.trim() !== '');
    if (validItems.length === 0) {
      toast.showError('Please add at least one valid item with a product name.');
      saving.value = false;
      return;
    }

    payload = {
      mode: 'SIMPLE',
      currency: quoteCurrency.value,
      globalDiscount: overallDiscount.value || 0,
      quoteDate: quoteDate.value || undefined,
      validUntil: validUntil.value || null,
      notes: notes.value,
      termsConfig: termsConfig.value,
      items: validItems.map((it, i) => ({
        id: it.id || undefined,
        productName: it.product,
        description: it.desc,
        quantity: it.qty,
        unitCost: it.unitCost,
        unitPrice: it.unitPrice,
        discountPercent: it.disc,
        order: i,
        ...serializeCostMeta(it)
      }))
    };
  } else {
    payload = {
      mode: 'SECTIONED',
      currency: quoteCurrency.value,
      globalDiscount: overallDiscount.value || 0,
      quoteDate: quoteDate.value || undefined,
      validUntil: validUntil.value || null,
      notes: notes.value,
      termsConfig: termsConfig.value,
      sections: sections.value.map((s, si) => ({
        id: s.id || undefined,
        title: s.title,
        order: si,
        pricingMode: s.pricingMode,
        groupPrice: s.pricingMode === 'GROUP_PRICE' ? s.groupPrice : null,
        showSubtotal: s.showSubtotal,
        items: s.items.filter(it => it.product && it.product.trim() !== '').map((it, ii) => ({
          id: it.id || undefined,
          productName: it.product,
          description: it.desc || '',
          quantity: it.qty || null,
          unitCost: it.unitCost || null,
          unitPrice: it.unitPrice || null,
          discountPercent: it.disc || null,
          order: ii,
          ...serializeCostMeta(it)
        }))
      }))
    };
  }

  if (!props.quoteId && assignees.isManager.value) payload.assignedToId = assigneeValue(assignedToId.value);

  try {
    let result;
    const targetDealId = props.dealId || props.deal?.id || (targetKind.value === 'DEAL' ? selectedDealId.value : '');
    if (props.quoteId) {
      result = await quotesStore.updateQuote(props.quoteId, payload);
    } else if (targetDealId) {
      result = await quotesStore.createQuote(targetDealId, payload);
    } else if (selectedTargetId.value && targetKind.value === 'CUSTOMER') {
      result = await quotesStore.createQuoteFor({ customerId: selectedTargetId.value }, payload);
    } else if (selectedTargetId.value && targetKind.value === 'LEAD') {
      const leadRaw = selectedOption.value?.raw || leadPool.value.find(o => o.value === selectedTargetId.value)?.raw || prefilledTarget.value;
      const defaultTitle = leadRaw
        ? `${leadRaw.subject || leadRaw.company || [leadRaw.firstName, leadRaw.lastName].filter(Boolean).join(' ') || 'Lead'} - Deal`
        : 'New Deal';
      const discoveryStage = (dealsStore.stages || []).find(s => s.name?.toLowerCase().includes('discovery')) || dealsStore.stages?.[0];
      leadDealForm.title = defaultTitle;
      leadDealForm.expectedCloseDate = '';
      leadDealForm.stageId = discoveryStage?.id || '';
      leadDealError.value = '';
      saving.value = false;
      showLeadDealConfirmModal.value = true;
      return;
    } else {
      toast.showError('Select a customer, deal, or lead for this quote.');
      saving.value = false;
      return;
    }
    emit('saved', result);
    emit('update:modelValue', false);
  } catch (err) {
    toast.showError('Failed to save quote. Please try again.');
  } finally {
    saving.value = false;
  }
}

async function confirmLeadDealAndSave() {
  leadDealError.value = '';
  if (!leadDealForm.title?.trim()) {
    leadDealError.value = 'Deal title is required.';
    return;
  }
  if (!leadDealForm.expectedCloseDate) {
    leadDealError.value = 'Please select an expected close date.';
    return;
  }

  savingLeadDeal.value = true;
  try {
    const leadId = selectedTargetId.value;
    const stageObj = (dealsStore.stages || []).find(s => s.id === leadDealForm.stageId);
    const dealPayload = {
      title: leadDealForm.title.trim(),
      value: Number(baseTotal.value || 0),
      currency: baseCurrency.value,
      stageId: leadDealForm.stageId || undefined,
      probability: stageObj?.probability ?? 10,
      expectedCloseDate: new Date(leadDealForm.expectedCloseDate).toISOString()
    };

    let createdDeal = null;
    try {
      createdDeal = await api.post(`/convert/lead/${leadId}`, dealPayload);
    } catch (convErr) {
      // If this lead already had a historical closed deal, create a fresh Deal directly
      createdDeal = await dealsStore.createDeal({ ...dealPayload, leadId });
    }

    if (!createdDeal?.id) {
      leadDealError.value = 'Could not create deal for this lead.';
      return;
    }

    if (!dealsStore.deals.some(d => d.id === createdDeal.id)) {
      dealsStore.deals.unshift(createdDeal);
    }
    targetKind.value = 'DEAL';
    selectedDealId.value = createdDeal.id;
    selectedTargetId.value = '';
    showLeadDealConfirmModal.value = false;
    await save();
  } catch (err) {
    leadDealError.value = err?.data?.message || err?.message || 'Failed to create deal for this lead.';
  } finally {
    savingLeadDeal.value = false;
  }
}


// COMPUTED
const sectionTotals = computed(() => {
  return sections.value.map(s => {
    if (s.pricingMode === 'GROUP_PRICE') return s.groupPrice || 0;
    return s.items.reduce((sum, it) => {
      return sum + (it.qty || 1) * (it.unitPrice || 0) * (1 - (it.disc || 0) / 100);
    }, 0);
  });
});

const subtotal = computed(() => {
  if (mode.value === 'SIMPLE') {
    return simpleItems.value.reduce((sum, it) =>
      sum + (it.qty || 1) * (it.unitPrice || 0) * (1 - (it.disc || 0) / 100), 0);
  } else {
    return sectionTotals.value.reduce((s, t) => s + t, 0);
  }
});

// Discounted and rounded line by line, as the saved quotation does.
const cents = v => roundTo(v, decimals.value);
const itemNet = it => cents((it.qty || 1) * (isForeign.value ? cents(it.unitPrice) : it.unitPrice || 0) * (1 - (it.disc || 0) / 100));
const pricedLines = computed(() => mode.value === 'SIMPLE'
  ? simpleItems.value.map(itemNet)
  : sections.value.flatMap(s => s.pricingMode === 'GROUP_PRICE' ? [cents(s.groupPrice)] : s.items.map(itemNet)));
const grandTotal = computed(() => cents(pricedLines.value.reduce((sum, net) => sum + cents(net * (1 - (overallDiscount.value || 0) / 100)), 0)));
// What the sales order will be, converted line by line as the server does.
const baseTotal = computed(() => {
  const cut = v => roundTo(v, currencyDecimals(baseCurrency.value));
  return cut(pricedLines.value.reduce((sum, net) => sum + cut(cut(net * rate.value) * (1 - (overallDiscount.value || 0) / 100)), 0));
});
const discountAmount = computed(() => subtotal.value - grandTotal.value);

const { rate: vatRate, money: baseMoney } = useVat(baseCurrency);
const vatOf = net => cents(Number(net || 0) * (vatRate.value || 0) / 100);
const withVat = net => cents(Number(net || 0) + vatOf(net));
const vatMoney = v => isForeign.value ? currencyStore.formatIn(quoteCurrency.value, v) : baseMoney(v);
const formatCurrency = v => isForeign.value ? currencyStore.formatIn(quoteCurrency.value, v) : currencyStore.formatCurrency(v, baseCurrency.value);
onUnmounted(() => {
  document.removeEventListener('click', handleTargetClickOutside);
  clearTimeout(targetTimer);
});
</script>
