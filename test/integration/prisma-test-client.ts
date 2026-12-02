// Prisma client for vitest integration tests ONLY.
//
// Normal path (developer machine / CI): set SHOPLEDGER_TEST_DATABASE_URL to a
// THROWAWAY PostgreSQL database. The repository's normal (engine-backed) client
// is used via the `datasources` override.
//
// Offline sandbox path (no access to binaries.prisma.sh, e.g. sandboxes): also set
//   SHOPLEDGER_TEST_CLIENT  — absolute path to a locally generated client entry
//                             (e.g. PRISMA_CLIENT_ENGINE_TYPE=client output)
//   SHOPLEDGER_TEST_ADAPTER — absolute path or package name of the driver adapter
//                             (default "@prisma/adapter-pg")
//   SHOPLEDGER_TEST_PG      — absolute path or package name of `pg` (default "pg")
// Those are loaded with the runtime's own import instead of the repo client.
// Neither the app source nor the repo's generated client is modified.
//
// The database IS MUTATED — NEVER point this at production or development data.
import type { PrismaClient as PrismaClientType } from "@prisma/client";
import { PrismaClient } from "@prisma/client";

const url = process.env.SHOPLEDGER_TEST_DATABASE_URL;

async function constructSandboxClient(): Promise<PrismaClientType | null> {
  const clientPath = process.env.SHOPLEDGER_TEST_CLIENT;
  if (!clientPath) return null;
  try {
    const generated = (await import(/* @vite-ignore */ clientPath)) as {
      PrismaClient: new (args: unknown) => PrismaClientType;
    };
    const adapterName =
      process.env.SHOPLEDGER_TEST_ADAPTER ?? "@prisma/adapter-pg";
    const pgName = process.env.SHOPLEDGER_TEST_PG ?? "pg";
    const adapterModule = (await import(/* @vite-ignore */ adapterName)) as {
      PrismaPg: new (pool: unknown) => unknown;
    };
    const pgModule = (await import(/* @vite-ignore */ pgName)) as {
      default?: { Pool: new (config: unknown) => unknown };
      Pool?: new (config: unknown) => unknown;
    };
    const Pool = pgModule.default?.Pool ?? pgModule.Pool;
    if (!Pool) throw new Error("pg Pool not found in " + pgName);
    const pool = new Pool({ connectionString: url });
    return new generated.PrismaClient(
      { adapter: new adapterModule.PrismaPg(pool) }
    );
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("SHOPLEDGER_TEST_CLIENT could not be loaded:", error);
    return null;
  }
}

function constructDefaultClient(): PrismaClientType {
  return new PrismaClient({ datasources: { db: { url } } });
}

async function construct(): Promise<PrismaClientType | null> {
  if (!url) return null;
  return (await constructSandboxClient()) ?? constructDefaultClient();
}

const built = await construct();

function throwingProxy(): PrismaClientType {
  return new Proxy({} as PrismaClientType, {
    get() {
      throw new Error(
        "Integration tests need SHOPLEDGER_TEST_DATABASE_URL (throwaway database). " +
          "See the \"Integration tests\" section in README.md."
      );
    },
  });
}

export const prisma: PrismaClientType = built ?? throwingProxy();
