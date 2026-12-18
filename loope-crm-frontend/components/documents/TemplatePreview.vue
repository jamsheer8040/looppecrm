<template>
  <div
    class="mx-auto rounded-md border border-crm-border bg-white overflow-hidden relative shadow-xs select-none pointer-events-none"
    :style="{ width: `${Math.round(160 * sizeScale)}px`, height: `${Math.round(226 * sizeScale)}px` }"
    aria-hidden="true"
  >
    <!-- Real scaled Quotation preview (Standard / Classic / Regular) -->
    <div v-if="documentType === 'quotation'" class="origin-top-left" :style="{ width: '800px', transform: `scale(${0.2 * sizeScale})` }">
      <QuotesQuoteDocumentPreview :doc="effectiveDoc" :template="variant" :logo-url="logoUrl" thumbnail />
    </div>

    <!-- Real scaled miniatures for non-quotation document types in Settings -->
    <div v-else class="origin-top-left w-[800px] min-h-[1131px] bg-white text-[#1c2c35] px-10 py-8 font-[Helvetica,Arial,sans-serif]" :style="{ transform: `scale(${0.2 * sizeScale})` }">
      <div class="flex justify-between items-start gap-6">
        <img :src="logoUrl" alt="" class="max-h-[90px] max-w-[160px] object-contain" />
        <div class="text-right">
          <h2 class="text-3xl font-bold tracking-tight uppercase">{{ otherDocTitle }}</h2>
          <p class="mt-3 text-sm font-bold">{{ issuerProfile.name }}</p>
          <p class="text-xs text-[#7b8a93]">{{ issuerProfile.address }}</p>
        </div>
      </div>
      <div class="h-px bg-[#087f89] mt-5 mb-6"></div>

      <div class="grid grid-cols-2 gap-8 mb-8 text-sm">
        <div>
          <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-2">{{ otherLeftLabel }}</p>
          <p class="font-bold">Acme Logistics LLC</p>
          <p>Al Quoz Industrial Area, Dubai, UAE</p>
          <p>Tel: +971 50 000 0000</p>
        </div>
        <div>
          <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-2">DOCUMENT DETAILS</p>
          <div class="flex justify-between py-0.5"><span class="text-[#7b8a93]">Reference</span><span class="font-bold">{{ otherDocNumber }}</span></div>
          <div class="flex justify-between py-0.5"><span class="text-[#7b8a93]">Date</span><span class="font-bold">29 Nov 2026</span></div>
          <div class="flex justify-between py-0.5"><span class="text-[#7b8a93]">Status</span><span class="font-bold">Active</span></div>
        </div>
      </div>

      <table v-if="documentType === 'purchase_order' || documentType === 'service_report'" class="w-full text-sm mb-8">
        <thead>
          <tr class="bg-[#d6e8f5] text-[11px] font-bold">
            <th class="p-2.5 text-left w-10">#</th>
            <th class="p-2.5 text-left">Description</th>
            <th class="p-2.5 text-right">Qty</th>
            <th class="p-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr class="border-b border-[#dde3e7]"><td class="p-2.5">1</td><td class="p-2.5 font-bold">{{ otherRowTitle }}</td><td class="p-2.5 text-right">2</td><td class="p-2.5 text-right font-bold">2,400.00</td></tr>
          <tr class="border-b border-[#dde3e7]"><td class="p-2.5">2</td><td class="p-2.5 font-bold">Configuration &amp; Testing</td><td class="p-2.5 text-right">1</td><td class="p-2.5 text-right font-bold">850.00</td></tr>
        </tbody>
      </table>

      <div v-else class="grid grid-cols-3 gap-4 mb-8 text-center">
        <div class="bg-[#f2f4f6] p-4"><p class="text-[10px] font-bold text-[#7b8a93]">ALLOWED CALLS</p><p class="text-2xl font-bold mt-1">12</p></div>
        <div class="bg-[#f2f4f6] p-4"><p class="text-[10px] font-bold text-[#7b8a93]">USED</p><p class="text-2xl font-bold mt-1">4</p></div>
        <div class="bg-[#f2f4f6] p-4"><p class="text-[10px] font-bold text-[#7b8a93]">REMAINING</p><p class="text-2xl font-bold text-[#087f89] mt-1">8</p></div>
      </div>

      <div class="grid grid-cols-2 gap-4 mt-10">
        <div class="bg-[#f2f4f6] p-4 text-xs"><p class="text-[10px] font-bold text-[#7b8a93] mb-2">TERMS &amp; NOTES</p><p>Standard service &amp; delivery terms apply per agreement.</p></div>
        <div class="bg-[#f2f4f6] p-4 text-xs"><p class="text-[10px] font-bold text-[#7b8a93] mb-3">AUTHORISED SIGN-OFF</p><div class="border-b border-[#cfd8dd] h-6"></div></div>
      </div>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  variant: { type: String, default: 'standard' },
  documentType: { type: String, default: 'quotation' },
  doc: { type: Object, default: null },
  company: { type: Object, default: null },
  logoUrl: { type: String, default: '/api/company-logo' },
  sizeScale: { type: Number, default: 1 }
});

