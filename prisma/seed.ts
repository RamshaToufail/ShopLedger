import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Development seed credentials (change before any real deployment).
// Override with SEED_OWNER_PASSWORD / SEED_CASHIER_PASSWORD environment variables.
const OWNER_USERNAME = process.env.SEED_OWNER_USERNAME ?? "owner";
const OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD ?? "owner123";
const CASHIER_USERNAME = process.env.SEED_CASHIER_USERNAME ?? "cashier";
const CASHIER_PASSWORD = process.env.SEED_CASHIER_PASSWORD ?? "cashier123";

async function main() {
  const ownerPasswordHash = await bcrypt.hash(OWNER_PASSWORD, 10);
  const cashierPasswordHash = await bcrypt.hash(CASHIER_PASSWORD, 10);

  const owner = await prisma.user.upsert({
    where: { username: OWNER_USERNAME },
    update: {},
    create: {
      name: "Shop Owner",
      username: OWNER_USERNAME,
      password: ownerPasswordHash,
      role: Role.OWNER,
    },
  });

  const cashier = await prisma.user.upsert({
    where: { username: CASHIER_USERNAME },
    update: {},
    create: {
      name: "Shop Cashier",
      username: CASHIER_USERNAME,
      password: cashierPasswordHash,
      role: Role.CASHIER,
    },
  });

  const setting = await prisma.setting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      shopName: "Shop Ledger",
      priceLow: 80,
      priceHigh: 120,
      receiptFooter: "Thank You!",
      paperWidthMm: 80,
    },
  });

  console.log("Seed complete:");
  console.log(`  Owner:    ${owner.username} (role: ${owner.role})`);
  console.log(`  Cashier:  ${cashier.username} (role: ${cashier.role})`);
  console.log(
    `  Settings: shopName="${setting.shopName}", priceLow=${setting.priceLow}, priceHigh=${setting.priceHigh}`
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
