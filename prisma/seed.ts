import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Development seed credentials. In production (NODE_ENV=production) the seed
// REFUSES to run unless both SEED_OWNER_PASSWORD and SEED_CASHIER_PASSWORD are
// explicitly set — default passwords must never reach a real deployment.
const OWNER_USERNAME = process.env.SEED_OWNER_USERNAME ?? "owner";
const CASHIER_USERNAME = process.env.SEED_CASHIER_USERNAME ?? "cashier";

if (
  process.env.NODE_ENV === "production" &&
  (!process.env.SEED_OWNER_PASSWORD || !process.env.SEED_CASHIER_PASSWORD)
) {
  console.error(
    [
      "Refusing to seed in production.",
      "",
      "Default seed passwords (owner123 / cashier123) are public knowledge and",
      "must never be used on a real deployment.",
      "",
      "Set both environment variables to strong, unique passwords, then run:",
      "",
      "  SEED_OWNER_PASSWORD='...' SEED_CASHIER_PASSWORD='...' npm run seed",
    ].join("\n")
  );
  process.exit(1);
}

const usingDefaults =
  !process.env.SEED_OWNER_PASSWORD && !process.env.SEED_CASHIER_PASSWORD;
if (usingDefaults) {
  console.warn(
    "WARNING: seeding with the built-in development passwords (owner123 / cashier123). Change them before any real deployment."
  );
}

const OWNER_PASSWORD = process.env.SEED_OWNER_PASSWORD ?? "owner123";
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
