"use server";

import { redirect } from "next/navigation";
import { endSession, startSession } from "@/lib/auth";
import { createBusinessWithOwner, emailExists, getUserByEmail, slugExists } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";

const back = (path: string, error: string) => redirect(`${path}?error=${encodeURIComponent(error)}`);

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const user = email ? await getUserByEmail(email) : null;
  if (!user || !verifyPassword(password, user.passwordHash)) back("/login", "That email and password don't match.");
  await startSession(user!.id);
  redirect("/dashboard");
}

function slugify(name: string) {
  return name.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 48) || "business";
}

export async function signup(formData: FormData) {
  const name = String(formData.get("business") ?? "").trim();
  const industry = String(formData.get("industry") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const timezone = String(formData.get("timezone") ?? "UTC").trim() || "UTC";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!name || !email) back("/signup", "Add your business name and email.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back("/signup", "That email doesn't look right.");
  if (password.length < 8) back("/signup", "Use a password of at least 8 characters.");
  if (await emailExists(email)) back("/signup", "An account with that email already exists. Log in instead.");
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch { back("/signup", "Pick a valid timezone."); }

  let slug = slugify(name);
  for (let i = 2; await slugExists(slug); i++) slug = `${slugify(name)}-${i}`;

  const { userId } = await createBusinessWithOwner({ name, slug, industry, city, timezone, email, passwordHash: hashPassword(password) });
  await startSession(userId);
  redirect("/dashboard/settings?welcome=1");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
