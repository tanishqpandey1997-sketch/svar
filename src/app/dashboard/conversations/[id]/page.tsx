import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { getConversation } from "@/lib/db";
import { toggleNeedsHuman } from "../../actions";
import { transcript } from "@/lib/agent";

export const metadata = { title: "Conversation" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { business } = await requireOwner();
  const conversation = await getConversation(id);
  if (!conversation || conversation.businessId !== business.id) notFound();

  const toggleResolved = toggleNeedsHuman.bind(null, id);

  const items = transcript(conversation.messages);
  return (
    <>
      <div className="page-head">
        <div>
          <p className="label"><Link href="/dashboard/conversations">Conversations</Link> · {conversation.channel === "whatsapp" ? "WhatsApp" : "Website"}</p>
          <h1>{conversation.contactName ?? conversation.contact ?? "Website visitor"}</h1>
          {conversation.contact && <p className="muted">{conversation.contact}</p>}
        </div>
        <form action={toggleResolved}>
          <button className={conversation.needsHuman ? "btn" : "btn ghost"} type="submit">
            {conversation.needsHuman ? "Mark as handled" : "Flag for follow-up"}
          </button>
        </form>
      </div>
      {conversation.needsHuman && (
        <p className="notice error" style={{ marginBottom: 24, maxWidth: 720 }}>
          The agent asked for a person here. {conversation.channel === "whatsapp" ? "Reply from your WhatsApp Business app." : "Reach out using the contact details in Leads."}
        </p>
      )}
      <div className="transcript">
        {items.map((t, i) => <div key={i} className={`t-item ${t.role}`}>{t.text}</div>)}
      </div>
    </>
  );
}
