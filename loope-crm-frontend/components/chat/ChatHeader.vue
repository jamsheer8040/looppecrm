<template>
  <div class="h-16 px-6 bg-white border-b border-crm-border flex items-center justify-between shadow-sm z-10 shrink-0">
    <div class="flex items-center gap-3">
      <UiAvatar :name="displayName" size="sm" />
      <div>
        <h3 class="text-sm font-bold text-crm-text leading-tight">{{ displayName }}</h3>
        <div class="flex items-center gap-2 mt-0.5">
          <span class="text-[10px] text-crm-muted font-bold tracking-tight uppercase">{{ thread.phone }}</span>
          <NuxtLink 
            v-if="thread.lead" 
            :to="`/leads/${thread.leadId}`"
            class="px-2 py-0.5 bg-indigo-50 text-crm-accent text-[9px] font-black rounded-full uppercase tracking-widest hover:bg-crm-accent hover:text-white transition-all border border-indigo-100"
          >
            Lead Info
          </NuxtLink>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-2">
       <!-- Open tickets linked to this chat; new customer messages are added to them -->
       <NuxtLink v-for="t in thread.tickets || []" :key="t.id" :to="`/tickets/${t.id}`" class="text-[11px] font-semibold px-2 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200" data-chat-ticket>{{ t.ticketNumber }}</NuxtLink>
       <UiButton v-if="thread.lead && auth.hasPermission('tickets', 'create')" variant="secondary" size="xs" data-chat-create-ticket @click="createTicket">Create ticket</UiButton>
       <!-- Action buttons (e.g., search, info, block) could go here -->
       <UiButton variant="ghost" size="xs" class="text-crm-muted">
         <Search class="w-4 h-4" />
       </UiButton>
       <UiButton variant="ghost" size="xs" class="text-crm-muted">
         <MoreVertical class="w-4 h-4" />
       </UiButton>
    </div>
  </div>
</template>

<script setup>
import { Search, MoreVertical } from 'lucide-vue-next';

const props = defineProps({
  thread: {
    type: Object,
    required: true
  }
});
const auth = useAuthStore();
// Support ticket for a customer; a pre-sales site visit for a lead that is not a customer yet.
function createTicket() {
  const l = props.thread.lead;
  const label = l.customer?.name || [l.firstName, l.lastName].filter(Boolean).join(' ') || l.company || props.thread.phone;
  const query = l.customer ? { create: 'SUPPORT', customerId: l.customer.id } : { create: 'SITE_VISIT', leadId: l.id };
  navigateTo({ path: '/tickets', query: { ...query, label, chatThreadId: props.thread.id } });
}

const displayName = computed(() => {
  if (props.thread.lead) {
    return `${props.thread.lead.firstName} ${props.thread.lead.lastName}`;
  }
  return props.thread.phone || 'Unknown';
});
</script>
