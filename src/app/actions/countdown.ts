"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/require-admin";
import { formatDeadline, todayInLondon } from "@/lib/rsvp-deadline";
import {
  AUDIENCES,
  DEFAULT_MESSAGES,
  LINK_KEYS,
  sendDateOf,
  type CountdownDraft,
  type CountdownMessage,
  type CountdownSend,
  type LinkKey,
  type PartyGuest,
} from "@/lib/countdown";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const SETUP = "The countdown tables aren't set up yet. Run supabase/migrations/0016_countdown_messages.sql in Supabase.";

function fail(err: unknown): { ok: false; error: string } {
  const e = err as { message?: string; code?: string } | null;
  if (e?.code === "42P01" || e?.code === "PGRST205" || /countdown_/.test(e?.message ?? "")) return { ok: false, error: SETUP };
  return { ok: false, error: e?.message || "Something went wrong." };
}

export interface CountdownData {
  messages: CountdownMessage[];
  sends: CountdownSend[];
  guests: PartyGuest[];
  rsvps: Array<{ guest_id: string; status: string }>;
  deadline: string | null; // already written out, e.g. "15th February 2027"
  today: string;
}

export async function loadCountdown(): Promise<Result<{ data: CountdownData }>> {
  try {
    await requireAdmin();
    const supabase = createServiceClient();
    const [messages, sends, guests, rsvps, settings] = await Promise.all([
      supabase.from("countdown_messages").select("*"),
      supabase.from("countdown_sends").select("message_id,guest_id,sent_at"),
      supabase.from("guests").select("id,title,first_name,last_name,phone,plus_one_of,rsvp_token,rsvp_responded_at").order("first_name"),
      supabase.from("guest_rsvps").select("guest_id,status"),
      supabase.from("app_settings").select("value").eq("key", "rsvp_deadline").maybeSingle(),
    ]);
    for (const r of [messages, sends, guests, rsvps]) if (r.error) throw r.error;
    const raw = settings.data?.value as string | null | undefined;
    return {
      ok: true,
      data: {
        messages: ((messages.data ?? []) as CountdownMessage[]).sort((a, b) => sendDateOf(a).localeCompare(sendDateOf(b))),
        sends: (sends.data ?? []) as CountdownSend[],
        guests: (guests.data ?? []) as PartyGuest[],
        rsvps: (rsvps.data ?? []) as CountdownData["rsvps"],
        deadline: raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? formatDeadline(raw) : null,
        today: todayInLondon(),
      },
    };
  } catch (err) {
    return fail(err);
  }
}

function validate(input: CountdownDraft): { ok: true; row: CountdownDraft } | { ok: false; error: string } {
  const title = input.title?.trim();
  const body = input.body?.trim();
  if (!title) return { ok: false, error: "Give the message a name so you can find it." };
  if (!body) return { ok: false, error: "The message is empty." };
  const hasDays = input.days_before !== null && input.days_before !== undefined;
  const hasDate = !!input.send_on;
  if (hasDays === hasDate) return { ok: false, error: "Choose when it goes: a number of days before the wedding, or a date." };
  if (hasDays && (!Number.isInteger(input.days_before) || input.days_before! < 0 || input.days_before! > 730)) return { ok: false, error: "Days before the wedding must be a whole number from 0 to 730." };
  if (hasDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.send_on!)) return { ok: false, error: "Choose a valid date." };
  if (!AUDIENCES.some((a) => a.value === input.audience)) return { ok: false, error: "Choose who it goes to." };
  return {
    ok: true,
    row: {
      title: title.slice(0, 80),
      days_before: hasDays ? input.days_before : null,
      send_on: hasDate ? input.send_on : null,
      body: body.slice(0, 4000),
      links: (input.links ?? []).filter((k): k is LinkKey => (LINK_KEYS as readonly string[]).includes(k)),
      audience: input.audience,
      enabled: !!input.enabled,
    },
  };
}

export async function saveCountdownMessage(id: string | null, input: CountdownDraft): Promise<Result> {
  try {
    await requireAdmin();
    const v = validate(input);
    if (!v.ok) return v;
    const supabase = createServiceClient();
    if (id) {
      const { error } = await supabase.from("countdown_messages").update({ ...v.row, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("countdown_messages").insert(v.row);
      if (error) throw error;
    }
    revalidatePath("/countdown");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteCountdownMessage(id: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createServiceClient().from("countdown_messages").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/countdown");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// Adds the standard run of messages, leaving out any whose date has already passed.
export async function addStandardCountdown(): Promise<Result<{ added: number }>> {
  try {
    await requireAdmin();
    const supabase = createServiceClient();
    const { data: existing, error: e1 } = await supabase.from("countdown_messages").select("title");
    if (e1) throw e1;
    const have = new Set((existing ?? []).map((r) => r.title as string));
    const today = todayInLondon();
    const rows = DEFAULT_MESSAGES.filter((d) => !have.has(d.title) && sendDateOf(d) >= today);
    if (rows.length) {
      const { error } = await supabase.from("countdown_messages").insert(rows);
      if (error) throw error;
    }
    revalidatePath("/countdown");
    return { ok: true, added: rows.length };
  } catch (err) {
    return fail(err);
  }
}

// Records that a guest's message was sent (the planner tapped WhatsApp), or takes that back.
export async function setCountdownSent(messageId: string, guestId: string, sent: boolean): Promise<Result> {
  try {
    await requireAdmin();
    const supabase = createServiceClient();
    if (sent) {
      const { error } = await supabase
        .from("countdown_sends")
        .upsert({ message_id: messageId, guest_id: guestId, sent_at: new Date().toISOString() }, { onConflict: "message_id,guest_id" });
      if (error) throw error;
    } else {
      const { error } = await supabase.from("countdown_sends").delete().eq("message_id", messageId).eq("guest_id", guestId);
      if (error) throw error;
    }
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
