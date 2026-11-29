import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { getBusinessByWhatsappNumberId, updateBusiness } from "@/lib/db";

export const metadata = { title: "Agent settings" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

async function save(formData: FormData) {
  "use server";
  const { business } = await requireOwner();
  const str = (k: string) => String(formData.get(k) ?? "").trim();

  const timezone = str("timezone") || "UTC";
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }); } catch { redirect("/dashboard/settings?error=" + encodeURIComponent("That timezone isn't valid. Use a name like America/Chicago.")); }

  const times = str("times").split(/[,\s]+/).filter(Boolean);
  if (times.some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) {
    redirect("/dashboard/settings?error=" + encodeURIComponent("Write visit times as 24-hour HH:MM, separated by commas, e.g. 10:30, 16:00."));
  }
  const weekdays = formData.getAll("weekdays").map(Number).filter((d) => d >= 0 && d <= 6);

  const phoneId = str("whatsappPhoneNumberId") || null;
  if (phoneId) {
    const other = await getBusinessByWhatsappNumberId(phoneId);
    if (other && other.id !== business.id) redirect("/dashboard/settings?error=" + encodeURIComponent("That WhatsApp number is linked to another business."));
  }

  await updateBusiness(business.id, {
    name: str("name") || business.name,
    industry: str("industry"),
    city: str("city"),
    timezone,
    languages: str("languages") || "English",
    greeting: str("greeting") || `Hi! I'm the ${business.name} assistant. How can I help?`,
    knowledge: String(formData.get("knowledge") ?? "").slice(0, 40000),
    visitLabel: str("visitLabel") || "visit",
    visitSlots: { weekdays, times: [...new Set(times)].sort(), durationMinutes: business.visitSlots.durationMinutes },
    whatsappPhoneNumberId: phoneId,
    ownerWhatsapp: str("ownerWhatsapp") || null,
  });
  redirect("/dashboard/settings?saved=1");
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; welcome?: string }> }) {
  const { business } = await requireOwner();
  const { saved, error, welcome } = await searchParams;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Agent settings</h1>
          <p className="muted" style={{ marginTop: 8, maxWidth: 640 }}>Everything the agent knows comes from this page. It never makes up fees, dates or policies.</p>
        </div>
      </div>
      {welcome && <p className="notice ok" style={{ marginBottom: 24, maxWidth: 860 }}>Your front desk is ready. Add your details below, then test it from the Today page.</p>}
      {saved && <p className="notice ok" role="status" style={{ marginBottom: 24, maxWidth: 860 }}>Saved. The agent uses the new details from its next reply.</p>}
      {error && <p className="notice error" role="alert" style={{ marginBottom: 24, maxWidth: 860 }}>{error}</p>}

      <form action={save} className="form-grid">
        <div className="two">
          <div className="field"><label htmlFor="name">Business name</label><input id="name" name="name" defaultValue={business.name} required /></div>
          <div className="field"><label htmlFor="industry">Industry</label><input id="industry" name="industry" defaultValue={business.industry} /></div>
        </div>
        <div className="two">
          <div className="field"><label htmlFor="city">City</label><input id="city" name="city" defaultValue={business.city} /></div>
          <div className="field"><label htmlFor="timezone">Timezone</label><input id="timezone" name="timezone" defaultValue={business.timezone} /></div>
        </div>
        <div className="field">
          <label htmlFor="languages">Languages your customers use</label>
          <input id="languages" name="languages" defaultValue={business.languages} />
          <span className="hint">The agent always replies in the customer&apos;s language. This tells it what to expect.</span>
        </div>
        <div className="field"><label htmlFor="greeting">First message in the website chat</label><input id="greeting" name="greeting" defaultValue={business.greeting} /></div>
        <div className="field">
          <label htmlFor="knowledge">What the agent should know</label>
          <textarea id="knowledge" name="knowledge" defaultValue={business.knowledge} placeholder={"Programs and fees\nTimings\nAddress and transport\nPolicies (refunds, discounts)\nFrequently asked questions"} />
          <span className="hint">Write it the way you&apos;d brief a new receptionist: fees, timings, address, policies, and the questions people ask most.</span>
        </div>

        <h2 style={{ fontSize: 24, marginTop: 12 }}>Booking</h2>
        <div className="two">
          <div className="field"><label htmlFor="visitLabel">What customers book</label><input id="visitLabel" name="visitLabel" defaultValue={business.visitLabel} placeholder="campus visit, consultation, site visit" /></div>
          <div className="field"><label htmlFor="times">Available times (24-hour)</label><input id="times" name="times" defaultValue={business.visitSlots.times.join(", ")} placeholder="10:30, 12:00, 16:30" /></div>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 8 }}>Days open for bookings</legend>
          <div className="days">
            {DAYS.map((d, i) => (
              <label key={d}><input type="checkbox" name="weekdays" value={i} defaultChecked={business.visitSlots.weekdays.includes(i)} />{d}</label>
            ))}
          </div>
        </fieldset>

        <h2 style={{ fontSize: 24, marginTop: 12 }}>WhatsApp</h2>
        <div className="two">
          <div className="field">
            <label htmlFor="whatsappPhoneNumberId">WhatsApp phone number ID</label>
            <input id="whatsappPhoneNumberId" name="whatsappPhoneNumberId" defaultValue={business.whatsappPhoneNumberId ?? ""} placeholder="From Meta: WhatsApp > API setup" />
          </div>
          <div className="field">
            <label htmlFor="ownerWhatsapp">Your WhatsApp number (for alerts)</label>
            <input id="ownerWhatsapp" name="ownerWhatsapp" defaultValue={business.ownerWhatsapp ?? ""} placeholder="+1 555 010 0000" />
          </div>
        </div>
        <div><button className="btn" type="submit">Save settings</button></div>
      </form>
    </>
  );
}
