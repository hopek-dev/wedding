"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/require-admin";
import { declinedEverywhere } from "@/lib/party";
import { checkChoice, roomById, type RoomChoice, type RoomSelection } from "@/lib/rooms";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const SETUP = "Room choosing isn't set up yet. Please try again soon.";
const ADMIN_SETUP = "The room tables aren't set up yet. Run supabase/migrations/0018_stay_rooms.sql in Supabase.";

function fail(err: unknown, admin = false): { ok: false; error: string } {
  const e = err as { message?: string; code?: string } | null;
  if (e?.code === "42P01" || e?.code === "PGRST205" || /stay_room_selections/.test(e?.message ?? "")) return { ok: false, error: admin ? ADMIN_SETUP : SETUP };
  return { ok: false, error: e?.message || "Something went wrong." };
}

const TOKEN = /^[a-f0-9]{8,64}$/i;

// The household behind a guest's personal link: the invited guest, whoever they brought, and whether they can choose.
async function householdFor(token: string) {
  if (!TOKEN.test(token)) return null;
  const supabase = createServiceClient();
  const { data: me } = await supabase.from("guests").select("id,plus_one_of").eq("rsvp_token", token).maybeSingle();
  if (!me) return null;
  const hostId = (me.plus_one_of as string | null) ?? (me.id as string);
  const { data: members } = await supabase
    .from("guests")
    .select("id,first_name,last_name,phone,email,accommodation,plus_one_of")
    .or(`id.eq.${hostId},plus_one_of.eq.${hostId}`);
  const list = members ?? [];
  const { data: rsvps } = await supabase.from("guest_rsvps").select("guest_id,status").in("guest_id", list.map((m) => m.id as string));
  const out = declinedEverywhere(rsvps ?? []);
  const host = list.find((m) => m.id === hostId);
  if (!host) return null;
  return { hostId, host, members: list, allDeclined: list.every((m) => out.has(m.id as string)) };
}

export interface RoomPickerData {
  firstNames: string[];
  stayingNames: string[]; // who said they'd stay at Mulberry House, for filling in the form
  phone: string;
  email: string;
  mine: RoomSelection[];
  takenIds: string[]; // held by other households
  canChoose: boolean;
  plan: string; // what they've told us so far: mulberry-house, undecided, elsewhere, not-staying, or another place
}

export async function getRoomPicker(token: string): Promise<Result<{ data: RoomPickerData }>> {
  try {
    const house = await householdFor(token);
    if (!house) return { ok: false, error: "We couldn't find that link. Please use the personal link we sent you." };
    const { data: rows, error } = await createServiceClient().from("stay_room_selections").select("*");
    if (error) throw error;
    const all = (rows ?? []) as RoomSelection[];
    const staying = house.members.filter((m) => m.accommodation === "mulberry-house");
    const named = (staying.length ? staying : house.members.slice(0, 1)).map((m) => [m.first_name, m.last_name].filter(Boolean).join(" "));
    return {
      ok: true,
      data: {
        firstNames: house.members.map((m) => m.first_name as string),
        stayingNames: named,
        phone: ((house.host.phone as string | null) ?? house.members.find((m) => m.phone)?.phone ?? "") as string,
        email: ((house.host.email as string | null) ?? house.members.find((m) => m.email)?.email ?? "") as string,
        mine: all.filter((r) => r.host_id === house.hostId),
        takenIds: all.filter((r) => r.host_id !== house.hostId).map((r) => r.room_id),
        canChoose: !house.allDeclined,
        plan: house.members.some((m) => m.accommodation === "mulberry-house")
          ? "mulberry-house"
          : house.members.some((m) => m.accommodation === "undecided")
            ? "undecided"
            : ((house.host.accommodation as string | null) ?? house.members.find((m) => m.accommodation)?.accommodation ?? "") as string,
      },
    };
  } catch (err) {
    return fail(err);
  }
}

