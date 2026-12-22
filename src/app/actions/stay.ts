"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/require-admin";
import { todayInLondon } from "@/lib/rsvp-deadline";
import type { Guest, GuestRsvp } from "@/lib/supabase/types";
import type { StayMessageRow, StayRow, StayStatus } from "@/lib/stay";
import type { RoomSelection } from "@/lib/rooms";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const SETUP = "The stay tables aren't set up yet. Run supabase/migrations/0017_stay_tracking.sql in Supabase.";

function fail(err: unknown): { ok: false; error: string } {
  const e = err as { message?: string; code?: string } | null;
  if (e?.code === "42P01" || e?.code === "PGRST205" || /stay_(households|messages)/.test(e?.message ?? "")) return { ok: false, error: SETUP };
  return { ok: false, error: e?.message || "Something went wrong." };
}

export interface StayData {
  guests: Guest[];
  rsvps: GuestRsvp[];
  tracking: StayRow[];
  messages: StayMessageRow[];
  selections: RoomSelection[]; // rooms guests have chosen on /rooms (empty until migration 0018 is run)
  today: string;
}

export async function loadStay(): Promise<Result<{ data: StayData }>> {
  try {
    await requireAdmin();
    const supabase = createServiceClient();
    const [guests, rsvps, tracking, messages] = await Promise.all([
      supabase.from("guests").select("*").order("first_name"),
      supabase.from("guest_rsvps").select("*"),
      supabase.from("stay_households").select("*"),
      supabase.from("stay_messages").select("*").order("sent_at", { ascending: false }),
    ]);
    for (const r of [guests, rsvps, tracking, messages]) if (r.error) throw r.error;
    // the room choices come from a later migration, so the page still works before it is run
    const rooms = await supabase.from("stay_room_selections").select("*");
    return {
      ok: true,
      data: {
        guests: (guests.data ?? []) as Guest[],
        rsvps: (rsvps.data ?? []) as GuestRsvp[],
        tracking: (tracking.data ?? []) as StayRow[],
        messages: (messages.data ?? []) as StayMessageRow[],
        selections: (rooms.error ? [] : rooms.data ?? []) as RoomSelection[],
        today: todayInLondon(),
      },
    };
  } catch (err) {
    return fail(err);
  }
}

export interface StayDraft {
  status: StayStatus;
  rooms: number;
  reference: string;
  notes: string;
}

export async function saveStayHousehold(hostId: string, d: StayDraft): Promise<Result> {
  try {
    await requireAdmin();
    if (!["not_booked", "booked", "cancelled"].includes(d.status)) return { ok: false, error: "Choose a booking status." };
    const rooms = Math.round(Number(d.rooms));
    if (!Number.isFinite(rooms) || rooms < 0 || rooms > 25) return { ok: false, error: "Rooms must be a whole number from 0 to 25." };
    const { error } = await createServiceClient()
      .from("stay_households")
      .upsert(
        { host_id: hostId, status: d.status, rooms, reference: (d.reference ?? "").slice(0, 120), notes: (d.notes ?? "").slice(0, 1000), updated_at: new Date().toISOString() },
        { onConflict: "host_id" }
      );
    if (error) throw error;
    revalidatePath("/stay");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// Records that the planner tapped WhatsApp for a household.
export async function logStayMessage(hostId: string, template: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createServiceClient().from("stay_messages").insert({ host_id: hostId, template: template.slice(0, 40) });
    if (error) throw error;
    revalidatePath("/stay");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
