const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@loopecrm.com';
  const password = 'Admin@1234';
  const passwordHash = await bcrypt.hash(password, 10);
  
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash },
    create: {
      email,
      name: 'Super Admin',
      role: 'ADMIN',
      passwordHash
    }
  });
  
  console.log('Admin user updated with password: ' + password);
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
