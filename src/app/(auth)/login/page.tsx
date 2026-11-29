import Link from "next/link";
import Logo from "@/components/Logo";
import { login } from "../actions";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="auth">
      <div className="auth-card">
        <Link href="/" aria-label="Svar home"><Logo height={30} /></Link>
        <h1>Log in to your front desk</h1>
        {error && <p className="notice error" role="alert">{error}</p>}
        <form action={login}>
          <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
          <button className="btn" type="submit">Log in</button>
        </form>
        <p className="muted">New to Svar? <Link href="/signup">Create your front desk</Link></p>
      </div>
    </main>
  );
}
