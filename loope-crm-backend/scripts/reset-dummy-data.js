// Resets transactional CRM records (keeping users, products, branches, stages, and settings)
// and seeds clean sample dummy data for leads, customers, deals, quotes, sales orders, and tickets/visits.
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const root = path.resolve(__dirname, '..');
const settingsPath = path.join(root, '.local/local-test/settings.json');
const dbUrl = (() => {
  const s = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  return `mysql://root:${s.dbPassword}@127.0.0.1:3319/crm_local`;
})();

const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

async function clearTransactions() {
  // Delete in foreign-key-safe order
  await prisma.notification.deleteMany();
  await prisma.transferrequest.deleteMany();
  await prisma.flagaction.deleteMany();
  await prisma.flag.deleteMany();
  await prisma.activity.deleteMany();
  await prisma.task.deleteMany();

  await prisma.chatmessage.deleteMany();
  await prisma.chatthread.deleteMany();

  await prisma.ticketemail.deleteMany();
  await prisma.amcusage.deleteMany();
  await prisma.amcschedule.deleteMany();
  await prisma.amcevent.deleteMany();
  await prisma.amccontractengineer.deleteMany();

  await prisma.ticketattachment.deleteMany();
  await prisma.ticketpart.deleteMany();
  await prisma.ticketcomment.deleteMany();
  await prisma.ticketevent.deleteMany();
  await prisma.ticketvisit.deleteMany();
  await prisma.ticket.updateMany({ data: { parentTicketId: null } });
  await prisma.ticket.deleteMany();

  await prisma.amccontractasset.deleteMany();
  await prisma.amccontract.deleteMany();

  await prisma.purchaseevent.deleteMany();
  await prisma.goodsreceiptitem.deleteMany();
  await prisma.goodsreceipt.deleteMany();
  await prisma.purchaseitem.deleteMany();
  await prisma.purchaseorder.deleteMany();
  await prisma.supplier.deleteMany();

  await prisma.pocreminder.deleteMany();
  await prisma.pocevent.deleteMany();
  await prisma.poc.deleteMany();

  await prisma.orderitem.deleteMany();
  await prisma.executionstage.deleteMany();
  await prisma.salesorder.deleteMany();

  await prisma.quoteevent.deleteMany();
  await prisma.quoteitem.deleteMany();
  await prisma.quotesection.deleteMany();
  await prisma.quote.deleteMany();

  await prisma.deal.deleteMany();

  await prisma.customerdocument.deleteMany();
  await prisma.leadfollowup.deleteMany();
  await prisma.leadstatushistory.deleteMany();
  await prisma.portalcontact.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.lead.deleteMany();
}

async function ensureEngineers() {
  const existing = await prisma.user.findMany({ where: { role: 'ENGINEER', isActive: true } });
  if (existing.length >= 2) return existing;
  const hash = await bcrypt.hash('Engineer123!', 10);
  const defs = [
    { email: 'rahul.eng@loope.local', name: 'Rahul Menon', role: 'ENGINEER', branchId: 'branch_default' },
    { email: 'tariq.eng@loope.local', name: 'Tariq Al-Mansoor', role: 'ENGINEER', branchId: 'branch_default' }
  ];
  const out = [...existing];
  for (const d of defs) {
    let u = await prisma.user.findUnique({ where: { email: d.email } });
    if (!u) {
      u = await prisma.user.create({ data: { ...d, passwordHash: hash, isActive: true } });
    } else if (!u.isActive) {
      u = await prisma.user.update({ where: { id: u.id }, data: { isActive: true } });
    }
    if (!out.some(x => x.id === u.id)) out.push(u);
  }
  return out;
}

