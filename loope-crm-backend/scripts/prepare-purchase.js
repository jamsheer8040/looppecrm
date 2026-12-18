const fs = require('node:fs');
const file = 'prisma/schema.prisma';
let schema = fs.readFileSync(file, 'utf8');
if (schema.includes('model purchaseorder {')) throw new Error('Purchase schema already exists');
for (const [model, fields] of Object.entries({
  branch: 'suppliers supplier[]\n  purchases purchaseorder[]',
  user: 'purchasesCreated purchaseorder[] @relation("PurchaseCreator")\n  purchaseEvents purchaseevent[]\n  purchaseReceipts goodsreceipt[]',
  salesorder: 'purchases purchaseorder[]',
  product: 'purchaseItems purchaseitem[]'
})) schema = schema.replace(`model ${model} {`, `model ${model} {\n  ${fields}`);
schema += `
model supplier {
  id String @id @default(cuid())
  branchId String
  name String @db.VarChar(200)
  contactName String? @db.VarChar(200)
  email String? @db.VarChar(254)
  phone String? @db.VarChar(50)
  address String? @db.Text
  isActive Boolean @default(true)
  revision Int @default(0)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  branch branch @relation(fields: [branchId], references: [id])
  purchases purchaseorder[]
  @@unique([branchId, name])
}
model purchaseorder {
  id String @id @default(cuid())
  number String @unique @db.VarChar(50)
  branchId String
  supplierId String
  supplierSnapshot String @db.Text
  salesOrderId String?
  createdById String
  status String @default("DRAFT") @db.VarChar(30)
  currency String @default("AED") @db.VarChar(3)
  expectedDate DateTime @db.Date
  notes String? @db.Text
  subtotal Decimal @db.Decimal(15,2)
  taxTotal Decimal @db.Decimal(15,2)
  total Decimal @db.Decimal(15,2)
  revision Int @default(0)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  branch branch @relation(fields: [branchId], references: [id])
  supplier supplier @relation(fields: [supplierId], references: [id])
  salesOrder salesorder? @relation(fields: [salesOrderId], references: [id])
  createdBy user @relation("PurchaseCreator", fields: [createdById], references: [id])
  items purchaseitem[]
  events purchaseevent[]
  receipts goodsreceipt[]
  @@index([branchId, status])
}
model purchaseitem {
  id String @id @default(cuid())
  purchaseId String
  productId String?
  name String @db.VarChar(200)
  quantity Int
  received Int @default(0)
  unitCost Decimal @db.Decimal(15,2)
  taxRate Decimal @db.Decimal(5,2)
  subtotal Decimal @db.Decimal(15,2)
  taxTotal Decimal @db.Decimal(15,2)
  total Decimal @db.Decimal(15,2)
  position Int
  purchase purchaseorder @relation(fields: [purchaseId], references: [id])
  product product? @relation(fields: [productId], references: [id])
  receiptItems goodsreceiptitem[]
  @@index([purchaseId])
}
model goodsreceipt {
  id String @id @default(cuid())
  number String @unique @db.VarChar(50)
  purchaseId String
  receivedById String
  receivedDate DateTime @db.Date
  notes String? @db.Text
  requestKey String @db.VarChar(80)
  fingerprint String @db.VarChar(64)
  createdAt DateTime @default(now())
  purchase purchaseorder @relation(fields: [purchaseId], references: [id])
  receivedBy user @relation(fields: [receivedById], references: [id])
  items goodsreceiptitem[]
  @@unique([purchaseId, requestKey])
}
model goodsreceiptitem {
  id String @id @default(cuid())
  receiptId String
  purchaseItemId String
  quantity Int
  receipt goodsreceipt @relation(fields: [receiptId], references: [id])
  purchaseItem purchaseitem @relation(fields: [purchaseItemId], references: [id])
  @@unique([receiptId, purchaseItemId])
  @@index([purchaseItemId])
}
model purchaseevent {
  id String @id @default(cuid())
  purchaseId String
  actorId String
  message String @db.Text
  createdAt DateTime @default(now())
  purchase purchaseorder @relation(fields: [purchaseId], references: [id])
  actor user @relation(fields: [actorId], references: [id])
  @@index([purchaseId])
}
`;
fs.writeFileSync(file, schema);
const definition = `{ key: 'purchases', label: 'Purchase Management', hasScope: true,
        actions: [{ key: 'view', label: 'View Purchases' }, { key: 'create', label: 'Create Purchases' },
          { key: 'edit', label: 'Edit and Submit Purchases' }, { key: 'approve', label: 'Approve or Return Purchases' },
          { key: 'receive', label: 'Record Goods Receipt' }, { key: 'suppliers', label: 'Manage Suppliers' }] },`;
for (const path of ['src/constants/permissions.constants.js', '../loope-crm-frontend/components/settings/PrivilegeMatrixEditor.vue']) {
  let text = fs.readFileSync(path, 'utf8');
  text = text.replace("key: 'pocs', label:", definition + "\n      { key: 'pocs', label:");
  // The preceding opening brace belongs to the newly inserted definition.
  text = text.replace('{\n        { key: \'purchases\'', '{ key: \'purchases\'');
  fs.writeFileSync(path, text);
}
