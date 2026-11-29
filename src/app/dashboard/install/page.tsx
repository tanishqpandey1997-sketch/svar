import Link from "next/link";
import { headers } from "next/headers";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Install" };

export default async function InstallPage() {
  const { business } = await requireOwner();
  const h = await headers();
  const origin = process.env.PUBLIC_APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const snippet = `<script src="${origin}/widget.js" data-business="${business.slug}" data-label="Chat with us" async></script>`;
  const whatsappReady = Boolean(business.whatsappPhoneNumberId);

  return (
    <>
      <div className="page-head"><h1>Install</h1></div>
      <div className="grid cols-2">
        <section className="card">
          <h2>Website chat</h2>
          <p className="muted">Paste this just before <code>&lt;/body&gt;</code> on your website. A chat button appears in the bottom corner.</p>
          <pre className="code">{snippet}</pre>
          <p className="muted">Or share your chat page directly: <Link href={`/chat/${business.slug}`} target="_blank">{origin}/chat/{business.slug}</Link></p>
        </section>

        <section className="card">
          <h2>WhatsApp</h2>
          {whatsappReady ? <span className="tag good">Phone number linked</span> : <span className="tag hot">Not connected yet</span>}
          <ol className="muted" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8 }}>
            <li>In Meta for Developers, create an app with the WhatsApp product and add your business number.</li>
            <li>Under <b>Configuration &gt; Webhook</b>, set the callback URL to <code>{origin}/api/whatsapp/webhook</code> and the verify token to the value of <code>WHATSAPP_VERIFY_TOKEN</code> in your server settings. Subscribe to <b>messages</b>.</li>
            <li>Add <code>WHATSAPP_ACCESS_TOKEN</code> (a permanent system-user token) and <code>WHATSAPP_APP_SECRET</code> to your server settings.</li>
            <li>Copy the <b>phone number ID</b> into <Link href="/dashboard/settings">Agent settings</Link>.</li>
          </ol>
          <p className="muted">Meta can&apos;t reach <code>localhost</code>. Deploy the app, or use a tunnel such as ngrok while testing.</p>
        </section>
      </div>
    </>
  );
}
