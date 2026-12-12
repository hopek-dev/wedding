import { WEDDING } from "@/lib/site-content";
import { formatOrdinalDate } from "@/lib/format";
import { normalizePhone } from "@/lib/whatsapp";
import { partyFirstNames } from "@/lib/party";
import type { Guest } from "@/lib/supabase/types";

// Countdown messages: WhatsApp messages the planner sends on set dates before the wedding. Types, dates, who gets
// each one, the standard messages and how a message is written out for a guest. Pure code, no database, so the
// planner page can use it directly.

export type Audience = "not_declined" | "everyone" | "not_replied" | "attending";

export const AUDIENCES: Array<{ value: Audience; label: string }> = [
  { value: "not_declined", label: "Everyone except those who declined" },
  { value: "everyone", label: "Everyone" },
  { value: "not_replied", label: "Guests who haven't replied" },
  { value: "attending", label: "Guests who are coming" },
];

// The pages a message can point guests to. "rsvp" is each guest's own link.
export const LINK_KEYS = ["rsvp", "schedule", "gifts", "faq", "travel", "stay", "story"] as const;
export type LinkKey = (typeof LINK_KEYS)[number];

export const LINKS: Record<LinkKey, { label: string; path: string; blurb: string }> = {
  rsvp: { label: "Your RSVP", path: "/rsvp", blurb: "Reply, or check and update your details" },
  schedule: { label: "The schedule", path: "/schedule", blurb: "The plan for the day, with arrival at 12.30PM" },
  gifts: { label: "Our gift list", path: "/gift-list", blurb: "If you'd like to give us something" },
  faq: { label: "Questions & answers", path: "/qa", blurb: "Dress code, timings and everything else" },
  travel: { label: "Getting there", path: "/travel", blurb: "Directions, trains and parking" },
  stay: { label: "Places to stay", path: "/places-to-stay", blurb: "Hotels and rooms nearby" },
  story: { label: "Our story", path: "/our-story", blurb: "How it all began" },
};

