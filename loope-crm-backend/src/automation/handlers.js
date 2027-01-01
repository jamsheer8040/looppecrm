const Triggers = require('./triggers');
const actions = require('./actions');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const registerHandlers = (eventBus) => {
  
  // ON LEAD_CREATED
  eventBus.on(Triggers.LEAD_CREATED, async (lead) => {
    try {
      await actions.sendWhatsAppMessage(lead.phone, 'welcome_lead', [lead.firstName]);
    } catch (err) {
      console.error('[Handler Error] LEAD_CREATED:', err.message);
    }
  });

  // ON DEAL_STAGE_NEGOTIATION
  eventBus.on(Triggers.DEAL_STAGE_NEGOTIATION, async (deal) => {
    try {
      await actions.createAutoTask(
        "Prepare Negotiation Strategy",
        "Deal has entered Negotiation stage. Prepare pricing strategy and objection handling.",
        deal.id, 
        deal.ownerId, 
        2 // due in 2 days
      );
    } catch (err) {
      console.error('[Handler Error] DEAL_STAGE_NEGOTIATION:', err.message);
    }
  });

  // ON QUOTE_REQUIRES_APPROVAL
  eventBus.on(Triggers.QUOTE_REQUIRES_APPROVAL, async (quote) => {
    try {
      // Find all admins and managers to notify
      const managers = await prisma.user.findMany({
        where: { role: { in: ['ADMIN', 'MANAGER'] }, isActive: true },
        select: { id: true }
      });

      for (const manager of managers) {
        await actions.notifyUser(
          manager.id, 
          `Quote ${quote.quoteNumber} requires your approval`, 
          'APPROVAL_REQUEST'
        );
      }
    } catch (err) {
      console.error('[Handler Error] QUOTE_REQUIRES_APPROVAL:', err.message);
    }
  });

  // ON ORDER_CREATED
  eventBus.on(Triggers.ORDER_CREATED, async ({ order, customer }) => {
    try {
      if (order && order.dealId) {
        const deal = await prisma.deal.findUnique({ where: { id: order.dealId } });
        if (deal) {
          const confirmedPoStage = await prisma.pipelinestage.findFirst({
            where: { branchId: deal.branchId, OR: [{ name: { contains: 'Confirmed PO' } }, { order: 4 }] },
            orderBy: { order: 'desc' }
          });
          if (confirmedPoStage && deal.stageId !== confirmedPoStage.id) {
            await prisma.deal.update({
              where: { id: deal.id },
              data: { status: 'WON', stageId: confirmedPoStage.id, probability: 100 }
            });
            const socketUtil = require('../socket');
            const io = socketUtil.getIo();
            if (io) {
              io.emit('deal:stage_updated', { dealId: deal.id, newStageId: confirmedPoStage.id, dealTitle: deal.title });
            }
            console.log(`[Automation Engine] Deal "${deal.title}" automatically moved to "Confirmed PO" stage upon sales order creation.`);
          }
        }
      }

      if (customer && customer.phone) {
        await actions.sendWhatsAppMessage(
          customer.phone, 
          'order_confirmation', 
          [customer.name, order.orderNumber]
        );
      }
    } catch (err) {
      console.error('[Handler Error] ORDER_CREATED:', err.message);
    }
  });

  // ON ORDER_DELIVERED
  eventBus.on(Triggers.ORDER_DELIVERED, async ({ order, deal }) => {
    try {
      const person = order.assignedToId || deal?.ownerId;
      if (person) {
        await actions.notifyUser(
          person, 
          `Order ${order.orderNumber} delivered. Follow up with customer.`, 
          'ORDER_DELIVERED'
        );
      }
    } catch (err) {
      console.error('[Handler Error] ORDER_DELIVERED:', err.message);
    }
  });

};

module.exports = { registerHandlers };
