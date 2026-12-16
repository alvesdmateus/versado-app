import jwt from "jsonwebtoken";
import { env } from "../env";

// Its own secret, so a deletion link can never pass as an access token, nor the reverse.
const SECRET = `${env.JWT_SECRET}:account-deletion`;

export const DELETION_TOKEN_EXPIRY = 60 * 60; // 1 hour

/**
 * Proof that the holder can read the account's inbox. Stateless: using it deletes the account
 * it names, so it cannot do anything a second time.
 */
export function signDeletionToken(userId: string, expiresIn = DELETION_TOKEN_EXPIRY): string {
  return jwt.sign({ sub: userId }, SECRET, { expiresIn });
}

/** The user id, or null when the token is forged, expired or of another kind. */
export function verifyDeletionToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, SECRET, { algorithms: ["HS256"] });
    return typeof payload === "object" && typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
