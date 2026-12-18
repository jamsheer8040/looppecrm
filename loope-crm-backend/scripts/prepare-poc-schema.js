const fs = require('node:fs');
const file = 'prisma/schema.prisma';
let schema = fs.readFileSync(file, 'utf8');
if (schema.includes('model poc {')) throw new Error('POC schema already added');
for (const [model, fields] of Object.entries({
  branch: '  pocs poc[]', lead: '  pocs poc[]', customer: '  pocs poc[]', productbrand: '  pocs poc[]',
  user: '  assignedPocs poc[] @relation("PocAssignee")\n  createdPocs poc[] @relation("PocCreator")\n  pocEvents pocevent[]\n  pocReminders pocreminder[]'
})) {
  const start = schema.indexOf(`model ${model} {`); const end = schema.indexOf('\n}', start);
  if (start < 0 || end < 0) throw new Error(`Missing ${model}`);
  schema = schema.slice(0, end) + '\n' + fields + schema.slice(end);
}
schema += `

model poc {
  id String @id @default(cuid())
  title String @db.VarChar(200)
  description String? @db.Text
  branchId String
  leadId String
  customerId String?
  brandId String
  assignedToId String
  createdById String
  sourceType String? @db.VarChar(20)
  sourceId String?
  sourceLabel String?
  plannedStartDate DateTime @db.Date
  plannedEndDate DateTime @db.Date
  startedAt DateTime?
  completedAt DateTime?
  status PocStatus @default(PLANNED)
  customerFeedback String? @db.Text
  closingProbability Int?
  expectedClosingDate DateTime? @db.Date
  closingDateUnspecified Boolean @default(false)
  revision Int @default(0)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  branch branch @relation(fields: [branchId], references: [id])
  lead lead @relation(fields: [leadId], references: [id])
  customer customer? @relation(fields: [customerId], references: [id])
  vendor productbrand @relation(fields: [brandId], references: [id])
  assignedTo user @relation("PocAssignee", fields: [assignedToId], references: [id])
  createdBy user @relation("PocCreator", fields: [createdById], references: [id])
  events pocevent[]
  reminders pocreminder[]
  @@index([branchId, status, plannedEndDate])
  @@index([assignedToId])
  @@index([leadId])
  @@index([customerId])
  @@index([brandId])
  @@index([createdById])
}

model pocevent {
  id String @id @default(cuid())
  pocId String
  actorId String
  kind String @db.VarChar(20)
  message String @db.Text
  requestKey String? @db.VarChar(80)
  createdAt DateTime @default(now())
  poc poc @relation(fields: [pocId], references: [id])
  actor user @relation(fields: [actorId], references: [id])
  @@unique([pocId, requestKey])
  @@index([actorId])
  @@index([pocId, createdAt])
}

model pocreminder {
  id String @id @default(cuid())
  pocId String
  recipientId String
  endDate DateTime @db.Date
  kind String @db.VarChar(20)
  createdAt DateTime @default(now())
  poc poc @relation(fields: [pocId], references: [id])
  recipient user @relation(fields: [recipientId], references: [id])
  @@unique([pocId, recipientId, endDate, kind])
  @@index([recipientId])
}

enum PocStatus {
  PLANNED
  IN_PROGRESS
  COMPLETED
}
`;
fs.writeFileSync(file, schema);
