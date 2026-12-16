import { createHmac } from "node:crypto";
import { eq, and, isNull, gt, sql } from "drizzle-orm";
import { db } from "../db";
import {
  users,
  refreshTokens,
  passwordResetTokens,
  emailVerificationTokens,
} from "../db/schema";
import { hashPassword, verifyPassword } from "../lib/hash";
import { sign } from "../lib/jwt";
import { env } from "../env";
import { REFRESH_TOKEN_EXPIRY } from "@versado/auth";
import type { AuthResponse, PublicProfile } from "@versado/auth";
import { AppError } from "../middleware/error-handler";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../lib/email";

async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Buffer.from(hashBuffer).toString("hex");
}

function toPublicProfile(
  user: typeof users.$inferSelect
): PublicProfile {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    emailVerified: user.emailVerified,
    tier: user.tier,
    createdAt: user.createdAt,
  };
}

export async function register(
  email: string,
  password: string,
  displayName: string
): Promise<{ auth: AuthResponse; refreshToken: string }> {
  // Check if email already exists
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError(409, "Email already registered", "EMAIL_EXISTS");
  }

  const passwordHash = await hashPassword(password);

  const rows = await db
    .insert(users)
    .values({ email, passwordHash, displayName, acceptedTermsAt: new Date() })
    .returning();
  const user = rows[0]!;

  const accessToken = sign({
    sub: user.id,
    email: user.email,
    tier: user.tier,
  });

  const refreshToken = crypto.randomUUID();
  const tokenHash = await hashToken(refreshToken);

  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY * 1000),
  });

  // Send verification email (fire-and-forget)
  const verificationToken = crypto.randomUUID();
  const verificationHash = await hashToken(verificationToken);
  await db.insert(emailVerificationTokens).values({
    userId: user.id,
    tokenHash: verificationHash,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  void sendVerificationEmail(user.email, verificationToken);

  return {
    auth: { accessToken, user: toPublicProfile(user) },
    refreshToken,
  };
}

export async function login(
  email: string,
  password: string
): Promise<{ auth: AuthResponse; refreshToken: string }> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  if (!user.passwordHash) {
    throw new AppError(
      401,
      "This account uses Google Sign-In. Please sign in with Google.",
      "OAUTH_ONLY_ACCOUNT"
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, "Invalid email or password", "INVALID_CREDENTIALS");
  }

  const accessToken = sign({
    sub: user.id,
    email: user.email,
    tier: user.tier,
  });

  const refreshToken = crypto.randomUUID();
  const tokenHash = await hashToken(refreshToken);

  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY * 1000),
  });

  return {
    auth: { accessToken, user: toPublicProfile(user) },
    refreshToken,
  };
}

/**
 * The refresh token that replaces `token`. It is derived rather than random so that
 * exchanging the same token twice yields the same successor; see `refresh`.
 */
function successorOf(token: string): string {
  return createHmac("sha256", env.JWT_SECRET)
    .update(`refresh:${token}`)
    .digest("hex");
}

/**
 * Exchange a refresh token for a new pair (rotation).
 *
 * A rotated token is still accepted until its successor is used. The Android app and Chrome
 * share one cookie jar, so two windows can send the same token at once, and a phone can lose
 * the response after the server has rotated. In both cases the browser legitimately presents
 * the old token again; it gets the same successor instead of being signed out.
 */
export async function refresh(
  token: string
): Promise<{ accessToken: string; refreshToken: string }> {
  const tokenHash = await hashToken(token);
  const invalid = () =>
    new AppError(401, "Invalid or expired refresh token", "INVALID_REFRESH");

  return db.transaction(async (tx) => {
    // The row lock makes concurrent exchanges of one token wait for the first.
    const [stored] = await tx
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1)
      .for("update");

    if (!stored || stored.expiresAt < new Date()) throw invalid();

    const newRefreshToken = successorOf(token);
    const newTokenHash = await hashToken(newRefreshToken);

    if (stored.revokedAt) {
      const [successor] = await tx
        .select({ id: refreshTokens.id })
        .from(refreshTokens)
        .where(
          and(
            eq(refreshTokens.tokenHash, newTokenHash),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, new Date())
          )
        )
        .limit(1);
      if (!successor) throw invalid();
    } else {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.id, stored.id));
      await tx.insert(refreshTokens).values({
        userId: stored.userId,
        tokenHash: newTokenHash,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY * 1000),
      });
    }

    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, stored.userId))
      .limit(1);

    if (!user) {
      throw new AppError(401, "User not found", "USER_NOT_FOUND");
    }

    const accessToken = sign({
      sub: user.id,
      email: user.email,
      tier: user.tier,
    });

    return { accessToken, refreshToken: newRefreshToken };
  });
}

/**
 * End the session of `token`. Its successor goes too: a renewal may have rotated the token
 * while the logout was on its way. Two statements, so the second sees a rotation the first
 * had to wait for.
 */
export async function logout(token: string): Promise<void> {
  for (const value of [token, successorOf(token)]) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.tokenHash, await hashToken(value)),
          isNull(refreshTokens.revokedAt)
        )
      );
  }
}

export async function getUserProfile(
  userId: string
): Promise<PublicProfile | null> {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  return user ? toPublicProfile(user) : null;
}

export async function forgotPassword(email: string): Promise<void> {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  // Silent return to prevent email enumeration
  if (!user) return;

  const token = crypto.randomUUID();
  const tokenHash = await hashToken(token);

  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
  });

  // Not awaited: the response time must not reveal whether the account exists.
  void sendPasswordResetEmail(email, token);
}

