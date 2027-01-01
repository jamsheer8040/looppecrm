const loadModule = require('./load-module');
const withMoney = require('./with-money');

const defaultActor = { id: 'admin', name: 'Admin', email: 'admin@example.test', role: 'ADMIN', branchId: 'home', allowedBranches: [{ branchId: 'home' }, { branchId: 'extra' }], isActive: true };
const defaultTarget = { id: 'target', name: 'Target', email: 'target@example.test', role: 'AGENT', branchId: 'home', allowedBranches: [{ branchId: 'home' }], isActive: true, homeAddress: 'Private address', homeEmail: 'private@example.test', customPermissions: null, documents: [{ id: 'document' }] };

function matches(row, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'AND') return value.every(filter => matches(row, filter));
    if (key === 'OR') return value.some(filter => matches(row, filter));
    if (key === 'allowedBranches') return row.allowedBranches?.some(entry => matches(entry, value.some));
    if (value && typeof value === 'object') {
      if ('in' in value) return value.in.includes(row[key]);
      if ('not' in value) return row[key] !== value.not;
      if ('contains' in value) return String(row[key] || '').includes(value.contains);
    }
    return row[key] === value;
  });
}

module.exports = function userFixture({ actor = defaultActor, target = defaultTarget } = {}) {
  const records = new Map([actor, target].map(record => [record.id, structuredClone(record)]));
  const writes = [];
  const queries = [];
  const disconnected = [];
  const matrices = new Map();
  const controls = { failUpdate: false };
  const project = (row, select) => !row ? null : !select ? structuredClone(row) : Object.fromEntries(Object.keys(select).filter(key => select[key] !== false && key in row).map(key => [key, structuredClone(row[key])]));
  const db = {
    user: {
      findUnique: async args => project([...records.values()].find(row => matches(row, args.where)), args.select),
      findMany: async args => { queries.push(['users', args]); return [...records.values()].filter(row => matches(row, args.where)).map(row => project(row, args.select)); },
      count: async args => [...records.values()].filter(row => matches(row, args.where)).length,
      create: async args => {
        writes.push(['create', args]);
        const row = { id: 'created', isActive: true, ...args.data, allowedBranches: args.data.allowedBranches.create.map(entry => ({ ...entry })) };
        records.set(row.id, row);
        return project(row, args.select);
      },
      update: async args => {
        writes.push(['update', args]);
        if (controls.failUpdate) throw new Error('Simulated update failure');
        const row = { ...records.get(args.where.id), ...args.data };
        records.set(row.id, row);
        return project(row, args.select);
      },
    },
    userbranch: {
      deleteMany: async args => { writes.push(['deleteAllocations', args]); records.get(args.where.userId).allowedBranches = []; },
      createMany: async args => { writes.push(['createAllocations', args]); for (const entry of args.data) records.get(entry.userId).allowedBranches.push({ branchId: entry.branchId }); },
    },
    branch: { findMany: async args => (args.where?.id.in || []).filter(id => ['home', 'extra', 'foreign'].includes(id)).map(id => ({ id })) },
    roleprivilege: {
      findUnique: async args => matrices.has(args.where.role) ? { permissions: matrices.get(args.where.role) } : null,
      upsert: async args => { writes.push(['role', args]); matrices.set(args.where.role, args.update.permissions); return { permissions: args.update.permissions }; },
    },
    lead: { count: async args => { queries.push(['leads', args]); return 1; } },
    deal: {
      count: async args => { queries.push(['deals', args]); return 1; },
      findMany: async args => { queries.push(['wonDeals', args]); return [{ id: 'deal', value: 100 }]; },
    },
    quote: { count: async args => { queries.push(['quotes', args]); return 1; } },
    $transaction: async callback => {
      const snapshot = structuredClone([...records]);
      try { return await callback(db); } catch (err) {
        records.clear(); for (const [id, row] of snapshot) records.set(id, row);
        throw err;
      }
    },
  };
  const dependencies = {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    bcryptjs: { hash: async password => `hashed:${password}` },
    '../socket': { disconnectUser: id => disconnected.push(id) },
  };
  const privileges = loadModule('src/services/privilege.service.js', dependencies);
  const connected = { ...dependencies, './privilege.service': privileges };
  return {
    actor: structuredClone(actor), target: structuredClone(target), records, writes, queries, disconnected, controls, matrices,
    users: loadModule('src/services/user.service.js', connected),
    auth: loadModule('src/services/auth.service.js', connected),
    privileges,
  };
};
