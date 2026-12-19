import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalny = globalThis as unknown as { prisma?: PrismaClient };

export const bazaDostepna = () => Boolean(process.env.DATABASE_URL);

export function db(): PrismaClient {
  if (!globalny.prisma) {
    const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
    globalny.prisma = new PrismaClient({ adapter });
  }
  return globalny.prisma;
}
