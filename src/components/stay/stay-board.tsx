"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BedDouble, ChevronDown, ChevronUp, Copy, MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { logStayMessage, saveStayHousehold, type StayData } from "@/app/actions/stay";
import { adminReleaseRoom } from "@/app/actions/rooms";
import { AREAS, BOOKABLE_ROOMS, NIGHT_BEFORE_ANSWER, ROOMS, estimateTotal, roomById, type RoomSelection } from "@/lib/rooms";
import { STATUSES, TEMPLATES, buildStayHouseholds, buildUnsureHouseholds, renderStayMessage, templateLabel, type StayHousehold, type StayRow, type StayStatus, type TemplateKey } from "@/lib/stay";
import { formatPhone, whatsappLink } from "@/lib/whatsapp";
import { partyFirstNames, partyFullName } from "@/lib/party";
import { guestFullName } from "@/lib/supabase/types";

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm";
const FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "no_room", label: "No room chosen" },
  { key: "not_booked", label: "Not booked" },
  { key: "booked", label: "Booked" },
  { key: "not_messaged", label: "Not messaged yet" },
  { key: "awaiting", label: "Awaiting RSVP" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

function Row({
  h,
  track,
  messages,
  rooms,
  unsure = false,
}: {
  unsure?: boolean;
  h: StayHousehold;
  track: StayRow | undefined;
  messages: Array<{ template: string; sent_at: string }>;
  rooms: RoomSelection[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<StayStatus>(track?.status ?? "not_booked");
  const [reference, setReference] = useState(track?.reference ?? "");
  const [notes, setNotes] = useState(track?.notes ?? "");
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<TemplateKey>(unsure ? "check_in" : status === "booked" ? "booked_thanks" : messages.length ? "reminder" : "room_selection");
  const [text, setText] = useState(() => renderStayMessage(TEMPLATES.find((t) => t.key === template)!.body, h));

  async function save(next: Partial<{ status: StayStatus; reference: string; notes: string }> = {}) {
    const r = await saveStayHousehold(h.hostId, {
      status: next.status ?? status,
      rooms: track?.rooms ?? 1,
      reference: next.reference ?? reference,
      notes: next.notes ?? notes,
    });
    if (!r.ok) return toast.error(r.error);
    router.refresh();
  }

  function pick(key: TemplateKey) {
    setTemplate(key);
    setText(renderStayMessage(TEMPLATES.find((t) => t.key === key)!.body, h));
  }

  // window.open has to run synchronously inside the click, or the browser blocks it as a pop-up.
  function send() {
    if (!h.phone) return;
    window.open(whatsappLink(h.phone, text), "_blank", "noopener,noreferrer");
    logStayMessage(h.hostId, template).then((r) => (r.ok ? router.refresh() : toast.error("Opened WhatsApp, but couldn't record it as sent.")));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Message copied");
    } catch {
      toast.error("Couldn't copy the message");
    }
  }

  async function release(roomId: string) {
    if (!confirm(`Remove ${roomById(roomId)?.name ?? "this room"} from ${names}? The room becomes free for other guests to choose.`)) return;
    const r = await adminReleaseRoom(roomId);
    if (!r.ok) return toast.error(r.error);
    router.refresh();
  }

  const last = messages[0];
  const current = STATUSES.find((s) => s.value === status)!;
  const names = h.members.length > 1 ? partyFullName(h.members) : guestFullName(h.host);
  const stayerNames = h.stayers.map((g) => g.first_name).join(", ");

  return (
    <article className="rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-medium">{names}</h3>
            {unsure ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Not sure yet</span> : <span className={`rounded-full px-2 py-0.5 text-xs ${current.cls}`}>{current.label}</span>}
            {h.reply === "awaiting" && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">RSVP awaited</span>}
          </div>
          <p className="text-sm text-muted-foreground">
            {unsure ? `${h.stayers.length} not sure yet` : `${h.stayers.length} staying`}{h.stayers.length < h.members.length ? ` (${stayerNames})` : ""}
            {h.phone ? ` · ${formatPhone(h.phone)}` : " · no phone number"}
          </p>
          {!unsure && <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
            {rooms.length === 0 ? (
              <span className="text-muted-foreground">No room chosen yet</span>
            ) : (
              rooms.map((r) => (
                <span key={r.room_id} className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5">
                  {roomById(r.room_id)?.name ?? r.room_id}
                  <button type="button" aria-label={`Remove ${roomById(r.room_id)?.name}`} onClick={() => release(r.room_id)} className="text-muted-foreground hover:text-foreground">
                    <X className="size-3" />
                  </button>
                </span>
              ))
            )}
          </p>}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {last ? `Last message: ${templateLabel(last.template)}, ${day(last.sent_at)}${messages.length > 1 ? ` (${messages.length} sent)` : ""}` : "No message sent yet"}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setOpen(!open)}>
          <MessageCircle className="size-4" /> Message {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </Button>
      </div>

      {!unsure && <div className="mt-3 grid gap-2 sm:grid-cols-[10rem_1fr_1fr]">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Booking
          <select
            className={selectCls}
            value={status}
            onChange={(e) => {
              const v = e.target.value as StayStatus;
              setStatus(v);
              save({ status: v });
            }}
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Booking reference / room
          <Input value={reference} onChange={(e) => setReference(e.target.value)} onBlur={() => save()} placeholder="Optional" />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Notes
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => save()} placeholder="Optional" />
        </label>
      </div>}

      {open && (
        <div className="mt-4 grid gap-3 border-t pt-4">
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Message</span>
            <select className={selectCls} value={template} onChange={(e) => pick(e.target.value as TemplateKey)}>
              {TEMPLATES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="text-xs text-muted-foreground">You can change the words before sending. Tap WhatsApp to open it, ready to send, for {partyFirstNames(h.members)}; it is logged as sent when you tap.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={send} disabled={!h.phone}>
              <MessageCircle className="size-4" /> WhatsApp
            </Button>
            <Button variant="outline" onClick={copy}>
              <Copy className="size-4" /> Copy
            </Button>
            {!h.phone && <span className="self-center text-xs text-muted-foreground">Add a phone number on the Guests page to send on WhatsApp.</span>}
          </div>
        </div>
      )}
    </article>
  );
}

const gbp = (n: number | null) => (n === null ? "" : `£${n.toFixed(2)}`);

// The rooms guests have chosen, in the order and columns of the venue's rooming list, to copy into their form.
function RoomingList({ selections }: { selections: RoomSelection[] }) {
  const chosen = new Map(selections.map((x) => [x.room_id, x]));
  const rows = ROOMS.filter((r) => !r.reserved && chosen.has(r.id)).map((room) => {
    const c = chosen.get(room.id)!;
    return {
      area: AREAS.find((a) => a.id === room.area)?.label ?? "",
      cells: [
        `${room.type} (${room.name})`,
        c.guest_names,
        c.phone,
        c.email,
        room.capacityText,
        room.extraBed ? String(c.children) : "",
        String(c.cots),
        estimateTotal(room, c) === null ? "" : gbp(estimateTotal(room, c)),
        [c.night_before ? "Night before requested" : "", c.early_checkin ? "Early check-in requested" : "", c.ramp ? "Needs ramp" : "", c.dogs ? `${c.dogs} dog${c.dogs === 1 ? "" : "s"}` : "", c.notes].filter(Boolean).join("; "),
      ],
    };
  });
  const heads = ["ROOM", "GUESTS NAMES", "GUESTS CONTACT NO.", "GUESTS EMAIL", "MAXIMUM ROOM CAPACITY", "Z-BEDS / SOFA BED (children)", "TRAVEL COTS", "ROOM RATE incl. B&B and extras", "NOTES"];
  const early = selections.filter((x) => x.early_checkin).length;
  const before = selections.filter((x) => x.night_before).length;

  async function copy() {
    const text = [heads, ...rows.map((r) => r.cells)].map((r) => r.map((c) => c.replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Rooming list copied. Paste it into the venue's form.");
    } catch {
      toast.error("Couldn't copy the list");
    }
  }

  return (
    <section className="grid gap-3 rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-medium">Rooming list for Mulberry House</h2>
          <p className="text-sm text-muted-foreground">
            {rows.length} room{rows.length === 1 ? "" : "s"} chosen so far{early > 0 ? ` · ${early} asked for early check-in (the venue allows three rooms)` : ""}{before > 0 ? ` · ${before} asked for the night before (venue answer due ${NIGHT_BEFORE_ANSWER})` : ""}. Guests choose on their own page; copy this when you are ready to send the list to the venue.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={copy} disabled={rows.length === 0}>
          <Copy className="size-4" /> Copy rooming list
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No rooms chosen yet. Message guests with &ldquo;Choose your room&rdquo; to send them their link.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                {heads.map((h) => (
                  <th key={h} className="px-2 py-1.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.cells[0]} className="border-t align-top">
                  {r.cells.map((c, i) => (
                    <td key={i} className="px-2 py-1.5">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function StayBoard({ data }: { data: StayData }) {
  const [filter, setFilter] = useState<Filter>("all");
  const households = useMemo(() => buildStayHouseholds(data.guests, data.rsvps), [data.guests, data.rsvps]);
  const trackBy = useMemo(() => new Map(data.tracking.map((t) => [t.host_id, t])), [data.tracking]);
  const msgsBy = useMemo(() => {
    const m = new Map<string, Array<{ template: string; sent_at: string }>>();
    for (const x of data.messages) m.set(x.host_id, [...(m.get(x.host_id) ?? []), x]); // newest first already
    return m;
  }, [data.messages]);

  const roomsBy = useMemo(() => {
    const m = new Map<string, RoomSelection[]>();
    for (const x of data.selections) m.set(x.host_id, [...(m.get(x.host_id) ?? []), x]);
    return m;
  }, [data.selections]);
  const unsure = useMemo(() => buildUnsureHouseholds(data.guests, data.rsvps), [data.guests, data.rsvps]);
  const unsureToAsk = unsure.filter((h) => !msgsBy.has(h.hostId));
  const statusOf = (h: StayHousehold): StayStatus => trackBy.get(h.hostId)?.status ?? "not_booked";
  const guestsTotal = households.reduce((n, h) => n + h.stayers.length, 0);
  const booked = households.filter((h) => statusOf(h) === "booked");
  const toBook = households.filter((h) => statusOf(h) === "not_booked");
  const notMessaged = households.filter((h) => !msgsBy.has(h.hostId));
  const roomsChosen = data.selections.length;
  const noRoomYet = households.filter((h) => statusOf(h) !== "cancelled" && !roomsBy.has(h.hostId));

  const shown = households.filter((h) => {
    if (filter === "no_room") return statusOf(h) !== "cancelled" && !roomsBy.has(h.hostId);
    if (filter === "not_booked") return statusOf(h) === "not_booked";
    if (filter === "booked") return statusOf(h) === "booked";
    if (filter === "not_messaged") return !msgsBy.has(h.hostId);
    if (filter === "awaiting") return h.reply === "awaiting";
    return true;
  });
  const countFor = (f: Filter) =>
    f === "all" ? households.length : f === "no_room" ? noRoomYet.length : f === "not_booked" ? toBook.length : f === "booked" ? booked.length : f === "not_messaged" ? notMessaged.length : households.filter((h) => h.reply === "awaiting").length;

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Households", households.length, `${guestsTotal} guest${guestsTotal === 1 ? "" : "s"} staying`],
          ["Rooms chosen", roomsChosen, `of ${BOOKABLE_ROOMS} the venue holds for guests`],
          ["No room yet", noRoomYet.length, "households still to choose"],
          ["Booked", booked.length, "households you've marked booked"],
        ].map(([label, value, sub]) => (
          <div key={label as string} className="rounded-md border bg-card p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
            <div className="text-xs text-muted-foreground">{sub}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${filter === f.key ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}
          >
            {f.label} <span className="tabular-nums opacity-70">{countFor(f.key)}</span>
          </button>
        ))}
      </div>

      {households.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <BedDouble className="size-4" /> Nobody has chosen Mulberry House yet. Guests choose where they are staying on their RSVP.
        </p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">No households match this view.</p>
      ) : (
        shown.map((h) => <Row key={h.hostId} h={h} track={trackBy.get(h.hostId)} messages={msgsBy.get(h.hostId) ?? []} rooms={roomsBy.get(h.hostId) ?? []} />)
      )}

      {unsure.length > 0 && (
        <section className="grid gap-3">
          <div>
            <h2 className="text-lg font-medium">Not sure yet</h2>
            <p className="text-sm text-muted-foreground">
              {unsure.length} household{unsure.length === 1 ? "" : "s"} said &ldquo;Not sure yet&rdquo; for where they are staying{unsureToAsk.length > 0 ? ` · ${unsureToAsk.length} not asked yet` : ""}. Message them to ask if they&apos;d like a room. When they choose one they move up to the list above.
            </p>
          </div>
          {unsure.map((h) => (
            <Row key={h.hostId} unsure h={h} track={undefined} messages={msgsBy.get(h.hostId) ?? []} rooms={[]} />
          ))}
        </section>
      )}

      <RoomingList selections={data.selections} />
    </div>
  );
}
