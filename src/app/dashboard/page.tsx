import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { listBookings, listConversations, stats } from "@/lib/db";
import { agentConfigured, transcript } from "@/lib/agent";
import { daysAgoIso, localNow, prettySlot } from "@/lib/slots";

export const metadata = { title: "Today" };

/** Start of "today" in the business's timezone, as a UTC ISO string. */
function startOfLocalDay(timezone: string): string {
  const now = new Date();
  const { time } = localNow(timezone, now);
  const [h, m] = time.split(":").map(Number);
  return new Date(now.getTime() - (h * 60 + m) * 60_000 - now.getUTCSeconds() * 1000).toISOString();
}

export default async function TodayPage() {
  const { business } = await requireOwner();
  const today = await stats(business.id, startOfLocalDay(business.timezone));
  const week = await stats(business.id, daysAgoIso(7));
  const nowLocal = localNow(business.timezone);
  const upcoming = (await listBookings(business.id)).filter((b) => b.slot >= `${nowLocal.date} ${nowLocal.time}`).slice(0, 6);
  const conversations = await listConversations(business.id, 40);
  const flagged = conversations.filter((c) => c.needsHuman).slice(0, 6);
  const recent = conversations.slice(0, 6);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">{nowLocal.weekday}, {nowLocal.date}</p>
          <h1>Today at {business.name}</h1>
        </div>
        <Link className="btn ghost" href={`/chat/${business.slug}`} target="_blank">Test your agent</Link>
      </div>

      {!agentConfigured() && (
        <p className="notice error" style={{ marginBottom: 24 }}>
          The AI agent is off. Add <code>ANTHROPIC_API_KEY</code> to <code>.env.local</code> and restart the server.
        </p>
      )}

      <section className="grid cols-4" aria-label="Today">
        <div className="card stat accent"><span className="label">Conversations today</span><b>{today.conversations}</b></div>
        <div className="card stat"><span className="label">New leads today</span><b>{today.leads}</b></div>
        <div className="card stat"><span className="label">Visits booked today</span><b>{today.bookings}</b></div>
        <div className="card stat"><span className="label">Need a person</span><b>{today.needsHuman}</b></div>
      </section>
      <p className="muted" style={{ margin: "12px 0 32px" }}>
        Last 7 days: {week.conversations} conversations, {week.leads} leads, {week.bookings} bookings.
      </p>

      <section className="grid cols-2">
        <div className="card">
          <h2>Needs your reply</h2>
          {flagged.length === 0 ? <p className="empty">Nothing waiting. The agent is handling everything.</p> : (
            <div className="list">
              {flagged.map((c) => {
                const last = transcript(c.messages).filter((t) => t.role === "customer").at(-1);
                return (
                  <Link key={c.id} href={`/dashboard/conversations/${c.id}`}>
                    <span>{c.contactName ?? c.contact ?? "Website visitor"}<br /><span className="muted">{last?.text.slice(0, 80)}</span></span>
                    <span className="tag hot">{c.channel === "whatsapp" ? "WhatsApp" : "Website"}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
        <div className="card">
          <h2>Upcoming {business.visitLabel}s</h2>
          {upcoming.length === 0 ? <p className="empty">No visits booked yet.</p> : (
            <div className="list">
              {upcoming.map((b) => (
                <div className="row" key={b.id}><span>{b.name}<br /><span className="muted">{b.contact}</span></span><span>{prettySlot(b.slot)}</span></div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h2>Latest conversations</h2>
          {recent.length === 0 ? <p className="empty">No conversations yet. Open your chat link and say hello.</p> : (
            <div className="list">
              {recent.map((c) => (
                <Link key={c.id} href={`/dashboard/conversations/${c.id}`}>
                  <span>{c.contactName ?? c.contact ?? "Website visitor"}</span>
                  <span className="muted">{new Date(c.lastMessageAt).toLocaleString("en-US", { timeZone: business.timezone, dateStyle: "medium", timeStyle: "short" })}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
