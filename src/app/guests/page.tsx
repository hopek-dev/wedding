import { STAY_OTHER, STAY_PLACES, stayLabel } from "@/lib/site-content";
import Link from "next/link";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listGuestsWithRsvps } from "@/app/actions/guests";
import { listEvents } from "@/app/actions/events";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GuestFormDialog } from "@/components/guests/guest-form-dialog";
import { AgeBadge } from "@/components/guests/age-badge";
import { ageGroupOf, describeGuests, guestListCount } from "@/lib/budget";
import { GuestSearch } from "@/components/guests/guest-search";
import { ImportGuestsDialog } from "@/components/guests/import-guests-dialog";
import { RsvpCell } from "@/components/guests/rsvp-cell";
import { InviteAllButton } from "@/components/guests/invite-all-button";
import { RsvpLinkButton } from "@/components/guests/rsvp-link-button";
import { DeleteGuestButton } from "@/components/guests/delete-guest-button";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import { declinedEverywhere, partyFirstNames, statusTally, totalUnnamed, unnamedPlusOnes, type StatusTally } from "@/lib/party";
import { guestFullName, type RsvpStatus } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function GuestsPage({ searchParams }: { searchParams: Promise<{ tag?: string; stay?: string }> }) {
  const { tag: tagParam, stay: stayParam } = await searchParams;
  const [events, { guests, rsvps }] = await Promise.all([
    listEvents(),
    listGuestsWithRsvps(),
  ]);

  const rsvpByGuestAndEvent = new Map<string, RsvpStatus>();
  for (const rsvp of rsvps) {
    rsvpByGuestAndEvent.set(`${rsvp.guest_id}:${rsvp.event_id}`, rsvp.status);
  }
  const guestById = new Map(guests.map((g) => [g.id, g]));
  // +1s of guests who declined everything are left out of the counts: they will never be named or attend.
  const skipUnnamed = declinedEverywhere(rsvps);
  // What each guest has said they can't eat. It is stored against each event they answered for, so the same note can
  // appear several times: show each different note once.
  const dietaryByGuest = new Map<string, string[]>();
  for (const r of rsvps) {
    const note = r.dietary_notes?.trim();
    if (!note) continue;
    const list = dietaryByGuest.get(r.guest_id) ?? [];
    if (!list.some((x) => x.toLowerCase() === note.toLowerCase())) dietaryByGuest.set(r.guest_id, [...list, note]);
  }
  // Filter by tag (?tag=Hope). A plus-one is shown with their host, so they follow the host's tag.
  const tagOf = (g: (typeof guests)[number]) => (g.plus_one_of ? guestById.get(g.plus_one_of)?.tag : g.tag)?.trim() || "";
  // The buttons count people, not invitations: every guest once, plus-ones included (named or not yet named).
  const tagCounts = new Map<string, number>();
  for (const g of guests) {
    const tag = tagOf(g);
    if (tag) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  for (const [hostId, n] of unnamedPlusOnes(guests, skipUnnamed)) {
    const tag = tagOf(guestById.get(hostId)!);
    if (tag) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + n);
  }
  const tags = [...tagCounts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const activeTag = tagParam && tagCounts.has(tagParam) ? tagParam : "";
  // Filter by where they are staying (?stay=mulberry-house, or ?stay=none for guests who haven't said). Combines with the tag.
  const STAY_NONE = "none";
  const stayOptions = [...STAY_PLACES.map((p) => ({ id: p.id, label: p.name })), ...STAY_OTHER.map((o) => ({ id: o.id, label: o.label })), { id: STAY_NONE, label: "No answer yet" }];
  const activeStay = stayOptions.find((o) => o.id === stayParam) ?? null;
  const stayOf = (g: (typeof guests)[number]) => g.accommodation || STAY_NONE;
  const shownGuests = guests.filter((g) => (!activeTag || tagOf(g) === activeTag) && (!activeStay || stayOf(g) === activeStay.id));
  // links that keep the other filter when one is changed
  const filterHref = (tag: string, stay: string) => {
    const q = new URLSearchParams();
    if (tag) q.set("tag", tag);
    if (stay) q.set("stay", stay);
    const qs = q.toString();
    return qs ? `/guests?${qs}` : "/guests";
  };
  const plusOnesByHost = new Map<string, typeof guests>();
  for (const g of guests) {
    if (g.plus_one_of) plusOnesByHost.set(g.plus_one_of, [...(plusOnesByHost.get(g.plus_one_of) ?? []), g]);
  }

  // Confirmed vs declined, in people (+1s not named yet follow their host). "Overall" is how each guest stands across all
  // their events: confirmed to any, else still waiting on one, else declined.
  const overallStatus = (id: string) => {
    const mine = events.map((e) => rsvpByGuestAndEvent.get(`${id}:${e.id}`));
    return mine.includes("confirmed") ? "confirmed" : mine.includes("invited") ? "invited" : mine.includes("declined") ? "declined" : undefined;
  };
  const tallies: Array<{ label: string; t: StatusTally }> = [
    { label: "Overall", t: statusTally(guests, overallStatus, skipUnnamed) },
    ...events.map((e) => ({ label: e.name, t: statusTally(guests, (id) => rsvpByGuestAndEvent.get(`${id}:${e.id}`), skipUnnamed) })),
  ];

  // Where guests are staying, as they chose on their RSVP. Guests who have declined everything are left out; +1s not named
  // yet have no choice of their own, so they aren't in these numbers.
  const stayRows = [
    ...STAY_PLACES.map((p) => ({ id: p.id, label: p.name })),
    ...STAY_OTHER.map((o) => ({ id: o.id, label: o.label })),
    { id: "", label: "No answer yet" },
  ].map((row) => {
    const mine = guests.filter((g) => stayOf(g) === (row.id || STAY_NONE));
    const count = (status: string) => mine.filter((g) => overallStatus(g.id) === status).length;
    // a household is an invited guest with their plus-ones; it counts once, however many of them chose this place
    const households = (status: string) => new Set(mine.filter((g) => overallStatus(g.id) === status).map((g) => g.plus_one_of ?? g.id)).size;
    return { ...row, key: row.id || STAY_NONE, confirmed: count("confirmed"), awaiting: count("invited"), houseConfirmed: households("confirmed"), houseAwaiting: households("invited") };
  });
  const stayingHere = stayRows.find((r) => r.id === "mulberry-house");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Guests</h1>
          <p className="text-sm text-muted-foreground">
            {guests.length + totalUnnamed(guests, skipUnnamed)} guest{guests.length + totalUnnamed(guests, skipUnnamed) === 1 ? "" : "s"} expected
            {totalUnnamed(guests, skipUnnamed) > 0
              ? ` (${guests.length} named, ${totalUnnamed(guests, skipUnnamed)} +1${totalUnnamed(guests, skipUnnamed) === 1 ? "" : "s"} not named yet)`
              : ""}
            {guests.some((g) => ageGroupOf(g) !== "adult") ? ` · ${describeGuests(guestListCount(guests))}` : ""}
            . Mark a guest{" "}
            <span className="text-status-critical">Declined</span> for an event to exclude them from that
            event&apos;s per-guest budget costs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/invitations" />}>
            <Send className="size-4" />
            Send invitations
          </Button>
          <ImportGuestsDialog />
          <GuestFormDialog guests={guests} />
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[28rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Replies, in guests</th>
              <th className="px-3 py-2 text-right font-medium text-emerald-600 dark:text-emerald-400">Confirmed</th>
              <th className="px-3 py-2 text-right font-medium text-red-600 dark:text-red-400">Declined</th>
              <th className="px-3 py-2 text-right font-medium text-amber-600 dark:text-amber-400">Awaiting</th>
              <th className="px-3 py-2 text-right font-medium">Not invited</th>
              <th className="px-4 py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {tallies.map(({ label, t }) => (
              <tr key={label} className="border-t">
                <td className="px-4 py-2 font-medium">{label}</td>
                <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">{t.confirmed}</td>
                <td className="px-3 py-2 text-right font-semibold text-red-600 dark:text-red-400">{t.declined}</td>
                <td className="px-3 py-2 text-right text-amber-600 dark:text-amber-400">{t.awaiting}</td>
                <td className="px-3 py-2 text-right text-muted-foreground">{t.notInvited}</td>
                <td className="px-4 py-2 text-right">{t.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[22rem] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Where guests are staying</th>
              <th className="px-3 py-2 text-right font-medium text-emerald-600 dark:text-emerald-400">Confirmed guests</th>
              <th className="px-3 py-2 text-right font-medium text-emerald-600 dark:text-emerald-400">Households</th>
              <th className="px-4 py-2 text-right font-medium text-amber-600 dark:text-amber-400">Awaiting reply</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {stayRows
              .filter((r) => r.confirmed + r.awaiting > 0 || r.id === "mulberry-house" || activeStay?.id === r.key)
              .map((r) => (
                <tr key={r.key} className={`border-t ${r.id === "mulberry-house" ? "bg-secondary/40 font-medium" : ""} ${activeStay?.id === r.key ? "bg-secondary" : ""}`}>
                  <td className="px-4 py-2">
                    <Link href={filterHref(activeTag, activeStay?.id === r.key ? "" : r.key)} className="underline-offset-4 hover:underline" title="Show only these guests below">
                      {r.label}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">{r.confirmed}</td>
                  <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">{r.houseConfirmed}</td>
                  <td className="px-4 py-2 text-right text-amber-600 dark:text-amber-400">{r.awaiting}</td>
                </tr>
              ))}
          </tbody>
        </table>
        {stayingHere && (
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">
            {stayingHere.confirmed} confirmed guest{stayingHere.confirmed === 1 ? "" : "s"} staying at Mulberry House, in {stayingHere.houseConfirmed} household{stayingHere.houseConfirmed === 1 ? "" : "s"}; guests are not rooms (the venue holds 25). A household is an invited guest with their plus-ones. Click a place to list those guests below. Guests who declined everything and +1s not named yet are not counted.
          </p>
        )}
      </div>

      {activeStay && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Showing guests staying:</span>
          <span className="rounded-full border border-primary bg-primary px-3 py-1 text-primary-foreground">
            {activeStay.label} <span className="tabular-nums opacity-80">{shownGuests.length}</span>
          </span>
          <Link href={filterHref(activeTag, "")} className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Clear
          </Link>
        </div>
      )}

      <GuestSearch key={`${activeTag}|${activeStay?.id ?? ""}`} total={shownGuests.length} />

      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Guest list:</span>
          {[{ key: "", label: "Everyone", n: guests.length + totalUnnamed(guests, skipUnnamed) }, ...tags.map(([t, n]) => ({ key: t, label: t, n }))].map(({ key, label, n }) => (
            <Link
              key={key || "all"}
              href={filterHref(key, activeStay?.id ?? "")}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${activeTag === key ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}
            >
              {label} <span className="tabular-nums opacity-70">{n}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table className="stack-table">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Staying</TableHead>
              <TableHead>Dietary requirements</TableHead>
              <TableHead>Song to dance to</TableHead>
              {events.map((event) => (
                <TableHead key={event.id}>
                  {event.name}
                  <InviteAllButton eventId={event.id} eventName={event.name} />
                </TableHead>
              ))}
              <TableHead className="w-[140px]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {shownGuests.map((guest) => {
              const inviter = guest.plus_one_of ? guestById.get(guest.plus_one_of) : undefined;
              const plusOnes = plusOnesByHost.get(guest.id) ?? [];
              // An import note like "Plus one of Franco" that never got linked
              // (host not on the list) still deserves to show.
              const noteHost = !inviter ? guest.notes?.match(/plus[\s-]*one\s+of\s+(.+)/i)?.[1]?.trim() : undefined;
              // What the search box looks through for this guest (see GuestSearch).
              const answerWord = (id: string) => ({ confirmed: "accepted", invited: "pending", declined: "declined", not_invited: "not invited" })[rsvpByGuestAndEvent.get(`${guest.id}:${id}`) ?? "not_invited"];
              const searchText = [
                guest.title,
                guestFullName(guest),
                guest.age_group === "child" || guest.age_group === "teen" ? guest.age_group : "adult",
                guest.tag,
                guest.email,
                guest.phone,
                guest.notes,
                inviter && `plus one of ${guestFullName(inviter)}`,
                ...plusOnes.map((p) => `plus one ${guestFullName(p)}`),
                stayLabel(guest.accommodation),
                ...(dietaryByGuest.get(guest.id) ?? []),
                guest.song_request,
                ...events.map((e) => `${e.name} ${answerWord(e.id)}`),
              ]
                .filter(Boolean)
                .join(" | ")
                .toLowerCase();
              return (
                <TableRow key={guest.id} data-guest-row="" data-search={searchText} data-digits={(guest.phone ?? "").replace(/\D/g, "")}>
                  <TableCell data-span="full" className="max-w-[18rem] font-medium whitespace-normal">
                    <div>{[guest.title, guestFullName(guest)].filter(Boolean).join(" ")}</div>
                    <AgeBadge key={`${guest.id}-${guest.age_group ?? "adult"}`} guestId={guest.id} ageGroup={ageGroupOf(guest)} />
                    {guest.tag && (
                      <Badge variant="outline" className="mt-1 mr-1 font-normal">
                        {guest.tag}
                      </Badge>
                    )}
                    {inviter && (
                      <Badge variant="secondary" className="mt-1 font-normal">
                        +1 of {guestFullName(inviter)}
                      </Badge>
                    )}
                    {noteHost && (
                      <Badge variant="secondary" className="mt-1 font-normal">
                        +1 of {noteHost} (not linked)
                      </Badge>
                    )}
                    {plusOnes.map((p) => (
                      <Badge key={p.id} className="mt-1 mr-1 font-normal">
                        +1 {guestFullName(p)}
                      </Badge>
                    ))}
                    {guest.plus_ones_allowed - plusOnes.length > 0 && (
                      <Badge variant="outline" className="mt-1 font-normal text-muted-foreground">
                        +{guest.plus_ones_allowed - plusOnes.length} not named yet
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell data-label="Contact" className="text-muted-foreground">
                    <div>{guest.email}</div>
                    <div>{guest.phone}</div>
                    {guest.last_emailed_at && (
                      <div className="text-xs">Emailed {formatDate(guest.last_emailed_at)}</div>
                    )}
                  </TableCell>
                  <TableCell data-label="Staying" className="text-muted-foreground">
                    {stayLabel(guest.accommodation) || <span className="opacity-50">&ndash;</span>}
                  </TableCell>
                  <TableCell data-label="Dietary requirements" className="max-w-[16rem] whitespace-normal">
                    {dietaryByGuest.get(guest.id)?.join("; ") ?? <span className="text-muted-foreground opacity-50">&ndash;</span>}
                  </TableCell>
                  <TableCell data-label="Song to dance to" className="max-w-[14rem] whitespace-normal">
                    {guest.song_request?.trim() || <span className="text-muted-foreground opacity-50">&ndash;</span>}
                  </TableCell>
                  {events.map((event) => (
                    <TableCell data-label={event.name} key={event.id}>
                      <RsvpCell
                        guestId={guest.id}
                        eventId={event.id}
                        status={rsvpByGuestAndEvent.get(`${guest.id}:${event.id}`) ?? "not_invited"}
                      />
                    </TableCell>
                  ))}
                  <TableCell data-span="full">
                    <div className="flex items-center gap-1">
                      {/* A plus-one shares their host's invitation, so only the host gets a link to send. */}
                      {!guest.plus_one_of && (
                      <RsvpLinkButton
                        guestId={guest.id}
                        token={guest.rsvp_token}
                        firstName={partyFirstNames([guest, ...plusOnes])}
                        email={guest.email}
                        phone={guest.phone}
                        responded={!!guest.rsvp_responded_at}
                      />
                      )}
                      <GuestFormDialog guests={guests} guest={guest} />
                      <DeleteGuestButton guestId={guest.id} guestName={guestFullName(guest)} />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {guests.length === 0 && (
              <TableRow>
                <TableCell colSpan={6 + events.length} className="py-10 text-center text-muted-foreground">
                  No guests yet. Add your first one above.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