export async function chooseRoom(token: string, roomId: string, choice: RoomChoice): Promise<Result> {
  try {
    const house = await householdFor(token);
    if (!house) return { ok: false, error: "We couldn't find that link." };
    if (house.allDeclined) return { ok: false, error: "You've told us you can't make it, so rooms can't be chosen from this link. Please get in touch if that has changed." };
    const room = roomById(roomId);
    if (!room) return { ok: false, error: "That room doesn't exist." };
    const clean: RoomChoice = {
      guest_names: String(choice.guest_names ?? "").trim().slice(0, 200),
      phone: String(choice.phone ?? "").trim().slice(0, 40),
      email: String(choice.email ?? "").trim().slice(0, 120),
      adults: Number(choice.adults),
      children: Number(choice.children),
      cots: Number(choice.cots),
      dogs: Number(choice.dogs),
      ramp: !!choice.ramp && room.area.startsWith("courtyard"),
      early_checkin: !!choice.early_checkin,
      night_before: !!choice.night_before,
      notes: String(choice.notes ?? "").trim().slice(0, 500),
    };
    const problem = checkChoice(room, clean);
    if (problem) return { ok: false, error: problem };

    const supabase = createServiceClient();
    const { data: existing, error: e1 } = await supabase.from("stay_room_selections").select("host_id").eq("room_id", roomId).maybeSingle();
    if (e1) throw e1;
    if (existing && existing.host_id !== house.hostId) return { ok: false, error: `Sorry, ${room.name} has just been chosen by someone else. Please pick another room.` };
    if (existing) {
      const { error } = await supabase.from("stay_room_selections").update({ ...clean, updated_at: new Date().toISOString() }).eq("room_id", roomId).eq("host_id", house.hostId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("stay_room_selections").insert({ room_id: roomId, host_id: house.hostId, ...clean });
      if (error) {
        if ((error as { code?: string }).code === "23505") return { ok: false, error: `Sorry, ${room.name} has just been chosen by someone else. Please pick another room.` };
        throw error;
      }
    }
    // someone who was "not sure yet" has now picked a room, so they are staying at the venue
    const unsureIds = house.members.filter((m) => m.accommodation === "undecided").map((m) => m.id as string);
    if (unsureIds.length) await supabase.from("guests").update({ accommodation: "mulberry-house" }).in("id", unsureIds);
    revalidatePath("/stay");
    revalidatePath("/guests");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// A guest answers "staying elsewhere" or "not staying overnight" from their rooms page. Anyone in the household who was
// at Mulberry House or not sure moves to that answer, and any rooms the household held go back to the pool.
export async function setStayPlan(token: string, plan: "elsewhere" | "not-staying"): Promise<Result> {
  try {
    if (plan !== "elsewhere" && plan !== "not-staying") return { ok: false, error: "That isn't an option." };
    const house = await householdFor(token);
    if (!house) return { ok: false, error: "We couldn't find that link." };
    const supabase = createServiceClient();
    const ids = house.members.filter((m) => !m.accommodation || m.accommodation === "undecided" || m.accommodation === "mulberry-house").map((m) => m.id as string);
    if (ids.length) {
      const { error } = await supabase.from("guests").update({ accommodation: plan }).in("id", ids);
      if (error) throw error;
    }
    const { error: e2 } = await supabase.from("stay_room_selections").delete().eq("host_id", house.hostId);
    if (e2) throw e2;
    revalidatePath("/stay");
    revalidatePath("/guests");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function releaseRoom(token: string, roomId: string): Promise<Result> {
  try {
    const house = await householdFor(token);
    if (!house) return { ok: false, error: "We couldn't find that link." };
    const { error } = await createServiceClient().from("stay_room_selections").delete().eq("room_id", roomId).eq("host_id", house.hostId);
    if (error) throw error;
    revalidatePath("/stay");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

// ---- planner

export async function adminReleaseRoom(roomId: string): Promise<Result> {
  try {
    await requireAdmin();
    const { error } = await createServiceClient().from("stay_room_selections").delete().eq("room_id", roomId);
    if (error) throw error;
    revalidatePath("/stay");
    return { ok: true };
  } catch (err) {
    return fail(err, true);
  }
}