export interface CountdownMessage {
  id: string;
  title: string;
  days_before: number | null;
  send_on: string | null;
  body: string;
  links: LinkKey[];
  audience: Audience;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export type CountdownDraft = Pick<CountdownMessage, "title" | "days_before" | "send_on" | "body" | "links" | "audience" | "enabled">;

export interface CountdownSend {
  message_id: string;
  guest_id: string;
  sent_at: string;
}

// ---------- dates (London calendar dates, YYYY-MM-DD) ----------

export function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function sendDateOf(m: Pick<CountdownMessage, "days_before" | "send_on">) {
  return m.send_on ?? addDays(WEDDING.date, -(m.days_before ?? 0));
}

export function formatDay(ymd: string) {
  return formatOrdinalDate(new Date(`${ymd}T00:00:00Z`), { weekday: "short", month: "short", year: "numeric", timeZone: "UTC" });
}

const daysText = (n: number) => `${Math.max(n, 0)} ${n === 1 ? "day" : "days"}`;

// "sent": everyone has had it. "due": its date has come (or passed) and some guests haven't had it. "upcoming": still to come.
export type MessageState = "sent" | "off" | "due" | "upcoming";

export function messageState(m: CountdownMessage, today: string, progress: { total: number; sent: number }): MessageState {
  if (progress.total > 0 && progress.sent >= progress.total) return "sent";
  if (!m.enabled) return "off";
  return sendDateOf(m) <= today ? "due" : "upcoming";
}

// ---------- who gets a message ----------

// One WhatsApp message goes to each invitation: the invited guest and their plus-ones together, to the invited
// guest's phone (a plus-one answers through the host's link, as on the Invitations page).
export type PartyGuest = Pick<Guest, "id" | "title" | "first_name" | "last_name" | "phone" | "plus_one_of" | "rsvp_token" | "rsvp_responded_at">;

export interface Party {
  host: PartyGuest;
  members: PartyGuest[]; // the host first, then plus-ones
  phone: string | null; // digits for WhatsApp, null when the number is missing or unusable
}

export function buildParties(guests: PartyGuest[]): Party[] {
  return guests
    .filter((g) => !g.plus_one_of)
    .map((host) => ({ host, members: [host, ...guests.filter((g) => g.plus_one_of === host.id)], phone: normalizePhone(host.phone) }));
}

export interface Recipients {
  send: Party[]; // everyone in the audience who has a phone number
  noPhone: number;
  duplicates: number; // share a phone number with an earlier invitation (a couple), so they are messaged once
}

export function pickRecipients(parties: Party[], rsvps: Array<{ guest_id: string; status: string }>, audience: Audience): Recipients {
  const confirmed = new Set(rsvps.filter((r) => r.status === "confirmed").map((r) => r.guest_id));
  const wants = (p: Party) => {
    const replied = !!p.host.rsvp_responded_at;
    const coming = p.members.some((m) => confirmed.has(m.id));
    switch (audience) {
      case "everyone":
        return true;
      case "attending":
        return coming;
      case "not_replied":
        return !replied;
      default:
        return !replied || coming; // not_declined
    }
  };
  const out: Recipients = { send: [], noPhone: 0, duplicates: 0 };
  const seen = new Set<string>();
  for (const p of parties) {
    if (!wants(p)) continue;
    if (!p.phone) {
      out.noPhone++;
      continue;
    }
    if (seen.has(p.phone)) {
      out.duplicates++;
      continue;
    }
    seen.add(p.phone);
    out.send.push(p);
  }
  return out;
}

// ---------- the standard messages ----------

const SIGN_OFF = "\n\nWith love,\nVanessa & Hope";
const RSVP_LINE = "If you haven't replied yet, please RSVP by {deadline}. It only takes a minute, and you can tell us about dietary needs and song requests while you're there.";

export const DEFAULT_MESSAGES: CountdownDraft[] = [
  {
    title: "3 months to go",
    days_before: 90,
    send_on: null,
    body:
      "Dear {first_name},\n\n*{days} to go!* We'll be celebrating our wedding at Mulberry House in Essex on {date}, and we can't wait to share the day with you.\n\n" +
      RSVP_LINE +
      "\n\nMulberry House is in the Essex countryside, so if you're travelling from further afield, now is a good time to look at where to stay and book early." +
      SIGN_OFF,
    links: ["rsvp", "stay", "travel"],
    audience: "not_declined",
    enabled: true,
  },
  {
    title: "2 months to go",
    days_before: 60,
    send_on: null,
    body:
      "Dear {first_name},\n\n*{days} to go!* Here's where everything lives, so you can find it whenever you need it.\n\nThe schedule has the plan for the day. Please arrive by *12.30PM* so you're settled before the ceremony begins at 1.00PM. Our Q & A covers the dress code (any colour except white, beige, ivory or cream) and the other questions we get asked most.\n\nYour presence is the best gift we could ask for. If you'd like to give something as well, our gift list is there for you." +
      SIGN_OFF,
    links: ["schedule", "faq", "gifts"],
    audience: "not_declined",
    enabled: true,
  },
  {
    title: "1 month to go",
    days_before: 30,
    send_on: null,
    body:
      "Dear {first_name},\n\n*{days} to go!* It's starting to feel very real.\n\nIf you're still working out how to get to Mulberry House, the travel page has directions and train information, and there's plenty of parking at the venue. If you need a room, please book soon as places nearby fill up.\n\n" +
      RSVP_LINE +
      SIGN_OFF,
    links: ["rsvp", "travel", "stay", "faq"],
    audience: "not_declined",
    enabled: true,
  },
  {
    title: "2 weeks to go",
    days_before: 14,
    send_on: null,
    body:
      "Dear {first_name},\n\n*{days} to go!* A few things worth knowing before the day:\n\nPlease arrive by *12.30PM*. The ceremony begins at 1.00PM, followed by photographs, the reception and dancing into the night.\n\nYou can add the day to your calendar from the schedule page. The weather in England can be unpredictable, so please bring a light jacket or wrap, and ladies, please steer clear of stiletto heels as there are grassy and uneven spots to cross." +
      SIGN_OFF,
    links: ["schedule", "travel", "faq"],
    audience: "attending",
    enabled: true,
  },
  {
    title: "1 week to go",
    days_before: 7,
    send_on: null,
    body:
      "Dear {first_name},\n\n*One week to go!* The details you'll want to hand:\n\nArrival: *12.30PM* at Mulberry House, Chelmsford Road, High Ongar, Essex CM5 9NL.\nCeremony: 1.00PM.\n\nIf you're driving, please leave plenty of time for traffic, and remember there's plenty of parking at the venue." +
      SIGN_OFF,
    links: ["schedule", "travel"],
    audience: "attending",
    enabled: true,
  },
  {
    title: "2 days to go",
    days_before: 2,
    send_on: null,
    body: "Dear {first_name},\n\nWe can hardly believe it: only *{days}* until the wedding.\n\nPlease arrive by *12.30PM* on {date}. Safe travels, and we can't wait to celebrate with you." + SIGN_OFF,
    links: ["schedule", "travel"],
    audience: "attending",
    enabled: true,
  },
];

// ---------- writing a message ----------

export interface MessageContext {
  origin: string; // the public website address, no trailing slash
  today: string; // YYYY-MM-DD, London
  deadline: string | null; // the RSVP deadline written out ("15th February 2027"), or null
}

function fill(template: string, vars: Record<string, string>) {
  // With no deadline set, any line that mentions it is dropped rather than reading "RSVP by ".
  const lines = vars.deadline ? template.split("\n") : template.split("\n").filter((l) => !l.includes("{deadline}"));
  let out = lines.join("\n").replace(/\n{3,}/g, "\n\n");
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, v);
  return out.trim();
}

export function linkUrl(key: LinkKey, host: Pick<PartyGuest, "rsvp_token">, origin: string) {
  return key === "rsvp" ? `${origin}/rsvp/${host.rsvp_token}` : `${origin}${LINKS[key].path}`;
}

// The text that goes into WhatsApp: the message, then each chosen page on its own line (WhatsApp makes the
// addresses tappable).
export function renderCountdownMessage(m: Pick<CountdownDraft, "body" | "links">, party: Pick<Party, "host" | "members">, ctx: MessageContext) {
  const vars = {
    first_name: partyFirstNames(party.members),
    days: daysText(daysBetween(ctx.today, WEDDING.date)),
    date: formatOrdinalDate(new Date(`${WEDDING.date}T00:00:00Z`), { weekday: "long", month: "long", year: "numeric", timeZone: "UTC" }),
    deadline: ctx.deadline ?? "",
  };
  const links = m.links.filter((k) => k in LINKS).map((k) => `*${LINKS[k].label}*\n${linkUrl(k, party.host, ctx.origin)}`);
  return [fill(m.body, vars), ...links].join("\n\n");
}
