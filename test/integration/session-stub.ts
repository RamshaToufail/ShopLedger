// Session stub for vitest integration tests.
// The real `getSession` reads httpOnly cookies, which do not exist outside a
// request context. Tests always run as the OWNER test user.
export type TestSession = {
  userId: string;
  name: string;
  username: string;
  role: "OWNER" | "CASHIER";
};

export const TEST_SESSION: TestSession = {
  userId: "test-owner-id",
  name: "Test Owner",
  username: "test_owner",
  role: "OWNER",
};

export async function getSession(): Promise<TestSession | null> {
  return { ...TEST_SESSION };
}

export async function requireUser(): Promise<TestSession> {
  return { ...TEST_SESSION };
}

export async function requireRole(role: "OWNER"): Promise<TestSession> {
  void role;
  return { ...TEST_SESSION };
}

export function homePathForRole(): string {
  return "/dashboard";
}
