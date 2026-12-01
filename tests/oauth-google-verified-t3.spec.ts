import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { assertDevBranchDatabase } from "./helpers/dev-guard";
import {
  backfillGoogleVerifiedUsers,
  ensureGoogleUserVerified,
} from "../src/lib/google-verification";
import { authConfig } from "../src/auth.config";

assertDevBranchDatabase();

const prisma = new PrismaClient();

test.describe("16-T3: Google OAuth Email Verification & Backfill", () => {
  test("verifies Google users on create/link/signIn callbacks and idempotently backfills existing Google users", async () => {
    const createdIds: string[] = [];
    const suffix = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    try {
      // 1. Provider profile mapper sets emailVerified only when email_verified === true
      const googleProvider = authConfig.providers.find(
        (p) => typeof p === "object" && p !== null && "id" in p && p.id === "google",
      ) as
        | {
            profile?: (p: Record<string, unknown>) => Record<string, unknown>;
            options?: { profile?: (p: Record<string, unknown>) => Record<string, unknown> };
          }
        | undefined;
      const profileMapper = googleProvider?.profile ?? googleProvider?.options?.profile;
      expect(profileMapper).toBeDefined();

      const newEmail = `new-google-${suffix}@example.test`;
      const verifiedMapped = profileMapper!({
        sub: "g-sub-1",
        name: "Google Verified",
        email: newEmail,
        picture: "https://example.test/avatar.png",
        email_verified: true,
      });
      expect(verifiedMapped.emailVerified).toBeInstanceOf(Date);

      const unverifiedMapped = profileMapper!({
        sub: "g-sub-2",
        name: "Google Unverified",
        email: `gu-${suffix}@example.test`,
        picture: "https://example.test/avatar.png",
        email_verified: false,
      });
      expect(unverifiedMapped.emailVerified).toBeNull();

      // 2. Simulate Auth.js handleLoginOrRegister creating a user with emailVerified: null
      // followed by linkAccount event + jwt callback
      const newGoogleUser = await prisma.user.create({
        data: {
          email: newEmail,
          name: "New Google User",
          emailVerified: null,
        },
        select: { id: true, email: true, emailVerified: true },
      });
      createdIds.push(newGoogleUser.id);

      // Should NOT verify when Google profile email mismatches user email
      const mismatched = await ensureGoogleUserVerified(prisma, {
        userId: newGoogleUser.id,
        provider: "google",
        profile: { ...verifiedMapped, email: `other-${suffix}@example.test` },
        userEmail: newGoogleUser.email,
        existingEmailVerified: newGoogleUser.emailVerified,
      });
      expect(mismatched).toBeNull();

      // Should NOT verify when Google profile email_verified is false
      const rejected = await ensureGoogleUserVerified(prisma, {
        userId: newGoogleUser.id,
        provider: "google",
        profile: { email_verified: false, email: newGoogleUser.email },
        userEmail: newGoogleUser.email,
        existingEmailVerified: newGoogleUser.emailVerified,
      });
      expect(rejected).toBeNull();

      const afterReject = await prisma.user.findUnique({
        where: { id: newGoogleUser.id },
        select: { emailVerified: true },
      });
      expect(afterReject?.emailVerified).toBeNull();

      // Should verify during linkAccount with mapped profile (emailVerified: Date)
      const linkedAt = await ensureGoogleUserVerified(prisma, {
        userId: newGoogleUser.id,
        provider: "google",
        profile: verifiedMapped,
        userEmail: newGoogleUser.email,
        existingEmailVerified: null,
      });
      expect(linkedAt).toBeInstanceOf(Date);

      const afterLink = await prisma.user.findUnique({
        where: { id: newGoogleUser.id },
        select: { emailVerified: true },
      });
      expect(afterLink?.emailVerified).not.toBeNull();

      // Subsequent calls must be idempotent and preserve the original timestamp
      const secondCall = await ensureGoogleUserVerified(prisma, {
        userId: newGoogleUser.id,
        provider: "google",
        profile: { email_verified: true, email: newGoogleUser.email },
        userEmail: newGoogleUser.email,
        existingEmailVerified: afterLink?.emailVerified ?? null,
      });
      expect(secondCall?.getTime()).toBe(afterLink?.emailVerified?.getTime());

      // 3. Backfill script helper: verifies unverified users with a linked Google Account,
      // leaves non-Google unverified users untouched, and is idempotent on re-run.
      const legacyGoogleUser = await prisma.user.create({
        data: {
          email: `legacy-google-${suffix}@example.test`,
          name: "Legacy Google",
          emailVerified: null,
          accounts: {
            create: {
              type: "oidc",
              provider: "google",
              providerAccountId: `g-legacy-${suffix}`,
            },
          },
        },
        select: { id: true },
      });
      createdIds.push(legacyGoogleUser.id);

      const credsUnverifiedUser = await prisma.user.create({
        data: {
          email: `creds-unverified-${suffix}@example.test`,
          name: "Creds Unverified",
          emailVerified: null,
        },
        select: { id: true },
      });
      createdIds.push(credsUnverifiedUser.id);

      const firstRun = await backfillGoogleVerifiedUsers(prisma, {
        userIds: [legacyGoogleUser.id, credsUnverifiedUser.id],
      });
      expect(firstRun.updatedCount).toBe(1);

      const [legacyAfter, credsAfter] = await Promise.all([
        prisma.user.findUnique({ where: { id: legacyGoogleUser.id }, select: { emailVerified: true } }),
        prisma.user.findUnique({ where: { id: credsUnverifiedUser.id }, select: { emailVerified: true } }),
      ]);
      expect(legacyAfter?.emailVerified).not.toBeNull();
      expect(credsAfter?.emailVerified).toBeNull();

      const secondRun = await backfillGoogleVerifiedUsers(prisma, {
        userIds: [legacyGoogleUser.id, credsUnverifiedUser.id],
      });
      expect(secondRun.updatedCount).toBe(0);
    } finally {
      if (createdIds.length > 0) {
        await prisma.account.deleteMany({ where: { userId: { in: createdIds } } });
        await prisma.user.deleteMany({ where: { id: { in: createdIds } } });
      }
    }
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});
