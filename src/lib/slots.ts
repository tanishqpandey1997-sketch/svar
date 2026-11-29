import type { VisitSlots } from "./db";

/** Today's date and time in a timezone, as "YYYY-MM-DD" and "HH:MM". */
export function localNow(timezone: string, at = new Date()): { date: string; time: string; weekday: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "long",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}`, weekday: get("weekday") };
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
}

export function prettySlot(slot: string): string {
  const [date, time] = slot.split(" ");
  const d = new Date(`${date}T12:00:00Z`);
  const day = d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const [h, m] = time.split(":").map(Number);
  const t = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  return `${day}, ${t}`;
}

/** Open slots ("YYYY-MM-DD HH:MM", business-local) for the next `days` days, minus booked ones. */
export function openSlots(config: VisitSlots, timezone: string, booked: Set<string>, days = 7, startDate?: string): string[] {
  const now = localNow(timezone);
  const first = startDate && startDate > now.date ? startDate : now.date;
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(first, i);
    if (!config.weekdays.includes(weekdayOf(date))) continue;
    for (const time of [...config.times].sort()) {
      if (date === now.date && time <= now.time) continue;
      const slot = `${date} ${time}`;
      if (!booked.has(slot)) out.push(slot);
    }
  }
  return out;
}

/** The moment `days` days ago, as an ISO string. */
export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 864e5).toISOString();
}
