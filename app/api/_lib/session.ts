import { cookies } from "next/headers";

const SESSION_COOKIE_NAME = "admagician_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

// Get current user ID from session cookie
export async function getUserId(): Promise<number | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  if (!sessionCookie?.value) return null;

  const userId = parseInt(sessionCookie.value, 10);
  return isNaN(userId) ? null : userId;
}

// Set user ID in session cookie
export async function setUserId(userId: number): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, String(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
}

// Clear session cookie (logout)
export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

