import Link from "next/link";
import Logo from "@/components/Logo";
import { signup } from "../actions";

export const metadata = { title: "Create your front desk" };

const ZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Sao_Paulo", "America/Mexico_City",
  "Europe/London", "Europe/Paris", "Europe/Berlin", "Europe/Madrid", "Africa/Lagos", "Africa/Johannesburg",
  "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "UTC",
];

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="auth">
      <div className="auth-card">
        <Link href="/" aria-label="Svar home"><Logo height={30} /></Link>
        <h1>Create your front desk</h1>
        <p className="muted">Takes a minute. Next you&apos;ll add your fees, timings and FAQs so the agent can answer customers.</p>
        {error && <p className="notice error" role="alert">{error}</p>}
        <form action={signup}>
          <div className="field"><label htmlFor="business">Business name</label><input id="business" name="business" required placeholder="Sunrise Montessori" /></div>
          <div className="two">
            <div className="field"><label htmlFor="industry">Industry</label><input id="industry" name="industry" placeholder="Preschool" /></div>
            <div className="field"><label htmlFor="city">City</label><input id="city" name="city" placeholder="Austin, Texas" /></div>
          </div>
          <div className="field">
            <label htmlFor="timezone">Timezone</label>
            <select id="timezone" name="timezone" defaultValue="America/Chicago">{ZONES.map((z) => <option key={z}>{z}</option>)}</select>
          </div>
          <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="email" required /></div>
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required /><span className="hint">At least 8 characters.</span></div>
          <button className="btn" type="submit">Create front desk</button>
        </form>
        <p className="muted">Already have an account? <Link href="/login">Log in</Link></p>
      </div>
    </main>
  );
}
