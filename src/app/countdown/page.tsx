import { loadCountdown } from "@/app/actions/countdown";
import { CountdownBoard } from "@/components/countdown/countdown-board";
import { daysBetween } from "@/lib/countdown";
import { WEDDING } from "@/lib/site-content";
import { todayInLondon } from "@/lib/rsvp-deadline";

export const dynamic = "force-dynamic";

export default async function CountdownPage() {
  const r = await loadCountdown();
  const left = daysBetween(todayInLondon(), WEDDING.date);
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Countdown messages</h1>
        <p className="text-sm text-muted-foreground">
          {left > 0 ? `${left} days to go. ` : ""}WhatsApp messages for the run-up to the wedding. Each has a date; when it comes round, send it to each guest in a tap.
        </p>
      </div>
      {r.ok ? <CountdownBoard data={r.data} /> : <p className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">{r.error}</p>}
    </div>
  );
}