async function main() {
  await clearTransactions();

  const admin = (await prisma.user.findFirst({ where: { role: 'ADMIN', isActive: true } }))
    || (await prisma.user.findFirst({ where: { isActive: true } }));
  if (!admin) throw new Error('No active user found in database.');

  const engineers = await ensureEngineers();
  const eng1 = engineers[0];
  const eng2 = engineers[1] || engineers[0];

  const products = await prisma.product.findMany({ take: 5 });
  const p1 = products[0] || { name: 'tz270', sku: '02-ssc-6844', unitPrice: 50, unitCost: 40 };
  const p2 = products[1] || p1;

  const execTemplates = await prisma.executionstagetemplate.findMany({
    where: { branchId: 'branch_default' },
    orderBy: { order: 'asc' }
  });
  const stageNames = execTemplates.length
    ? execTemplates.map(t => t.name)
    : ['Order Received', 'PO to Supplier', 'PDC Copy', 'GRN', 'Delivered', 'Invoice', 'Payment'];

  // 1. Leads & Customers
  const lead1 = await prisma.lead.create({
    data: {
      company: 'Dubai Air Navigation Services',
      firstName: 'Khalid',
      lastName: 'Al-Nuaimi',
      email: 'khalid@dans.ae',
      phone: '+971501112233',
      normalizedPhone: '+971501112233',
      city: 'Dubai',
      country: 'UAE',
      status: 'QUALIFIED',
      source: 'WEB',
      branchId: 'branch_default',
      assignedToId: admin.id,
      createdById: admin.id
    }
  });
  const cust1 = await prisma.customer.create({
    data: {
      leadId: lead1.id,
      name: 'Dubai Air Navigation Services',
      company: 'Dubai Air Navigation Services',
      email: 'khalid@dans.ae',
      phone: '+971501112233',
      country: 'UAE',
      shippingAddress: 'Dubai International Airport, Terminal 2, Dubai, UAE',
      paymentTerms: 'Net 30',
      status: 'APPROVED',
      accountManagerId: admin.id,
      branchId: 'branch_default'
    }
  });

  const lead2 = await prisma.lead.create({
    data: {
      company: 'Emirates Logistics Group',
      firstName: 'Sara',
      lastName: 'Hassan',
      email: 'sara@emirateslogistics.ae',
      phone: '+971504445566',
      normalizedPhone: '+971504445566',
      city: 'Jebel Ali, Dubai',
      country: 'UAE',
      status: 'QUALIFIED',
      source: 'MANUAL',
      branchId: 'branch_default',
      assignedToId: admin.id,
      createdById: admin.id
    }
  });
  const cust2 = await prisma.customer.create({
    data: {
      leadId: lead2.id,
      name: 'Emirates Logistics Group',
      company: 'Emirates Logistics Group',
      email: 'sara@emirateslogistics.ae',
      phone: '+971504445566',
      country: 'UAE',
      shippingAddress: 'Jebel Ali Free Zone, Plot S204, Dubai, UAE',
      paymentTerms: '100% Advance',
      status: 'APPROVED',
      accountManagerId: admin.id,
      branchId: 'branch_default'
    }
  });

  const lead3 = await prisma.lead.create({
    data: {
      company: 'Al Noor Medical Center',
      firstName: 'Dr. Omar',
      lastName: 'Farooq',
      email: 'omar@alnoormed.ae',
      phone: '+971527778899',
      normalizedPhone: '+971527778899',
      city: 'Abu Dhabi',
      country: 'UAE',
      status: 'QUALIFIED',
      source: 'MANUAL',
      branchId: 'branch_default',
      assignedToId: admin.id,
      createdById: admin.id
    }
  });
  const cust3 = await prisma.customer.create({
    data: {
      leadId: lead3.id,
      name: 'Al Noor Medical Center',
      company: 'Al Noor Medical Center',
      email: 'omar@alnoormed.ae',
      phone: '+971527778899',
      country: 'UAE',
      shippingAddress: 'Khalifa Street, Tower B, Abu Dhabi, UAE',
      paymentTerms: '50% Advance',
      status: 'APPROVED',
      accountManagerId: admin.id,
      branchId: 'branch_default'
    }
  });

  const lead4 = await prisma.lead.create({
    data: {
      company: 'Horizon Retail LLC',
      firstName: 'Nadia',
      lastName: 'Karim',
      email: 'nadia@horizonretail.ae',
      phone: '+971559990011',
      normalizedPhone: '+971559990011',
      city: 'Sharjah',
      country: 'UAE',
      status: 'QUALIFIED',
      source: 'WHATSAPP',
      branchId: 'branch_default',
      assignedToId: admin.id,
      createdById: admin.id
    }
  });

  await prisma.lead.createMany({
    data: [
      {
        company: 'Gulf Oasis Hospitality',
        firstName: 'Faisal',
        lastName: 'Al-Maktoum',
        email: 'faisal@gulfoasis.ae',
        phone: '+971502223344',
        normalizedPhone: '+971502223344',
        city: 'Dubai',
        country: 'UAE',
        status: 'NEW',
        source: 'WEB',
        branchId: 'branch_default',
        assignedToId: admin.id,
        createdById: admin.id
      },
      {
        company: 'Desert Star Contracting',
        firstName: 'Bilal',
        lastName: 'Ahmed',
        email: 'bilal@desertstar.ae',
        phone: '+971568887766',
        normalizedPhone: '+971568887766',
        city: 'Ajman',
        country: 'UAE',
        status: 'CONTACTED',
        source: 'MANUAL',
        branchId: 'branch_default',
        assignedToId: admin.id,
        createdById: admin.id
      }
    ]
  });

  // 2. Deals
  const deal1 = await prisma.deal.create({
    data: {
      title: 'Airport Firewall Refresh',
      leadId: lead1.id,
      ownerId: admin.id,
      stageId: 'stage_confirmed_po',
      value: 18500,
      currency: 'AED',
      probability: 100,
      status: 'WON',
      branchId: 'branch_default'
    }
  });
  const deal2 = await prisma.deal.create({
    data: {
      title: 'Jebel Ali Warehouse WiFi & Security',
      leadId: lead2.id,
      ownerId: admin.id,
      stageId: 'stage_confirmed_po',
      value: 12400,
      currency: 'AED',
      probability: 100,
      status: 'WON',
      branchId: 'branch_default'
    }
  });
  const deal3 = await prisma.deal.create({
    data: {
      title: 'Clinic Network Upgrade',
      leadId: lead3.id,
      ownerId: admin.id,
      stageId: 'stage_negotiation',
      value: 9600,
      currency: 'AED',
      probability: 60,
      status: 'OPEN',
      branchId: 'branch_default'
    }
  });
  await prisma.deal.create({
    data: {
      title: 'POS & Firewall Rollout',
      leadId: lead4.id,
      ownerId: admin.id,
      stageId: 'stage_proposal',
      value: 6200,
      currency: 'AED',
      probability: 30,
      status: 'OPEN',
      branchId: 'branch_default'
    }
  });

  // 3. Quotations
  const now = new Date();
  const in14Days = new Date(now.getTime() + 14 * 86400000);
  const q1 = await prisma.quote.create({
    data: {
      quoteNumber: 'QT-2026-0001',
      dealId: deal1.id,
      leadId: lead1.id,
      createdById: admin.id,
      status: 'ACCEPTED',
      mode: 'SIMPLE',
      totalAmount: 18500,
      validUntil: in14Days,
      branchId: 'branch_default',
      termsConfig: {
        paymentTerms: { enabled: true, value: 'Net 30' },
        deliveryMethod: { enabled: true, value: 'On-site delivery & installation' },
        deliveryPeriod: { enabled: true, value: '1-2 weeks after confirmation' },
        warranty: { enabled: true, value: '1 Year Manufacturer Warranty' }
      },
      items: {
        create: [
          { productName: p1.name, description: 'Core perimeter security appliance', quantity: 5, unitCost: 2200, unitPrice: 3700, totalPrice: 18500, margin: 40.54, order: 0 }
        ]
      }
    }
  });

  const q2 = await prisma.quote.create({
    data: {
      quoteNumber: 'QT-2026-0002',
      dealId: deal2.id,
      leadId: lead2.id,
      createdById: admin.id,
      status: 'ACCEPTED',
      mode: 'SIMPLE',
      totalAmount: 12400,
      validUntil: in14Days,
      branchId: 'branch_default',
      termsConfig: {
        paymentTerms: { enabled: true, value: '100% Advance' },
        deliveryMethod: { enabled: true, value: 'Courier delivery' },
        deliveryPeriod: { enabled: true, value: '3-5 business days' },
        warranty: { enabled: false, value: '' }
      },
      items: {
        create: [
          { productName: p2.name, description: 'Warehouse edge gateway unit', quantity: 4, unitCost: 1800, unitPrice: 3100, totalPrice: 12400, margin: 41.94, order: 0 }
        ]
      }
    }
  });

  const q3 = await prisma.quote.create({
    data: {
      quoteNumber: 'QT-2026-0003',
      dealId: null,
      leadId: lead3.id,
      createdById: admin.id,
      status: 'ACCEPTED',
      mode: 'SIMPLE',
      totalAmount: 9600,
      validUntil: in14Days,
      branchId: 'branch_default',
      termsConfig: {
        paymentTerms: { enabled: true, value: '50% Advance / 50% Delivery' },
        deliveryMethod: { enabled: false, value: '' },
        deliveryPeriod: { enabled: true, value: '1 week' },
        warranty: { enabled: true, value: '2 Years Support' }
      },
      items: {
        create: [
          { productName: p1.name, description: 'Clinic branch firewall setup', quantity: 3, unitCost: 1900, unitPrice: 3200, totalPrice: 9600, margin: 40.63, order: 0 }
        ]
      }
    }
  });

  await prisma.quote.create({
    data: {
      quoteNumber: 'QT-2026-0004',
      dealId: deal3.id,
      leadId: lead3.id,
      createdById: admin.id,
      status: 'APPROVED',
      sentAt: now,
      sentById: admin.id,
      mode: 'SIMPLE',
      totalAmount: 4800,
      validUntil: in14Days,
      branchId: 'branch_default',
      termsConfig: {
        paymentTerms: { enabled: true, value: 'Net 30' },
        deliveryMethod: { enabled: true, value: 'Courier' },
        deliveryPeriod: { enabled: false, value: '' },
        warranty: { enabled: false, value: '' }
      },
      items: {
        create: [
          { productName: p2.name, description: 'Backup unit & license', quantity: 2, unitCost: 1400, unitPrice: 2400, totalPrice: 4800, margin: 41.67, order: 0 }
        ]
      }
    }
  });

  await prisma.quote.create({
    data: {
      quoteNumber: 'QT-2026-0005',
      dealId: null,
      leadId: lead4.id,
      createdById: admin.id,
      status: 'DRAFT',
      mode: 'SIMPLE',
      totalAmount: 6200,
      validUntil: in14Days,
      branchId: 'branch_default',
      items: {
        create: [
          { productName: p1.name, description: 'Retail branch firewall', quantity: 2, unitCost: 1800, unitPrice: 3100, totalPrice: 6200, margin: 41.94, order: 0 }
        ]
      }
    }
  });

  // 4. Sales Orders (using exact 7 execution stages)
  const makeStages = (completedCount, inProgressIndex = -1) =>
    stageNames.map((name, idx) => ({
      name,
      order: idx + 1,
      status: idx < completedCount ? 'COMPLETED' : idx === inProgressIndex ? 'IN_PROGRESS' : 'PENDING',
      assignedToId: idx <= completedCount ? admin.id : null,
      startedAt: idx <= completedCount ? now : null,
      completedAt: idx < completedCount ? now : null
    }));

  const so1 = await prisma.salesorder.create({
    data: {
      orderNumber: 'SO-2026-0001',
      quoteId: q1.id,
      dealId: deal1.id,
      customerId: cust1.id,
      status: 'PROCESSING',
      totalAmount: 18500,
      branchId: 'branch_default',
      items: { create: [{ productName: p1.name, description: 'Core perimeter security appliance', quantity: 5, unitPrice: 3700, totalPrice: 18500 }] },
      executionStages: { create: makeStages(3, 3) }
    }
  });

  const so2 = await prisma.salesorder.create({
    data: {
      orderNumber: 'SO-2026-0002',
      quoteId: q2.id,
      dealId: deal2.id,
      customerId: cust2.id,
      status: 'NEW',
      totalAmount: 12400,
      branchId: 'branch_default',
      items: { create: [{ productName: p2.name, description: 'Warehouse edge gateway unit', quantity: 4, unitPrice: 3100, totalPrice: 12400 }] },
      executionStages: { create: makeStages(1, 1) }
    }
  });

  await prisma.salesorder.create({
    data: {
      orderNumber: 'SO-2026-0003',
      quoteId: q3.id,
      dealId: null,
      customerId: cust3.id,
      status: 'COMPLETED',
      totalAmount: 9600,
      branchId: 'branch_default',
      items: { create: [{ productName: p1.name, description: 'Clinic branch firewall setup', quantity: 3, unitPrice: 3200, totalPrice: 9600 }] },
      executionStages: { create: makeStages(stageNames.length, -1) }
    }
  });

  // 5. Tickets & Site Visits (for Dispatch calendar & My Jobs)
  const dayOffset = (days, hour = 9) => {
    const d = new Date();
    d.setUTCHours(hour - 4, 0, 0, 0); // Dubai UTC+4
    d.setUTCDate(d.getUTCDate() + days);
    return d;
  };
  const slaResp = new Date(now.getTime() + 4 * 3600000);
  const slaRes = new Date(now.getTime() + 24 * 3600000);

  // Ticket 1: Critical 2-day installation visit
  const t1 = await prisma.ticket.create({
    data: {
      ticketNumber: 'TKT-2026-0001',
      type: 'INSTALLATION',
      category: 'Network Security',
      title: 'Terminal 2 Core Firewall Deployment (2-Day Site Work)',
      description: 'Rack, cable, and cut over primary & HA firewall appliances.',
      priority: 'CRITICAL',
      status: 'SCHEDULED',
      source: 'INTERNAL',
      branchId: 'branch_default',
      customerId: cust1.id,
      leadId: lead1.id,
      salesOrderId: so1.id,
      siteAddress: cust1.shippingAddress,
      contactName: 'Khalid Al-Nuaimi',
      contactPhone: '+971501112233',
      assignedToId: eng1.id,
      createdById: admin.id,
      responseDueAt: slaResp,
      resolutionDueAt: slaRes,
      scheduledAt: dayOffset(0, 9)
    }
  });
  await prisma.ticketvisit.createMany({
    data: [
      { ticketId: t1.id, engineerId: eng1.id, createdById: admin.id, status: 'SCHEDULED', scheduledAt: dayOffset(0, 9), durationMins: 240, notes: 'Day 1: Hardware racking & base config' },
      { ticketId: t1.id, engineerId: eng1.id, createdById: admin.id, status: 'SCHEDULED', scheduledAt: dayOffset(1, 9), durationMins: 240, notes: 'Day 2: HA failover & UAT sign-off' }
    ]
  });

  // Ticket 2: High priority on-site (checked in)
  const t2 = await prisma.ticket.create({
    data: {
      ticketNumber: 'TKT-2026-0002',
      type: 'SUPPORT',
      category: 'Hardware',
      title: 'Warehouse Gateway Intermittent Link Drop',
      description: 'Inspect fiber uplink and replace faulty SFP module.',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      source: 'PHONE',
      branchId: 'branch_default',
      customerId: cust2.id,
      leadId: lead2.id,
      salesOrderId: so2.id,
      siteAddress: cust2.shippingAddress,
      contactName: 'Sara Hassan',
      contactPhone: '+971504445566',
      assignedToId: eng2.id,
      createdById: admin.id,
      responseDueAt: slaResp,
      resolutionDueAt: slaRes,
      scheduledAt: dayOffset(0, 14)
    }
  });
  await prisma.ticketvisit.create({
    data: {
      ticketId: t2.id,
      engineerId: eng2.id,
      createdById: admin.id,
      status: 'CHECKED_IN',
      scheduledAt: dayOffset(0, 14),
      durationMins: 120,
      checkInAt: now,
      notes: 'Carry spare 10G SFP+ transceiver'
    }
  });

  // Ticket 3: Medium priority upcoming visit
  const t3 = await prisma.ticket.create({
    data: {
      ticketNumber: 'TKT-2026-0003',
      type: 'PPM',
      category: 'Preventive',
      title: 'Quarterly Firmware & Health Check',
      description: 'Backup config, apply latest security patch, verify logs.',
      priority: 'MEDIUM',
      status: 'SCHEDULED',
      source: 'INTERNAL',
      branchId: 'branch_default',
      customerId: cust3.id,
      leadId: lead3.id,
      siteAddress: cust3.shippingAddress,
      contactName: 'Dr. Omar Farooq',
      contactPhone: '+971527778899',
      assignedToId: eng2.id,
      createdById: admin.id,
      responseDueAt: slaResp,
      resolutionDueAt: new Date(now.getTime() + 48 * 3600000),
      scheduledAt: dayOffset(2, 11)
    }
  });
  await prisma.ticketvisit.create({
    data: {
      ticketId: t3.id,
      engineerId: eng2.id,
      createdById: admin.id,
      status: 'SCHEDULED',
      scheduledAt: dayOffset(2, 11),
      durationMins: 90,
      notes: 'Maintenance window 11:00–12:30'
    }
  });

  // Ticket 4: Completed ticket with completed visit
  const t4 = await prisma.ticket.create({
    data: {
      ticketNumber: 'TKT-2026-0004',
      type: 'INSTALLATION',
      category: 'Network',
      title: 'Branch Router Initial Commissioning',
      description: 'Commission branch router and test VPN tunnel.',
      priority: 'LOW',
      status: 'RESOLVED',
      source: 'INTERNAL',
      branchId: 'branch_default',
      customerId: cust1.id,
      leadId: lead1.id,
      siteAddress: cust1.shippingAddress,
      contactName: 'Khalid Al-Nuaimi',
      contactPhone: '+971501112233',
      assignedToId: eng1.id,
      createdById: admin.id,
      responseDueAt: slaResp,
      resolutionDueAt: slaRes,
      resolvedAt: now,
      scheduledAt: dayOffset(-1, 10)
    }
  });
  await prisma.ticketvisit.create({
    data: {
      ticketId: t4.id,
      engineerId: eng1.id,
      createdById: admin.id,
      status: 'COMPLETED',
      scheduledAt: dayOffset(-1, 10),
      durationMins: 60,
      checkInAt: dayOffset(-1, 10),
      checkOutAt: dayOffset(-1, 11),
      workDone: 'Configured site-to-site VPN tunnel and verified failover.',
      outcome: 'RESOLVED',
      signedByName: 'Khalid Al-Nuaimi'
    }
  });

  console.log('Dummy reset complete:', {
    leads: await prisma.lead.count(),
    customers: await prisma.customer.count(),
    deals: await prisma.deal.count(),
    quotes: await prisma.quote.count(),
    salesOrders: await prisma.salesorder.count(),
    tickets: await prisma.ticket.count(),
    visits: await prisma.ticketvisit.count(),
    usersKept: await prisma.user.count(),
    productsKept: await prisma.product.count()
  });
}

main()
  .catch(err => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
