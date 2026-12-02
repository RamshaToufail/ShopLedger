// Shared helpers for integration tests. All rows created here are tagged with
// the fixed test user and removed in afterEach/afterAll — tests are isolated
// as long as SHOPLEDGER_TEST_DATABASE_URL points at a throwaway database.
import { prisma } from "./prisma-test-client";
import { TEST_SESSION } from "./session-stub";

export const TEST_USER_ID = TEST_SESSION.userId;
export const TEST_USERNAME = TEST_SESSION.username;

export async function ensureTestUser(): Promise<void> {
  await prisma.user.upsert({
    where: { id: TEST_USER_ID },
    update: {},
    create: {
      id: TEST_USER_ID,
      name: "Test Owner",
      username: TEST_USERNAME,
      password: "not-a-real-hash",
      role: "OWNER",
    },
  });
}

export async function cleanupTestData(): Promise<void> {
  await prisma.payment.deleteMany({
    where: { bill: { createdById: TEST_USER_ID } },
  });
  await prisma.billItem.deleteMany({
    where: { bill: { createdById: TEST_USER_ID } },
  });
  await prisma.bill.deleteMany({ where: { createdById: TEST_USER_ID } });
  await prisma.dailyClosing.deleteMany({ where: { closedById: TEST_USER_ID } });
}

export type TestBillOverrides = {
  createdAt?: Date;
  total?: number;
  received?: number;
  remaining?: number;
  status?: "ACTIVE" | "VOIDED";
  customerName?: string | null;
  customerPhone?: string | null;
};

export async function createTestBill(
  overrides: TestBillOverrides = {},
): Promise<{ id: string; billNo: number; createdAt: Date }> {
  const total = overrides.total ?? 1000;
  const received = overrides.received ?? total;
  const remaining = overrides.remaining ?? Math.max(0, total - received);
  return prisma.bill.create({
    data: {
      total,
      received,
      remaining,
      status: overrides.status ?? "ACTIVE",
      customerName: overrides.customerName ?? null,
      customerPhone: overrides.customerPhone ?? null,
      createdById: TEST_USER_ID,
      ...(overrides.createdAt ? { createdAt: overrides.createdAt } : {}),
      items: {
        create: [
          { type: "OTHER", price: total, quantity: 1, subtotal: total },
        ],
      },
    },
    select: { id: true, billNo: true, createdAt: true },
  });
}

export async function createTestPayment(
  billId: string,
  amount: number,
  paidAt?: Date,
): Promise<{ id: string }> {
  return prisma.payment.create({
    data: {
      billId,
      amount,
      receivedById: TEST_USER_ID,
      ...(paidAt ? { paidAt } : {}),
    },
    select: { id: true },
  });
}