const issuerProfile = computed(() => ({
  name: props.company?.name || 'Loope Design & Technology',
  address: props.company?.address || 'Dubai, UAE',
  officeAddress: props.company?.officeAddress || props.company?.address || 'Dubai, UAE',
  phone: props.company?.phone || '+971 4 000 0000',
  trn: props.company?.trn || '100236640700003',
  website: props.company?.website || 'www.loope.ae'
}));

const sampleQuoteDoc = computed(() => {
  const issuer = issuerProfile.value;
  const bank = props.company
    ? [['Bank', props.company.bankName], ['Account Name', props.company.bankAccountName], ['Account No', props.company.bankAccountNumber], ['IBAN', props.company.bankIban], ['SWIFT', props.company.bankSwift]].filter(([, v]) => v)
    : [['Bank', 'Emirates NBD'], ['Account Name', issuer.name], ['IBAN', 'AE00 0260 0000 0000 0000']];
  return {
    quoteNumber: 'QT-2026-0001',
    createdAtLong: '29 November 2026',
    validUntilLong: '15 December 2026',
    signatoryName: 'Sales Team',
    issuer,
    customer: {
      name: 'Emirates Horizon Trading LLC',
      address: 'Business Bay, Dubai, UAE',
      lines: ['Emirates Horizon Trading LLC', 'Ahmed Al-Mansoor', 'Business Bay, Dubai, UAE', 'Tel: +971 50 111 2233']
    },
    details: [
      ['Quotation No', 'QT-2026-0001'],
      ['Quotation Date', '29 Nov 2026'],
      ['Valid Until', '15 Dec 2026'],
      ['Payment Terms', 'Net 30'],
      ['Currency', 'AED']
    ],
    currency: 'AED',
    vatRate: props.company?.vatRate ?? 5,
    lines: [
      { sku: 'TZ270-SEC', name: 'SonicWall TZ270 Firewall', description: 'TotalSecure Essential Edition (1 Yr)', quantity: 2, unitPrice: 1850, vatRate: 5, vat: 185, net: 3700, total: 3885 },
      { sku: 'INST-PRO', name: 'On-site Installation', description: 'Rack mount & HA failover setup', quantity: 1, unitPrice: 900, vatRate: 5, vat: 45, net: 900, total: 945 }
    ],
    subtotal: 4600,
    vatTotal: 230,
    total: 4830,
    amountInWords: 'Four Thousand Eight Hundred Thirty Dirhams Only',
    commercialTerms: [['Payment terms', 'Net 30'], ['Warranty', '1 Year Standard']],
    terms: ['Payment terms: Net 30.', 'All prices are in AED and include 5% VAT.'],
    bank
  };
});

const effectiveDoc = computed(() => props.doc || sampleQuoteDoc.value);

const otherDocTitle = computed(() => ({
  purchase_order: 'Purchase Order',
  amc_contract: 'AMC Contract',
  amc_statement: 'AMC Statement',
  service_report: 'Service Report'
}[props.documentType] || 'Document'));

const otherLeftLabel = computed(() => props.documentType === 'purchase_order' ? 'SUPPLIER' : 'CUSTOMER');
const otherDocNumber = computed(() => ({
  purchase_order: 'PO-2026-0001',
  amc_contract: 'AMC-2026-0001',
  amc_statement: 'STMT-2026-01',
  service_report: 'SRV-2026-0001'
}[props.documentType] || 'DOC-0001'));
const otherRowTitle = computed(() => props.documentType === 'service_report' ? 'Replaced SFP+ Transceiver' : 'Network Switch 24-Port');
</script>
