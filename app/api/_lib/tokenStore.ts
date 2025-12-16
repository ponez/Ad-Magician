import { query, queryOne } from "./db";
import { getUserId } from "./session";

// OAuth state (temporary, can stay in-memory)
let lastOAuthState: string | null = null;

export function setOAuthState(s: string) {
  lastOAuthState = s;
}

export function getOAuthState() {
  return lastOAuthState;
}

// Database-backed token storage (per user)

type TokenData = {
  access_token: string;
  refresh_token: string | null;
  expires_at: Date | null;
};

// Get tokens for current user from DB
export async function getAccessToken(): Promise<string | null> {
  const userId = await getUserId();
  if (!userId) return null;

  // Check if mock mode is enabled (skip DB)
  if (process.env.MOCK_ADS === "1") {
    return "mock-token";
  }

  try {
    const user = await queryOne<{
      access_token: string;
      expires_at: Date | null;
    }>("SELECT access_token, expires_at FROM users WHERE id = $1", [userId]);

    if (!user) return null;

    // Check if token is expired
    if (user.expires_at && new Date(user.expires_at) < new Date()) {
      return null; // Token expired, caller should refresh
    }

    return user.access_token;
  } catch (err) {
    console.error("Error getting access token from DB:", err);
    return null;
  }
}

export async function getRefreshToken(): Promise<string | null> {
  const userId = await getUserId();
  if (!userId) return null;

  if (process.env.MOCK_ADS === "1") {
    return "mock-refresh-token";
  }

  try {
    const user = await queryOne<{ refresh_token: string | null }>(
      "SELECT refresh_token FROM users WHERE id = $1",
      [userId]
    );
    return user?.refresh_token ?? null;
  } catch (err) {
    console.error("Error getting refresh token from DB:", err);
    return null;
  }
}

// Set tokens for current user in DB
export async function setTokens(input: {
  accessToken: string;
  refreshToken?: string | null;
  expiresIn?: number;
  userId: number; // Required: user ID from session or new user creation
}): Promise<void> {
  const expiresAt = input.expiresIn
    ? new Date(Date.now() + input.expiresIn * 1000)
    : null;

  try {
    await query(
      `UPDATE users 
       SET access_token = $1, refresh_token = $2, expires_at = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [input.accessToken, input.refreshToken ?? null, expiresAt, input.userId]
    );
  } catch (err) {
    console.error("Error setting tokens in DB:", err);
    throw err;
  }
}

// Clear tokens for current user
export async function clearTokens(): Promise<void> {
  const userId = await getUserId();
  if (!userId) return;

  try {
    await query("UPDATE users SET access_token = NULL, refresh_token = NULL, expires_at = NULL WHERE id = $1", [
      userId,
    ]);
  } catch (err) {
    console.error("Error clearing tokens in DB:", err);
  }
}

// Legacy in-memory functions (for backward compatibility during migration)
// These are deprecated and will be removed
export function setTokensLegacy(input: { accessToken: string; refreshToken?: string | null; expiresIn?: number }) {
  console.warn("setTokensLegacy called - this is deprecated. Use setTokens with userId instead.");
  // No-op in DB mode
}

export function clearTokensLegacy() {
  console.warn("clearTokensLegacy called - this is deprecated. Use clearTokens() instead.");
  // No-op in DB mode
}