/** Returns the account's email, so the caller can lift a login lockout. */
export async function resetPassword(
  token: string,
  newPassword: string
): Promise<string> {
  const tokenHash = await hashToken(token);

  const [stored] = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!stored) {
    throw new AppError(
      400,
      "Invalid or expired reset token",
      "INVALID_RESET_TOKEN"
    );
  }

  const passwordHash = await hashPassword(newPassword);

  return db.transaction(async (tx) => {
    const [user] = await tx
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, stored.userId))
      .returning({ email: users.email });

    await tx
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, stored.id));

    // Revoke all refresh tokens for security
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.userId, stored.userId),
          isNull(refreshTokens.revokedAt)
        )
      );

    return user!.email;
  });
}

export async function verifyEmail(token: string): Promise<void> {
  const tokenHash = await hashToken(token);

  const [stored] = await db
    .select({
      id: emailVerificationTokens.id,
      userId: emailVerificationTokens.userId,
      usedAt: emailVerificationTokens.usedAt,
      expiresAt: emailVerificationTokens.expiresAt,
      emailVerified: users.emailVerified,
    })
    .from(emailVerificationTokens)
    .innerJoin(users, eq(users.id, emailVerificationTokens.userId))
    .where(eq(emailVerificationTokens.tokenHash, tokenHash))
    .limit(1);

  // Opening the link again (a second tap, or the app after the browser) is not a failure.
  if (stored?.emailVerified) return;

  if (!stored || stored.usedAt || stored.expiresAt < new Date()) {
    throw new AppError(
      400,
      "Invalid or expired verification token",
      "INVALID_VERIFICATION_TOKEN"
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ emailVerified: true, updatedAt: new Date() })
      .where(eq(users.id, stored.userId));

    await tx
      .update(emailVerificationTokens)
      .set({ usedAt: new Date() })
      .where(eq(emailVerificationTokens.id, stored.id));
  });
}

export async function resendVerificationEmail(
  email: string
): Promise<void> {
  const [user] = await db
    .select({ id: users.id, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  // Silent return to prevent enumeration
  if (!user || user.emailVerified) return;

  // Invalidate existing tokens
  await db
    .update(emailVerificationTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(emailVerificationTokens.userId, user.id),
        isNull(emailVerificationTokens.usedAt)
      )
    );

  const token = crypto.randomUUID();
  const tokenHash = await hashToken(token);

  await db.insert(emailVerificationTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  await sendVerificationEmail(email, token);
}

/**
 * Link a Google identity to the account that already uses its email.
 *
 * Google vouches for the address. If the account never proved it owns that address, whoever
 * registered it may be someone else, so their way in is removed: the password, open sessions
 * and emailed links. A verified account keeps all of them, so this happens once per account.
 */
async function linkGoogleAccount(
  accountId: string,
  googleId: string,
  avatarUrl: string | null
): Promise<typeof users.$inferSelect> {
  return db.transaction(async (tx) => {
    const now = new Date();
    const link = {
      googleId,
      avatarUrl: sql`coalesce(${users.avatarUrl}, ${avatarUrl})`,
      updatedAt: now,
    };

    // Lock sessions before the account, the order `refresh` uses: a renewal under way finishes
    // first, and the token it issued is revoked below.
    await tx
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(
        and(eq(refreshTokens.userId, accountId), isNull(refreshTokens.revokedAt))
      )
      .for("update");

    // The condition is checked under the row lock, so a verification finishing now counts.
    const [claimed] = await tx
      .update(users)
      .set({ ...link, passwordHash: null, emailVerified: true })
      .where(and(eq(users.id, accountId), eq(users.emailVerified, false)))
      .returning();

    if (!claimed) {
      const [linked] = await tx
        .update(users)
        .set(link)
        .where(eq(users.id, accountId))
        .returning();
      return linked!;
    }

    await tx
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(
        and(eq(refreshTokens.userId, accountId), isNull(refreshTokens.revokedAt))
      );
    await tx
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(passwordResetTokens.userId, accountId),
          isNull(passwordResetTokens.usedAt)
        )
      );
    await tx
      .update(emailVerificationTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailVerificationTokens.userId, accountId),
          isNull(emailVerificationTokens.usedAt)
        )
      );
    return claimed;
  });
}

export async function findOrCreateGoogleUser(
  googleId: string,
  email: string,
  displayName: string,
  avatarUrl: string | null
): Promise<{ auth: AuthResponse; refreshToken: string }> {
  // 1. Look up by googleId (returning user)
  let [user] = await db
    .select()
    .from(users)
    .where(eq(users.googleId, googleId))
    .limit(1);

  // Accounts linked before linking proved the address still need it. Google vouches only for
  // the email it sends: if that is no longer the account's, nothing is proven and the account
  // stays as it is.
  if (
    user &&
    !user.emailVerified &&
    user.email.toLowerCase() === email.toLowerCase()
  ) {
    user = await linkGoogleAccount(user.id, googleId, avatarUrl);
  }

  if (!user) {
    // 2. Look up by email to link an existing email/password account
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      user = await linkGoogleAccount(existing.id, googleId, avatarUrl);
    }
  }

  if (!user) {
    // 3. Create new Google-only user
    const created = await db
      .insert(users)
      .values({
        email,
        passwordHash: null,
        googleId,
        displayName,
        avatarUrl,
        emailVerified: true,
        acceptedTermsAt: new Date(),
      })
      .returning();
    user = created[0]!;
  }

  const accessToken = sign({
    sub: user.id,
    email: user.email,
    tier: user.tier,
  });

  const refreshToken = crypto.randomUUID();
  const tokenHash = await hashToken(refreshToken);

  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY * 1000),
  });

  return {
    auth: { accessToken, user: toPublicProfile(user) },
    refreshToken,
  };
}
