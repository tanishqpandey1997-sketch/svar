import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { listConversations } from "@/lib/db";
import { transcript } from "@/lib/agent";

export const metadata = { title: "Conversations" };

export default async function ConversationsPage() {
  const { business } = await requireOwner();
  const conversations = await listConversations(business.id);
  return (
    <>
      <div className="page-head"><h1>Conversations</h1></div>
      {conversations.length === 0 ? <p className="empty">No conversations yet.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th>Channel</th><th>Last message</th><th>When</th><th>Status</th></tr></thead>
            <tbody>
              {conversations.map((c) => {
                const items = transcript(c.messages).filter((t) => t.role !== "action");
                const last = items.at(-1);
                return (
                  <tr key={c.id}>
                    <td><Link href={`/dashboard/conversations/${c.id}`}>{c.contactName ?? c.contact ?? "Website visitor"}</Link></td>
                    <td>{c.channel === "whatsapp" ? "WhatsApp" : "Website"}</td>
                    <td className="muted">{last ? `${last.role === "agent" ? "Agent: " : ""}${last.text.slice(0, 90)}` : ""}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{new Date(c.lastMessageAt).toLocaleString("en-US", { timeZone: business.timezone, dateStyle: "medium", timeStyle: "short" })}</td>
                    <td>{c.needsHuman ? <span className="tag hot">Needs you</span> : <span className="tag">Handled</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
