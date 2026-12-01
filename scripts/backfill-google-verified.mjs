import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.user.updateMany({
    where: {
      emailVerified: null,
      accounts: { some: { provider: "google" } },
    },
    data: { emailVerified: new Date() },
  });

  const remaining = await prisma.user.count({
    where: {
      emailVerified: null,
      accounts: { some: { provider: "google" } },
    },
  });

  console.info(
    `[backfill:google-verified] Verified ${result.count} Google user(s). Remaining unverified Google users: ${remaining}.`,
  );
}

main()
  .catch((error) => {
    console.error("[backfill:google-verified] Failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
