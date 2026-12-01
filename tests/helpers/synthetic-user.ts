import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

import { prisma } from "../../src/lib/prisma";
import { TERMS_VERSION } from "../../src/lib/terms";
import { assertDevBranchDatabase } from "./dev-guard";

export function createRuntimeTestPassword(): string {
  return randomBytes(18).toString("base64url") + String.fromCharCode(65, 97, 49, 33);
}

/** Creates a throwaway credential account in the explicitly guarded Neon dev branch. */
export async function createSyntheticUser(context = "Synthetic test account") {
  assertDevBranchDatabase(context);
  const email = `codex-${randomBytes(16).toString("hex")}@example.test`;
  const password = randomBytes(32).toString("base64url");
  const user = await prisma.user.create({
    data: {
      email,
      name: "Synthetic Ihyaa Member",
      passwordHash: await bcrypt.hash(password, 12),
      emailVerified: new Date(),
      termsAcceptedAt: new Date(),
      termsVersion: TERMS_VERSION,
      onboardingCompletedAt: null,
      role: "USER",
      sessionVersion: 1,
    },
    select: { id: true, email: true },
  });

  return { id: user.id, email: user.email!, password };
}

export async function removeSyntheticUser(userId: string) {
  assertDevBranchDatabase("Synthetic test account cleanup");
  await prisma.user.delete({ where: { id: userId } });
}
