<template>
  <!-- CLASSIC TEMPLATE -->
  <div
    v-if="template === 'classic'"
    :id="printable ? 'printable-quote' : undefined"
    class="bg-white text-[#1e293b] font-[Helvetica,Arial,sans-serif]"
    :class="thumbnail ? 'w-[800px] min-h-[1131px] px-10 py-8' : 'shadow-sm border border-crm-border mx-auto max-w-[900px] px-6 sm:px-12 py-10'"
    data-quote-document
    data-template-style="classic"
  >
    <div :class="thumbnail ? 'grid grid-cols-3' : 'grid grid-cols-1 sm:grid-cols-3'" class="items-start gap-4 pb-4 border-b-2 border-[#1e293b] relative">
      <div>
        <p class="text-base font-bold text-[#1e293b]">{{ doc.issuer.name }}</p>
        <p class="text-xs text-[#64748b] mt-0.5">{{ doc.issuer.address }}</p>
        <p class="text-xs text-[#64748b]">{{ [doc.issuer.phone && `Tel: ${doc.issuer.phone}`, doc.issuer.trn && `TRN: ${doc.issuer.trn}`].filter(Boolean).join(' · ') }}</p>
      </div>
      <div :class="thumbnail ? 'text-center self-end' : 'sm:text-center sm:self-end'">
        <h2 class="text-[22px] sm:text-[28px] leading-none font-bold tracking-tight text-[#1e293b]">QUOTATION</h2>
      </div>
      <div :class="thumbnail ? 'flex justify-end' : 'flex sm:justify-end'">
        <img :src="logoUrl" alt="" class="max-h-[68px] max-w-[120px] object-contain" />
      </div>
    </div>
    <div class="h-px bg-[#cbd5e1] mt-1 mb-6"></div>

    <div :class="thumbnail ? 'grid grid-cols-2' : 'grid grid-cols-1 sm:grid-cols-2'" class="gap-4 mb-6">
      <div class="border border-[#cbd5e1]">
        <div class="bg-[#f8fafc] border-b border-[#cbd5e1] px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase">QUOTATION TO</div>
        <div class="p-3 space-y-0.5">
          <p v-for="(line, i) in doc.customer.lines" :key="i" :class="i === 0 ? 'text-sm font-bold' : line.startsWith('TRN:') ? 'text-xs font-bold' : 'text-xs'" class="break-words">{{ line }}</p>
        </div>
      </div>
      <div class="border border-[#cbd5e1]">
        <div class="bg-[#f8fafc] border-b border-[#cbd5e1] px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase">QUOTATION DETAILS</div>
        <div class="p-3 space-y-1">
          <div v-for="[label, value] in doc.details" :key="label" class="flex justify-between gap-4 text-xs">
            <span class="text-[#64748b]">{{ label }}</span>
            <NuxtLink v-if="!thumbnail && label === 'Reference' && dealId" :to="`/deals/${dealId}`" class="font-bold text-right hover:underline">{{ value }}</NuxtLink>
            <span v-else class="font-bold text-right">{{ value }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full text-xs min-w-[640px] border border-[#cbd5e1] border-collapse">
        <thead>
          <tr class="bg-[#1e293b] text-white text-[11px] font-bold">
            <th class="p-2.5 text-left w-8 border border-[#cbd5e1]">#</th>
            <th class="p-2.5 text-left border border-[#cbd5e1]">Description</th>
            <th class="p-2.5 text-right border border-[#cbd5e1]">Qty</th>
            <th class="p-2.5 text-right border border-[#cbd5e1]">Unit Price</th>
            <th class="p-2.5 text-right border border-[#cbd5e1]">VAT %</th>
            <th class="p-2.5 text-right border border-[#cbd5e1]">VAT Amt</th>
            <th class="p-2.5 text-right border border-[#cbd5e1]">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, i) in doc.lines" :key="i" :class="i % 2 === 1 ? 'bg-[#f8fafc]' : 'bg-white'" class="align-top">
            <td class="p-2.5 border border-[#cbd5e1]">{{ i + 1 }}</td>
            <td class="p-2.5 border border-[#cbd5e1]"><p class="font-bold">{{ line.name }}</p><p v-if="line.description" class="text-[11px] text-[#64748b] mt-0.5">{{ line.description }}</p></td>
            <td class="p-2.5 text-right border border-[#cbd5e1]">{{ line.quantity }}</td>
            <template v-if="line.groupSpan !== 0">
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle bg-white' : ''" class="p-2.5 text-right border border-[#cbd5e1]">{{ money(line.unitPrice) }}</td>
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle bg-white' : ''" class="p-2.5 text-right border border-[#cbd5e1]">{{ line.vatRate }}</td>
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle bg-white' : ''" class="p-2.5 text-right border border-[#cbd5e1]">{{ money(line.vat) }}</td>
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle bg-white' : ''" class="p-2.5 text-right font-bold border border-[#cbd5e1]">{{ money(line.total) }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>

    <div :class="thumbnail ? 'grid grid-cols-12' : 'grid grid-cols-1 sm:grid-cols-12'" class="gap-4 mt-5">
      <div :class="thumbnail ? 'col-span-7' : 'sm:col-span-7'" class="border border-[#cbd5e1] p-3">
        <p class="text-[10px] font-bold text-[#64748b] tracking-wider mb-1">AMOUNT IN WORDS</p>
        <p class="text-xs italic">{{ doc.amountInWords }}</p>
      </div>
      <div :class="thumbnail ? 'col-span-5' : 'sm:col-span-5'" class="border border-[#cbd5e1] flex flex-col justify-between">
        <div class="p-3 space-y-1 text-xs">
          <div class="flex justify-between"><span class="text-[#64748b]">Sub Total</span><span>{{ money(doc.subtotal) }}</span></div>
          <div class="flex justify-between"><span class="text-[#64748b]">VAT ({{ doc.vatRate }}%)</span><span>{{ money(doc.vatTotal) }}</span></div>
        </div>
        <div class="bg-[#1e293b] text-white px-3 py-2 flex justify-between items-baseline text-sm font-bold">
          <span>TOTAL ({{ doc.currency }})</span>
          <span>{{ money(doc.total) }}</span>
        </div>
      </div>
    </div>

    <div :class="thumbnail ? 'grid grid-cols-2' : 'grid grid-cols-1 sm:grid-cols-2'" class="gap-4 mt-6">
      <div class="border border-[#cbd5e1]">
        <div class="bg-[#f8fafc] border-b border-[#cbd5e1] px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase">TERMS &amp; CONDITIONS</div>
        <ol class="p-3 space-y-1.5 text-xs">
          <li v-for="(t, i) in doc.terms" :key="i" class="flex gap-1.5"><span class="font-semibold">{{ i + 1 }}.</span><span class="whitespace-pre-line">{{ t }}</span></li>
        </ol>
      </div>
      <div class="border border-[#cbd5e1]">
        <div class="bg-[#f8fafc] border-b border-[#cbd5e1] px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase">CUSTOMER ACCEPTANCE</div>
        <div class="p-3 space-y-2.5">
          <div v-for="label in ['Name', 'Signature', 'Date', 'Company Stamp']" :key="label" class="flex items-end gap-3 text-xs h-5"><span class="w-24 text-[#64748b]">{{ label }}</span><span class="flex-1 border-b border-[#cbd5e1]"></span></div>
        </div>
      </div>
    </div>

    <div v-if="doc.bank.length" :class="thumbnail ? 'w-[calc(50%-0.5rem)]' : 'sm:w-[calc(50%-0.5rem)]'" class="border border-[#cbd5e1] mt-4">
      <div class="bg-[#f8fafc] border-b border-[#cbd5e1] px-3 py-1.5 text-[10px] font-bold tracking-wider uppercase">BANK DETAILS</div>
      <div class="p-3 grid grid-cols-1 gap-y-1 text-xs">
        <div v-for="[label, value] in doc.bank" :key="label" class="flex gap-3"><span class="w-24 shrink-0 text-[#64748b]">{{ label }}</span><span class="font-bold min-w-0 [overflow-wrap:anywhere]">{{ value }}</span></div>
      </div>
    </div>

    <div class="border-t border-[#cbd5e1] mt-8 pt-2 flex flex-wrap justify-between gap-2 text-xs text-[#64748b]">
      <span>{{ doc.issuer.website }}</span><span>{{ doc.issuer.officeAddress }}</span><span>Page 1 of 1</span>
    </div>
  </div>

  <!-- REGULAR TEMPLATE -->
  <div
    v-else-if="template === 'regular'"
    :id="printable ? 'printable-quote' : undefined"
    class="bg-white text-[#111827] font-serif"
    :class="thumbnail ? 'w-[800px] min-h-[1131px] px-10 py-8' : 'shadow-sm border border-crm-border mx-auto max-w-[900px] px-6 sm:px-12 py-10'"
    data-quote-document
    data-template-style="regular"
  >
    <div class="mb-4">
      <img :src="logoUrl" alt="" class="max-h-[72px] max-w-[145px] object-contain mb-3" />
      <h2 class="text-center text-xl tracking-wide font-normal">QUOTATION</h2>
    </div>

    <div :class="thumbnail ? 'grid grid-cols-12' : 'grid grid-cols-1 sm:grid-cols-12'" class="border border-[#374151] text-sm mb-4">
      <div :class="thumbnail ? 'col-span-5 border-r' : 'sm:col-span-5 sm:border-r border-b sm:border-b-0'" class="p-2.5 border-[#374151] space-y-0.5">
        <p class="font-bold">{{ doc.customer.name }}</p>
        <p v-if="doc.customer.address">{{ doc.customer.address }}</p>
        <p v-if="doc.customer.contact && doc.customer.contact !== doc.customer.name">{{ doc.customer.contact }}</p>
      </div>
      <div :class="thumbnail ? 'col-span-7' : 'sm:col-span-7'" class="p-2.5 space-y-0.5">
        <p class="font-bold">{{ doc.issuer.name }}</p>
        <p>Quotation No: {{ doc.quoteNumber || doc.details?.[0]?.[1] }}</p>
        <p>Date: {{ doc.createdAtLong || doc.details?.[1]?.[1] }}</p>
      </div>
    </div>

    <div class="text-sm space-y-2 mb-4">
      <p>Dear Sir,</p>
      <p>At the outset, we thank you very much for the opportunity provided to us to participate in your requirements.</p>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full text-sm min-w-[600px] border border-[#374151] border-collapse">
        <thead>
          <tr class="bg-[#35b4c2] text-[#111827] font-bold">
            <th class="p-2 text-center border border-[#374151] w-28">SKU</th>
            <th class="p-2 text-center border border-[#374151]">Description</th>
            <th class="p-2 text-center border border-[#374151] w-16">Qty</th>
            <th class="p-2 text-right border border-[#374151] w-32">Total {{ doc.currency }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, i) in doc.lines" :key="i" class="align-top">
            <td class="p-2 border border-[#374151]">{{ line.sku || (line.description ? line.name : i + 1) }}</td>
            <td class="p-2 border border-[#374151]">
              <template v-if="line.sku">
                <p>{{ line.name }}</p>
                <p v-if="line.description" class="text-xs text-[#4b5563]">{{ line.description }}</p>
              </template>
              <template v-else>{{ line.description || line.name }}</template>
            </td>
            <td class="p-2 text-center border border-[#374151]">{{ line.quantity }}</td>
            <td v-if="line.groupSpan !== 0" :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle' : ''" class="p-2 text-right font-bold border border-[#374151]">{{ money(line.net) }}</td>
          </tr>
          <tr class="font-bold">
            <td colspan="3" class="p-1.5 text-right border border-[#374151]">Total</td>
            <td class="p-1.5 text-right border border-[#374151]">{{ money(doc.subtotal) }}</td>
          </tr>
          <tr class="font-bold">
            <td colspan="3" class="p-1.5 text-right border border-[#374151]">Vat {{ doc.vatRate }}%</td>
            <td class="p-1.5 text-right border border-[#374151]">{{ money(doc.vatTotal) }}</td>
          </tr>
          <tr class="font-bold">
            <td colspan="3" class="p-1.5 text-right border border-[#374151]">Grand Total</td>
            <td class="p-1.5 text-right border border-[#374151]">{{ money(doc.total) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mt-6 space-y-3 text-sm">
      <p>Thanking you and looking forward to your valuable order</p>
      <p><span class="underline">Cancellation Policy:</span> {{ doc.issuer.name }} has a strict “NO CANCELLATION/REFUND” policy once the order is placed or payment is received</p>

      <div v-if="regularTermPairs.length" class="pt-1">
        <p class="font-bold underline mb-1.5">Terms and conditions:</p>
        <div class="space-y-1">
          <div v-for="[k, v] in regularTermPairs" :key="k" class="flex gap-2">
            <span class="w-36 shrink-0">{{ k }}</span>
            <span>: {{ v }}</span>
          </div>
        </div>
      </div>

      <p v-if="doc.notes" class="text-xs text-[#4b5563] whitespace-pre-line">{{ doc.notes }}</p>

      <div class="pt-4 space-y-1">
        <p class="font-bold italic">For {{ doc.issuer.name }}</p>
        <p class="font-bold pt-2">{{ doc.signatoryName || doc.issuer.name }}</p>
        <p v-if="doc.issuer.phone" class="font-bold">{{ doc.issuer.phone }}</p>
      </div>
    </div>

    <div class="border-t border-[#cbd5e1] mt-8 pt-2 flex flex-wrap justify-between gap-2 text-xs text-[#4b5563]">
      <span>{{ doc.issuer.phone }}</span><span>{{ doc.issuer.website }}</span><span>{{ doc.issuer.officeAddress }}</span>
    </div>
  </div>

  <!-- STANDARD TEMPLATE (Default) -->
  <div
    v-else
    :id="printable ? 'printable-quote' : undefined"
    class="bg-white text-[#1c2c35] font-[Helvetica,Arial,sans-serif]"
    :class="thumbnail ? 'w-[800px] min-h-[1131px] px-10 py-8' : 'shadow-sm border border-crm-border mx-auto max-w-[900px] px-6 sm:px-12 py-10'"
    data-quote-document
    data-template-style="standard"
  >
    <!-- Header -->
    <div class="flex justify-between items-start gap-6">
      <img :src="logoUrl" alt="" class="max-h-[90px] max-w-[160px] object-contain" />
      <div class="text-right">
        <h2 class="text-3xl sm:text-4xl font-bold tracking-tight">QUOTATION</h2>
        <p class="mt-3 text-sm font-bold">{{ doc.issuer.name }}</p>
        <p class="text-xs text-[#7b8a93]">{{ doc.issuer.address }}</p>
        <p class="text-xs text-[#7b8a93]">{{ [doc.issuer.phone && `Tel: ${doc.issuer.phone}`, doc.issuer.trn && `TRN ${doc.issuer.trn}`].filter(Boolean).join('  |  ') }}</p>
      </div>
    </div>
    <div class="h-px bg-[#087f89] mt-5 mb-6"></div>

    <!-- Quotation for / details -->
    <div :class="thumbnail ? 'grid grid-cols-2' : 'grid grid-cols-1 sm:grid-cols-2'" class="gap-8 mb-8">
      <div>
        <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-2">QUOTATION FOR</p>
        <p v-for="(line, i) in doc.customer.lines" :key="i" :class="i === 0 ? 'text-base font-bold' : line.startsWith('TRN:') ? 'text-sm font-bold' : 'text-sm'" class="mb-0.5 break-words">{{ line }}</p>
      </div>
      <div>
        <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-2">QUOTATION DETAILS</p>
        <div v-for="[label, value] in doc.details" :key="label" class="flex justify-between gap-4 text-sm py-0.5">
          <span class="text-[#7b8a93]">{{ label }}</span>
          <NuxtLink v-if="!thumbnail && label === 'Reference' && dealId" :to="`/deals/${dealId}`" class="font-bold text-right hover:underline">{{ value }}</NuxtLink>
          <span v-else class="font-bold text-right">{{ value }}</span>
        </div>
      </div>
    </div>

    <!-- Items -->
    <div class="overflow-x-auto">
      <table class="w-full text-sm min-w-[640px]">
        <thead>
          <tr class="bg-[#d6e8f5] text-[11px] font-bold">
            <th class="p-2.5 text-left w-8">#</th><th class="p-2.5 text-left">Description</th><th class="p-2.5 text-right">Qty</th>
            <th class="p-2.5 text-right">Unit Price</th><th class="p-2.5 text-right">VAT %</th><th class="p-2.5 text-right">VAT Amt</th><th class="p-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, i) in doc.lines" :key="i" class="border-b border-[#dde3e7] align-top">
            <td class="p-2.5">{{ i + 1 }}</td>
            <td class="p-2.5"><p class="font-bold">{{ line.name }}</p><p v-if="line.description" class="text-xs text-[#7b8a93] mt-0.5">{{ line.description }}</p></td>
            <td class="p-2.5 text-right">{{ line.quantity }}</td>
            <template v-if="line.groupSpan !== 0">
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle border-l border-[#dde3e7]' : ''" class="p-2.5 text-right">{{ money(line.unitPrice) }}</td>
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle' : ''" class="p-2.5 text-right">{{ line.vatRate }}</td>
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle' : ''" class="p-2.5 text-right">{{ money(line.vat) }}</td>
              <td :rowspan="line.groupSpan || 1" :class="(line.groupSpan || 1) > 1 ? 'align-middle' : ''" class="p-2.5 text-right font-bold">{{ money(line.total) }}</td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Amount in words / totals -->
    <div :class="thumbnail ? 'grid grid-cols-2' : 'grid grid-cols-1 sm:grid-cols-2'" class="gap-8 mt-6">
      <div>
        <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-1">AMOUNT IN WORDS</p>
        <p class="text-sm italic">{{ doc.amountInWords }}</p>
      </div>
      <div class="text-sm">
        <div class="flex justify-between py-1"><span class="text-[#7b8a93]">Sub Total</span><span>{{ money(doc.subtotal) }}</span></div>
        <div class="flex justify-between py-1"><span class="text-[#7b8a93]">VAT {{ doc.vatRate }}%</span><span>{{ money(doc.vatTotal) }}</span></div>
        <div class="flex justify-between items-baseline border-t border-[#dde3e7] mt-2 pt-3"><span class="font-bold">TOTAL ({{ doc.currency }})</span><span class="text-lg font-bold">{{ money(doc.total) }}</span></div>
      </div>
    </div>

    <!-- Terms / acceptance -->
    <div :class="thumbnail ? 'grid grid-cols-2' : 'grid grid-cols-1 sm:grid-cols-2'" class="gap-4 mt-8">
      <div class="bg-[#f2f4f6] p-4">
        <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-3">TERMS &amp; CONDITIONS</p>
        <ol class="space-y-1.5 text-xs">
          <li v-for="(t, i) in doc.terms" :key="i" class="flex gap-2"><span class="font-bold text-[#087f89]">{{ i + 1 }}.</span><span class="whitespace-pre-line">{{ t }}</span></li>
        </ol>
      </div>
      <div class="bg-[#f2f4f6] p-4">
        <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-3">CUSTOMER ACCEPTANCE</p>
        <div v-for="label in ['Name', 'Signature', 'Date', 'Stamp']" :key="label" class="flex items-end gap-3 text-xs h-6"><span class="w-16 text-[#7b8a93]">{{ label }}</span><span class="flex-1 border-b border-[#cfd8dd]"></span></div>
      </div>
    </div>

    <!-- Bank details -->
    <div v-if="doc.bank.length" :class="thumbnail ? 'w-[calc(50%-0.5rem)]' : 'sm:w-[calc(50%-0.5rem)]'" class="bg-[#f2f4f6] p-4 mt-4">
      <p class="text-[10px] font-bold text-[#7b8a93] tracking-wider mb-2">BANK DETAILS</p>
      <div class="grid grid-cols-1 gap-y-1 text-xs">
        <div v-for="[label, value] in doc.bank" :key="label" class="flex gap-3"><span class="w-20 shrink-0 text-[#7b8a93]">{{ label }}</span><span class="font-bold min-w-0 [overflow-wrap:anywhere]">{{ value }}</span></div>
      </div>
    </div>

    <!-- Footer -->
    <p class="text-xs italic text-[#7b8a93] mt-8">This is a computer generated quotation and does not require a signature.</p>
    <div class="border-t border-[#d3dce0] mt-3 pt-2 flex flex-wrap justify-between gap-2 text-xs text-[#7b8a93]">
      <span class="text-[#087f89]">{{ doc.issuer.website }}</span><span>{{ doc.issuer.officeAddress }}</span>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  doc: { type: Object, required: true },
  template: { type: String, default: 'standard' },
  logoUrl: { type: String, default: '/api/company-logo' },
  dealId: { type: String, default: '' },
  printable: { type: Boolean, default: false },
  thumbnail: { type: Boolean, default: false }
});

const money = v => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: props.doc.decimals ?? 2, maximumFractionDigits: props.doc.decimals ?? 2 });

const regularTermPairs = computed(() => [
  ...(props.doc.customer?.address ? [['Delivered Point', props.doc.customer.address]] : []),
  ...(props.doc.commercialTerms || []),
  ...(props.doc.validUntilLong ? [['Validity of quote', props.doc.validUntilLong]] : [])
]);
</script>
