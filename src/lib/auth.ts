import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, deleteSession, getBusinessById, getUserBySession, type Business, type User } from "./db";

const COOKIE = "svar_session";

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 864e5);
  await createSession(userId, token, expiresAt);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(token);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? await getUserBySession(token) : null;
}

/** For dashboard pages and actions: the signed-in owner and their business, or a redirect to /login. */
export async function requireOwner(): Promise<{ user: User; business: Business }> {
  const user = await currentUser();
  if (!user) redirect("/login");
  const business = await getBusinessById(user.businessId);
  if (!business) redirect("/login");
  return { user, business };
}
