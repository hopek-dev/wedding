import type { Guest, GuestRsvp } from "@/lib/supabase/types";
import { declinedEverywhere, partyFirstNames } from "@/lib/party";
import { formatOrdinalDate } from "@/lib/format";
import { normalizePhone } from "@/lib/whatsapp";
import { WEDDING } from "@/lib/site-content";
import { WEDDING_SITE_URL } from "@/lib/site";
import { NIGHT_BEFORE, NIGHT_BEFORE_ANSWER } from "@/lib/rooms";

// Households staying at Mulberry House: the people who chose it on their RSVP, grouped by invitation (the invited
// guest and their plus-ones). A household can ask for more than one room.

export const MULBERRY_ID = "mulberry-house";
export const VENUE_ROOMS = 25; // the rooms and cottages the venue holds for the wedding (see STAY.intro)

export type StayStatus = "not_booked" | "booked" | "cancelled";
export const STATUSES: Array<{ value: StayStatus; label: string; cls: string }> = [
  { value: "not_booked", label: "Not booked", cls: "bg-amber-100 text-amber-900" },
  { value: "booked", label: "Booked", cls: "bg-green-100 text-green-800" },
  { value: "cancelled", label: "Changed plans", cls: "bg-muted text-muted-foreground" },
];

export interface StayRow {
  host_id: string;
  status: StayStatus;
  rooms: number;
  reference: string;
  notes: string;
  updated_at: string;
}
export interface StayMessageRow {
  id: string;
  host_id: string;
  template: string;
  sent_at: string;
}

export interface StayHousehold {
  hostId: string;
  host: Guest;
  members: Guest[]; // everyone on the invitation, named
  stayers: Guest[]; // those who chose Mulberry House
  phone: string | null; // digits, from the host or else the first member with a number
  reply: "confirmed" | "awaiting"; // confirmed to any event, or still to answer
}

export const UNSURE_ID = "undecided"; // "Not sure yet" on the RSVP

export function buildStayHouseholds(guests: Guest[], rsvps: GuestRsvp[], pick: string = MULBERRY_ID): StayHousehold[] {
  const out = declinedEverywhere(rsvps);
  const status = new Map<string, "confirmed" | "awaiting">();
  for (const r of rsvps) {
    if (r.status === "confirmed") status.set(r.guest_id, "confirmed");
    else if (r.status === "invited" && status.get(r.guest_id) !== "confirmed") status.set(r.guest_id, "awaiting");
  }
  const byId = new Map(guests.map((g) => [g.id, g]));
  const houses = new Map<string, Guest[]>();
  for (const g of guests) {
    const key = g.plus_one_of && byId.has(g.plus_one_of) ? g.plus_one_of : g.id;
    houses.set(key, [...(houses.get(key) ?? []), g]);
  }
  const rows: StayHousehold[] = [];
  for (const [hostId, members] of houses) {
    const stayers = members.filter((m) => m.accommodation === pick && !out.has(m.id));
    if (stayers.length === 0) continue;
    const host = byId.get(hostId)!;
    const ordered = [host, ...members.filter((m) => m.id !== hostId)];
    const phone = ordered.map((m) => normalizePhone(m.phone)).find(Boolean) ?? null;
    const confirmed = stayers.some((m) => status.get(m.id) === "confirmed");
    rows.push({ hostId, host, members: ordered, stayers, phone, reply: confirmed ? "confirmed" : "awaiting" });
  }
  return rows.sort((a, b) => a.host.first_name.localeCompare(b.host.first_name));
}

// Households where someone is "not sure yet" and nobody in the household has settled on Mulberry House: the people to ask.
export function buildUnsureHouseholds(guests: Guest[], rsvps: GuestRsvp[]): StayHousehold[] {
  const settled = new Set(buildStayHouseholds(guests, rsvps).map((h) => h.hostId));
  return buildStayHouseholds(guests, rsvps, UNSURE_ID).filter((h) => !settled.has(h.hostId));
}

// ---------- messages ----------

