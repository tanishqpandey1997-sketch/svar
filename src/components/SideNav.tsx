"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Today" },
  { href: "/dashboard/conversations", label: "Conversations" },
  { href: "/dashboard/leads", label: "Leads & bookings" },
  { href: "/dashboard/settings", label: "Agent settings" },
  { href: "/dashboard/install", label: "Install" },
];

export default function SideNav() {
  const path = usePathname();
  return (
    <nav aria-label="Dashboard">
      {LINKS.map((l) => {
        const active = l.href === "/dashboard" ? path === l.href : path.startsWith(l.href);
        return <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}>{l.label}</Link>;
      })}
    </nav>
  );
}
