import { PrismaClient } from '@prisma/client';
import { seedBase } from './seed-data';

const prisma = new PrismaClient();

async function main() {
  await seedBase(prisma, { mode: 'full' });
  console.log('Seed completed');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