export const TEMPLATES = [
  {
    key: "room_selection",
    label: "Choose your room",
    body:
      "Dear {first_name},\n\nYou can now choose your room to stay at Mulberry House on the night of {date} here:\n{rooms_link}\n\nIt only takes a couple of minutes: pick a room, add who is staying and any extras. Rooms are first come, first served, so please choose soon.\n\n*The night of the wedding* ({date}) is available to book now.\n*The night before* ({night_before}) depends on that night not being booked for another wedding, so we won't know until *{night_before_answer}*. You can ask for it when you choose your room, and we'll tell you as soon as we know. Your room is held for the wedding night either way. Check-in is from 2.00PM and check-out is by 10.00AM. As the ceremony starts before check-in, if you are booking to stay for only the wedding night, please keep your luggage in your car if you're driving. The venue can also keep it in a safe place for you to collect later.\n\nOnce we receive your booking details, we will share them with Mulberry House and they will email you a payment link.\n\nWith love,\nVanessa & Hope",
  },
  {
    key: "check_in",
    label: "Not sure where you're staying",
    body:
      "Dear {first_name},\n\nWe noticed you are not yet sure where you will be staying on {date}. If you intend to stay at the venue, please select your room by 15th January 2027:\n{rooms_link}\n\nRooms at Mulberry House are first come, first served. You can book the night of the wedding now; the night before ({night_before}) depends on another wedding not being booked, so we'll only know by {night_before_answer}. If you'll be staying somewhere else, or not staying overnight, you can tell us on the same page. You can also see other places to stay nearby here: {stay_link}\n\nWith love,\nVanessa & Hope",
  },
  {
    key: "reminder",
    label: "Room reminder",
    body:
      "Dear {first_name},\n\nA gentle reminder: you told us you'd like to stay at Mulberry House on the night of {date}, but we don't have your room choice yet. You can choose your room here:\n{rooms_link}\n\nIt only takes a couple of minutes: pick a room, add who is staying and any extras. Rooms are first come, first served, so please choose soon.\n\n*The night of the wedding* ({date}) is available to book now.\n*The night before* ({night_before}) depends on that night not being booked for another wedding, so we won't know until *{night_before_answer}*. You can ask for it when you choose your room, and we'll tell you as soon as we know. Your room is held for the wedding night either way. Check-in is from 2.00PM and check-out is by 10.00AM. As the ceremony starts before check-in, if you are booking to stay for only the wedding night, please keep your luggage in your car if you're driving. The venue can also keep it in a safe place for you to collect later.\n\nOnce we receive your booking details, we will share them with Mulberry House and they will email you a payment link.\n\nIf your plans have changed, just let us know.\n\nWith love,\nVanessa & Hope",
  },
  {
    key: "booked_thanks",
    label: "Room confirmed",
    body:
      "Dear {first_name},\n\nThank you for choosing your room at Mulberry House for {date}. We're so glad you'll be staying with us.\n\nPlease arrive by *12.30PM* for the ceremony. Check-in is from 2.00PM and check-out is by 10.00AM, with breakfast from 8.30 to 10.00AM. If you're driving, you can keep your luggage in your car; otherwise the venue will keep it in a safe place and you can collect it later. If you asked for the night before, we'll confirm by {night_before_answer} whether it's possible (it depends on that night not being booked for another wedding). If anything changes, let us know.\n\nWith love,\nVanessa & Hope",
  },
  { key: "custom", label: "Write my own", body: "Dear {first_name},\n\n" },
] as const;
export type TemplateKey = (typeof TEMPLATES)[number]["key"];
export const templateLabel = (key: string) => TEMPLATES.find((t) => t.key === key)?.label ?? key;

export function renderStayMessage(body: string, h: Pick<StayHousehold, "members" | "host">) {
  const date = formatOrdinalDate(new Date(`${WEDDING.date}T00:00:00Z`), { weekday: "long", month: "long", year: "numeric", timeZone: "UTC" });
  return body
    .replaceAll("{first_name}", partyFirstNames(h.members))
    .replaceAll("{night_before_answer}", NIGHT_BEFORE_ANSWER)
    .replaceAll("{night_before}", NIGHT_BEFORE)
    .replaceAll("{date}", date)
    .replaceAll("{stay_link}", `${WEDDING_SITE_URL}/places-to-stay?g=${h.host.rsvp_token}`)
    .replaceAll("{rooms_link}", `${WEDDING_SITE_URL}/rooms/${h.host.rsvp_token}`)
    .trim();
}
