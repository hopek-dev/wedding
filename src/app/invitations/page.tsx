import { listEvents } from "@/app/actions/events";
import { listGuestsWithRsvps } from "@/app/actions/guests";
import { getRsvpDeadline } from "@/app/actions/settings";
import Link from "next/link";
import { Mail } from "lucide-react";
import { InvitesBoard } from "@/components/invites/invites-board";

export const dynamic = "force-dynamic";

export default async function InvitationsPage() {
  const [events, { guests, rsvps }, deadline] = await Promise.all([listEvents(), listGuestsWithRsvps(), getRsvpDeadline()]);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Invitations</h1>
        <p className="text-sm text-muted-foreground">
          Send each guest their personal RSVP link on WhatsApp, then track who has replied.
        </p>
      </div>
      <Link href="/countdown" className="flex items-center gap-3 rounded-md border bg-card p-4 text-sm transition-colors hover:bg-secondary">
        <Mail className="size-5 text-muted-foreground" />
        <span>
          <span className="font-medium">Countdown messages</span>
          <span className="block text-muted-foreground">Scheduled WhatsApp messages for the run-up to the wedding, with links to the schedule, gift list and Q &amp; A.</span>
        </span>
      </Link>
      <InvitesBoard events={events} guests={guests} rsvps={rsvps} deadline={deadline} />
    </div>
  );
}
