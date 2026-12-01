import NextAuth, { CredentialsSignin } from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/auth.config";
import { checkRateLimit, clearRateLimit } from "@/lib/rate-limit";
import { logActivity } from "@/lib/audit";
import {
  isVerifiedGoogleProfile,
  verifySessionRotationProof,
} from "@/lib/session-sync";
import { ensureGoogleUserVerified } from "@/lib/google-verification";

export class UnverifiedEmailError extends CredentialsSignin {
  code = "unverified_email";
}

export class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}

export class InvalidCredentialsError extends CredentialsSignin {
  code = "invalid_credentials";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  trustHost: true,
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    ...authConfig.providers,
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new InvalidCredentialsError();
        }

        const email = String(credentials.email).trim().toLowerCase();
        const password = String(credentials.password);

        // Rate limit: 5 failed attempts within 15 minutes per email
        const rateLimitKey = `auth_login:${email}`;
        const check = await checkRateLimit(rateLimitKey, 5, 15 * 60);
        if (!check.allowed) {
          throw new RateLimitedError();
        }

        const user = await prisma.user.findUnique({
          where: { email },
        });

        const DUMMY_BCRYPT_HASH =
          "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

        if (!user) {
          // Dummy constant-time comparison to mitigate user enumeration timing
          await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
          throw new InvalidCredentialsError();
        }

        // Check regular password first (before revealing unverified status)
        if (user.passwordHash) {
          const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
          if (isPasswordValid) {
            if (!user.emailVerified) {
              throw new UnverifiedEmailError();
            }
            await clearRateLimit(rateLimitKey);
            let mustChangePassword = user.mustChangePassword;
            if (user.mustChangePassword && user.tempPasswordHash) {
              try {
                await prisma.user.update({
                  where: { id: user.id },
                  data: {
                    tempPasswordHash: null,
                    tempPasswordExpiresAt: null,
                    mustChangePassword: false,
                  },
                });
                mustChangePassword = false;
              } catch (clearErr) {
                console.warn("[auth] Failed to clear unused temp password:", clearErr);
              }
            }
            return {
              id: user.id,
              name: user.name,
              email: user.email,
              image: user.image,
              emailVerified: user.emailVerified,
              onboardingCompletedAt: user.onboardingCompletedAt,
              mustChangePassword,
              city: user.city,
              age: user.age,
              locale: user.locale,
              role: user.role,
              lastLoginAt: user.lastLoginAt,
              lastActiveAt: user.lastActiveAt,
              sessionVersion: user.sessionVersion,
            };
          }
        }

        // Check temporary password (from forgot password flow)
        if (
          user.tempPasswordHash &&
          user.tempPasswordExpiresAt &&
          user.tempPasswordExpiresAt > new Date()
        ) {
          const isTempValid = await bcrypt.compare(password, user.tempPasswordHash);
          if (isTempValid) {
            if (!user.emailVerified) {
              throw new UnverifiedEmailError();
            }
            await clearRateLimit(rateLimitKey);
            // Flag user as mustChangePassword upon successful temp password login if not already set
            if (!user.mustChangePassword) {
              try {
                await prisma.user.update({
                  where: { id: user.id },
                  data: { mustChangePassword: true },
                });
              } catch (updateErr) {
                console.warn("[auth] Failed to flag mustChangePassword:", updateErr);
              }
            }

            return {
              id: user.id,
              name: user.name,
              email: user.email,
              image: user.image,
              emailVerified: user.emailVerified,
              onboardingCompletedAt: user.onboardingCompletedAt,
              mustChangePassword: true,
              city: user.city,
              age: user.age,
              locale: user.locale,
              role: user.role,
              lastLoginAt: user.lastLoginAt,
              lastActiveAt: user.lastActiveAt,
              sessionVersion: user.sessionVersion,
            };
          }
        }

        if (!user.passwordHash && !user.tempPasswordHash) {
          await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
        }

        throw new InvalidCredentialsError();
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        if (!isVerifiedGoogleProfile(profile, user.email)) {
          return false;
        }
        const cleanEmail = user.email!.trim().toLowerCase();

        const existingUser = await prisma.user.findUnique({
          where: { email: cleanEmail },
        });

        if (existingUser) {
          // Pre-hijacking mitigation:
          // If an attacker registered this email with an unverified credentials account,
          // the legitimate owner signing in via Google proves ownership.
          // Wipe the unverified credentials passwordHash and mark the account verified.
          const updates: Record<string, unknown> = {};

          if (!existingUser.emailVerified && existingUser.passwordHash) {
            updates.passwordHash = null;
            updates.emailVerified = new Date();
          } else if (!existingUser.emailVerified) {
            updates.emailVerified = new Date();
          }

          // If the user has no image yet, save the Google profile picture
          const googleImage = user.image || (profile as { picture?: string })?.picture;
          if (!existingUser.image && googleImage) {
            updates.image = googleImage;
            user.image = googleImage;
          }

          // If the user has no name yet, save the Google profile name
          if (!existingUser.name && user.name) {
            updates.name = user.name;
          }

          if (existingUser.mustChangePassword && existingUser.tempPasswordHash) {
            updates.tempPasswordHash = null;
            updates.tempPasswordExpiresAt = null;
            updates.mustChangePassword = false;
            (user as { mustChangePassword?: boolean }).mustChangePassword = false;
          }

          if (Object.keys(updates).length > 0) {
            await prisma.user.update({
              where: { id: existingUser.id },
              data: updates,
            });
          }
        }
      }

      // Record login timestamp & activity for existing users (brand-new OAuth users do not exist yet here)
      if (user?.id) {
        try {
          const now = new Date();
          await prisma.user.updateMany({
            where: { id: user.id },
            data: {
              lastLoginAt: now,
              lastActiveAt: now,
            },
          });
        } catch (loginErr) {
          console.warn("[auth] Failed to record lastLoginAt:", loginErr);
        }

        await logActivity({
          actorId: user.id,
          actorName: user.name,
          actorEmail: user.email,
          action: account?.provider === "google" ? "SIGN_IN_GOOGLE" : "SIGN_IN_CREDENTIALS",
          targetType: "User",
          targetId: user.id,
          targetName: user.name,
          targetEmail: user.email,
        });
      }

      return true;
    },
    async jwt({ token, user, account, profile, trigger, session }) {
      // 1. Initial sign-in: populate from User object
      if (user) {
        let verifiedAt = user.emailVerified ?? null;
        if (!verifiedAt && account?.provider === "google" && user.id) {
          verifiedAt = await ensureGoogleUserVerified(prisma, {
            userId: user.id,
            provider: account.provider,
            profile,
            userEmail: user.email,
            existingEmailVerified: user.emailVerified ?? null,
          });
        }
        token.id = user.id;
        token.email = user.email;
        token.name = user.name;
        token.image = user.image;
        token.emailVerified = verifiedAt;
        token.onboardingComplete = Boolean(user.onboardingCompletedAt);
        token.mustChangePassword = Boolean(user.mustChangePassword);
        token.city = user.city;
        token.age = user.age;
        token.locale = user.locale;
        token.role = user.role || "USER";
        token.lastLoginAt = user.lastLoginAt;
        token.lastActiveAt = user.lastActiveAt;
        token.sessionVersion = user.sessionVersion || 1;
        return token;
      }

      // 2. Token refresh / verification against database (never trust client session fields on update)
      if (token.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            emailVerified: true,
            onboardingCompletedAt: true,
            mustChangePassword: true,
            sessionVersion: true,
            city: true,
            age: true,
            locale: true,
            role: true,
            lastLoginAt: true,
            lastActiveAt: true,
          },
        });

        const tokenVersion =
          typeof token.sessionVersion === "number" ? token.sessionVersion : 1;
        let isSessionValid = Boolean(
          dbUser && dbUser.sessionVersion === tokenVersion,
        );

        if (
          !isSessionValid &&
          dbUser &&
          trigger === "update" &&
          session &&
          typeof (session as { sessionRotationProof?: unknown })
            .sessionRotationProof === "string"
        ) {
          isSessionValid = verifySessionRotationProof(
            (session as { sessionRotationProof: string }).sessionRotationProof,
            dbUser.id,
            tokenVersion,
            dbUser.sessionVersion,
          );
        }

        // User was deleted or sessionVersion mismatch without signed rotation proof
        if (!dbUser || !isSessionValid) {
          return null;
        }

        token.name = dbUser.name;
        token.image = dbUser.image;
        token.emailVerified = dbUser.emailVerified;
        token.onboardingComplete = Boolean(dbUser.onboardingCompletedAt);
        token.mustChangePassword = Boolean(dbUser.mustChangePassword);
        token.city = dbUser.city;
        token.age = dbUser.age;
        token.locale = dbUser.locale;
        token.role = dbUser.role;
        token.lastLoginAt = dbUser.lastLoginAt;
        token.lastActiveAt = dbUser.lastActiveAt;
        token.sessionVersion = dbUser.sessionVersion;
      }

      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = (token.id as string) || "";
        session.user.name = token.name as string | null | undefined;
        session.user.email = (token.email as string) || "";
        session.user.image = token.image as string | null | undefined;
        session.user.emailVerified = (token.emailVerified as Date | null) ?? null;
        session.user.onboardingComplete = Boolean(token.onboardingComplete);
        session.user.mustChangePassword = Boolean(token.mustChangePassword);
        session.user.city = token.city as string | null | undefined;
        session.user.age = token.age as number | null | undefined;
        session.user.locale = token.locale as string | null | undefined;
        session.user.role = token.role || "USER";
        session.user.lastLoginAt = (token.lastLoginAt as Date | null) ?? null;
        session.user.lastActiveAt = (token.lastActiveAt as Date | null) ?? null;
      }
      return session;
    },
  },
  events: {
    async createUser({ user }) {
      await logActivity({
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        action: "SIGN_UP",
        targetType: "User",
        targetId: user.id,
        targetName: user.name,
        targetEmail: user.email,
      });
    },
    async linkAccount({ user, account, profile }) {
      if (account.provider === "google" && user?.id) {
        await ensureGoogleUserVerified(prisma, {
          userId: user.id,
          provider: account.provider,
          profile,
          userEmail: user.email,
          existingEmailVerified:
            "emailVerified" in user
              ? ((user as { emailVerified?: Date | null }).emailVerified ?? null)
              : null,
        });
      }
    },
    async signIn({ user, account, profile, isNewUser }) {
      if (account?.provider === "google" && user?.id) {
        await ensureGoogleUserVerified(prisma, {
          userId: user.id,
          provider: account.provider,
          profile,
          userEmail: user.email,
          existingEmailVerified:
            "emailVerified" in user
              ? ((user as { emailVerified?: Date | null }).emailVerified ?? null)
              : null,
        });
      }
      if (isNewUser && user?.id) {
        const now = new Date();
        await prisma.user
          .updateMany({
            where: { id: user.id },
            data: { lastLoginAt: now, lastActiveAt: now },
          })
          .catch(() => {});
      }
    },
    async signOut(message) {
      const token = "token" in message
        ? message.token as { id?: string; name?: string | null; email?: string | null }
        : null;
      const sessionUser = "session" in message && message.session
        ? (message.session as unknown as {
            user?: { id?: string; name?: string | null; email?: string | null };
          }).user ?? null
        : null;
      const actorId = token?.id || sessionUser?.id || null;
      const existingActor = actorId
        ? await prisma.user.findUnique({ where: { id: actorId }, select: { id: true } })
        : null;
      await logActivity({
        actorId: existingActor?.id ?? null,
        actorName: token?.name || sessionUser?.name,
        actorEmail: token?.email || sessionUser?.email,
        action: "SIGN_OUT",
        targetType: "User",
        targetId: actorId,
      });
    },
  },
});
