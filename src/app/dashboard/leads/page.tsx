import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { listBookings, listLeads } from "@/lib/db";
import { prettySlot } from "@/lib/slots";

export const metadata = { title: "Leads & bookings" };

const SOURCE: Record<string, string> = {
  web_chat: "Website chat", whatsapp: "WhatsApp", landing_demo: "Demo form", landing_visibility: "Visibility check",
};

export default async function LeadsPage() {
  const { business } = await requireOwner();
  const [leads, bookings] = await Promise.all([listLeads(business.id), listBookings(business.id)]);
  const fmt = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: business.timezone, dateStyle: "medium", timeStyle: "short" });

  return (
    <>
      <div className="page-head"><h1>Leads & bookings</h1></div>

      <h2 style={{ fontSize: 24, marginBottom: 14 }}>Bookings</h2>
      {bookings.length === 0 ? <p className="empty" style={{ marginBottom: 40 }}>No bookings yet.</p> : (
        <div className="table-wrap" style={{ marginBottom: 40 }}>
          <table>
            <thead><tr><th>When</th><th>Name</th><th>Contact</th><th>Notes</th><th></th></tr></thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{prettySlot(b.slot)}</td>
                  <td>{b.name}</td><td>{b.contact}</td><td className="muted">{b.notes}</td>
                  <td>{b.conversationId && <Link href={`/dashboard/conversations/${b.conversationId}`}>Chat</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ fontSize: 24, marginBottom: 14 }}>Leads</h2>
      {leads.length === 0 ? <p className="empty">No leads yet.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Contact</th><th>Interested in</th><th>Source</th><th>Status</th><th>Added</th></tr></thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td>{l.conversationId ? <Link href={`/dashboard/conversations/${l.conversationId}`}>{l.name ?? "Unknown"}</Link> : (l.name ?? "Unknown")}</td>
                  <td>{l.contact ?? <span className="muted">Not given</span>}</td>
                  <td>{l.interest}{l.notes && <><br /><span className="muted">{l.notes}</span></>}</td>
                  <td>{SOURCE[l.source] ?? l.source}</td>
                  <td>{l.status === "booked" ? <span className="tag good">Booked</span> : <span className="tag">New</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{fmt(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
