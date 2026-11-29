import Link from "next/link";
import Logo from "@/components/Logo";
import SideNav from "@/components/SideNav";
import { requireOwner } from "@/lib/auth";
import { logout } from "../(auth)/actions";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, business } = await requireOwner();
  return (
    <div className="shell">
      <aside className="side">
        <Link href="/dashboard" aria-label="Svar dashboard"><Logo height={26} /></Link>
        <div className="biz">
          <b>{business.name}</b>
          <span className="muted">{user.email}</span>
        </div>
        <SideNav />
        <div className="spacer" />
        <form action={logout}><button className="btn ghost small" type="submit">Log out</button></form>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
