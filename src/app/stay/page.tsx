import { loadStay } from "@/app/actions/stay";
import { StayBoard } from "@/components/stay/stay-board";

export const dynamic = "force-dynamic";

export default async function StayPage() {
  const r = await loadStay();
  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Mulberry House stays</h1>
        <p className="text-sm text-muted-foreground">
          Guests who chose to stay at the venue. Track who has booked, and message them on WhatsApp.
        </p>
      </div>
      {r.ok ? <StayBoard data={r.data} /> : <p className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">{r.error}</p>}
    </div>
  );
}
