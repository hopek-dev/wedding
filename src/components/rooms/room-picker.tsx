"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Accessibility, ArrowRight, Baby, BedDouble, CalendarCheck, CalendarClock, Check, Clock, Coffee, Dog, Footprints, Loader2, PoundSterling, Users, Camera, Luggage } from "lucide-react";
import { Input } from "@/components/ui/input";
import { chooseRoom, releaseRoom, setStayPlan, type RoomPickerData } from "@/app/actions/rooms";
import { AREAS, DOG_PRICE, NIGHT_BEFORE, NIGHT_BEFORE_ANSWER, ROOMS, WEDDING_NIGHT, roomPhoto, similarRoomWithPhoto, Z_BED_PRICE, checkChoice, emptyChoice, estimateTotal, type Room, type RoomChoice, type RoomSelection } from "@/lib/rooms";

const pillBtn =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-8 text-sm font-medium tracking-wide text-primary-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:opacity-90 disabled:pointer-events-none disabled:opacity-50";
const pillBtnOutline =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full px-8 text-sm font-medium tracking-wide text-foreground ring-1 ring-foreground/30 transition-all hover:-translate-y-0.5 hover:bg-secondary disabled:pointer-events-none disabled:opacity-50";
const serif = { fontFamily: "var(--font-cormorant), Georgia, serif" } as const;
const selectCls = "h-10 rounded-md border bg-background px-2 text-sm";
const gbp = (n: number) => `£${n.toFixed(2)}`;
const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function RoomForm({ room, mine, data, token, onDone }: { room: Room; mine: RoomSelection | undefined; data: RoomPickerData; token: string; onDone: () => void }) {
  const router = useRouter();
  const [c, setC] = useState<RoomChoice>(() =>
    mine
      ? { guest_names: mine.guest_names, phone: mine.phone, email: mine.email, adults: mine.adults, children: mine.children, cots: mine.cots, dogs: mine.dogs, ramp: mine.ramp, early_checkin: mine.early_checkin, night_before: mine.night_before ?? false, notes: mine.notes }
      : { ...emptyChoice(), guest_names: data.stayingNames.join(" & "), phone: data.phone, email: data.email, adults: Math.min(Math.max(data.stayingNames.length, 1), room.maxAdults) }
  );
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof RoomChoice>(k: K, v: RoomChoice[K]) => setC((cur) => ({ ...cur, [k]: v }));
  const total = estimateTotal(room, c);
  const courtyard = room.area.startsWith("courtyard");

  async function save() {
    const problem = checkChoice(room, c);
    if (problem) return toast.error(problem);
    setBusy(true);
    const r = await chooseRoom(token, room.id, c);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      router.refresh();
      return;
    }
    toast.success(mine ? `${room.name} updated.` : `${room.name} is yours. Thank you!`);
    router.refresh();
    onDone();
  }

  async function release() {
    if (!confirm(`Give up ${room.name}? Someone else will be able to choose it.`)) return;
    setBusy(true);
    const r = await releaseRoom(token, room.id);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`${room.name} released.`);
    router.refresh();
    onDone();
  }

  return (
    <div className="mt-6 grid gap-5 border-t pt-6">
      <Field label="Who is staying in this room">
        <Input value={c.guest_names} onChange={(e) => set("guest_names", e.target.value)} placeholder="Full names" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Contact phone number">
          <Input type="tel" inputMode="tel" value={c.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Email (Mulberry House emails your payment link here)">
          <Input type="email" inputMode="email" value={c.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Adults">
          <select className={selectCls} value={c.adults} onChange={(e) => set("adults", Number(e.target.value))}>
            {upTo(room.maxAdults)
              .slice(1)
              .map((n) => (
                <option key={n}>{n}</option>
              ))}
          </select>
        </Field>
        {room.extraBed && (
          <Field label={`Children on the ${room.extraBed} (${gbp(Z_BED_PRICE)} each)`}>
            <select className={selectCls} value={c.children} onChange={(e) => set("children", Number(e.target.value))}>
              {upTo(room.maxChildren).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Travel cots (free)">
          <select className={selectCls} value={c.cots} onChange={(e) => set("cots", Number(e.target.value))}>
            {upTo(room.cots).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        {room.dogFriendly && (
          <Field label={`Dogs (${gbp(DOG_PRICE)} each)`}>
            <select className={selectCls} value={c.dogs} onChange={(e) => set("dogs", Number(e.target.value))}>
              {upTo(2).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {courtyard && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={c.ramp} onChange={(e) => set("ramp", e.target.checked)} />
          <span>We need the portable wheelchair ramp</span>
        </label>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={c.night_before} onChange={(e) => set("night_before", e.target.checked)} />
        <span>
          We&apos;d also like the night before, {NIGHT_BEFORE}{" "}
          <span className="text-muted-foreground">(this depends on that night not being booked for another wedding, so we won&apos;t know until {NIGHT_BEFORE_ANSWER}. We&apos;ll tell you then. Your room is held for the wedding night either way.)</span>
        </span>
      </label>
      <Field label="Anything else the venue should know (optional)">
        <Input value={c.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
      {total !== null && (
        <p className="text-sm">
          <span className="text-muted-foreground">Estimated for one night, bed and breakfast: </span>
          <span className="font-medium tabular-nums">{gbp(total)}</span>
          <span className="text-muted-foreground"> (room rate is based on 2 people)</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={pillBtn} onClick={save} disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />} {mine ? "Save changes" : `Choose ${room.name}`}
        </button>
        {mine && (
          <button type="button" className={pillBtnOutline} onClick={release} disabled={busy}>
            Give up this room
          </button>
        )}
        <button type="button" className={pillBtnOutline} onClick={onDone} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function RoomPicker({ token, data }: { token: string; data: RoomPickerData }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const mineBy = useMemo(() => new Map(data.mine.map((m) => [m.room_id, m])), [data.mine]);
  const taken = useMemo(() => new Set(data.takenIds), [data.takenIds]);
  const names = data.firstNames.join(" & ");
  const router = useRouter();
  const [planBusy, setPlanBusy] = useState(false);
  const planNow = data.plan === "elsewhere" ? "staying somewhere else" : data.plan === "not-staying" ? "not staying overnight" : data.plan === "undecided" ? "not sure yet" : "";

  async function plan(p: "elsewhere" | "not-staying") {
    if (data.mine.length > 0 && !confirm("This will give up the room you chose, so someone else can have it. Continue?")) return;
    setPlanBusy(true);
    const r = await setStayPlan(token, p);
    setPlanBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Thank you, we've noted that.");
    router.refresh();
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-12 sm:gap-14">
      <div className="grid gap-8">
        <p className="text-center text-4xl" style={serif}>
          {names ? `Hello ${names}` : "Hello"}
        </p>

        {/* the two nights, up top */}
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-6">
          <div className="rounded-lg bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_16px_34px_-22px_rgba(70,62,30,0.4)] ring-1 ring-green-600/30 sm:p-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium tracking-wide text-green-800 uppercase">
              <CalendarCheck className="size-3.5" strokeWidth={2} /> Book now
            </span>
            <p className="mt-4 text-3xl leading-tight font-medium" style={serif}>{WEDDING_NIGHT}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">The night of the wedding</p>
          </div>
          <div className="rounded-lg bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_16px_34px_-22px_rgba(70,62,30,0.4)] ring-1 ring-[#9a7b2f]/40 sm:p-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9a7b2f]/15 px-3 py-1 text-xs font-medium tracking-wide text-[#7a6122] uppercase">
              <CalendarClock className="size-3.5" strokeWidth={2} /> We&apos;ll know on {NIGHT_BEFORE_ANSWER}
            </span>
            <p className="mt-4 text-3xl leading-tight font-medium" style={serif}>{NIGHT_BEFORE}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">The night before. Tick the box when you pick a room.</p>
          </div>
        </div>

        <ol className="grid gap-4 sm:grid-cols-3">
          {[
            ["1", "Pick a room", "First come, first served"],
            ["2", "Tell us who is staying", "And any extras"],
            ["3", "Pay the venue", "They email you a payment link"],
          ].map(([n, title, sub]) => (
            <li key={n} className="relative flex items-center gap-4 rounded-lg bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_14px_30px_-22px_rgba(70,62,30,0.4)] ring-1 ring-foreground/10">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#9a7b2f] text-lg text-white" style={serif}>{n}</span>
              <div>
                <div className="leading-tight font-medium">{title}</div>
                <div className="mt-0.5 text-sm text-muted-foreground">{sub}</div>
              </div>
              {n !== "3" && <ArrowRight className="absolute top-1/2 -right-[0.85rem] z-10 hidden size-5 -translate-y-1/2 rounded-full bg-background text-[#9a7b2f] sm:block" strokeWidth={2} />}
            </li>
          ))}
        </ol>

        <ul className="grid gap-3 text-[15px] sm:grid-cols-2 lg:grid-cols-3">
          {[
            [PoundSterling, "Per night, with breakfast, for 2 people"],
            [Clock, "Check-in 2.00PM, check-out 10.00AM"],
            [Coffee, "Breakfast 8.30 to 10.00AM"],
            [Baby, `Z-beds and sofa beds ${gbp(Z_BED_PRICE)} each, children only`],
            [BedDouble, "Travel cots free, but limited"],
            [Footprints, "No lift in the Main House: stairs only"],
          ].map(([Icon, text]) => {
            const I = Icon as typeof Clock;
            return (
              <li key={text as string} className="flex items-center gap-3 rounded-lg bg-card px-4 py-3.5 ring-1 ring-foreground/10">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#9a7b2f]/12 text-[#7a6122]">
                  <I className="size-4" strokeWidth={1.6} />
                </span>
                <span className="leading-snug">{text as string}</span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-start gap-4 rounded-lg bg-[#9a7b2f]/10 p-5 ring-1 ring-[#9a7b2f]/30">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#9a7b2f]/20 text-[#7a6122]">
            <Luggage className="size-5" strokeWidth={1.6} />
          </span>
          <p className="text-[15px] leading-relaxed">
            <span className="font-medium">Your luggage on the day:</span> rooms are ready from 2.00PM, after the ceremony. If you&apos;re driving, keep your bags in the car. Otherwise the venue will keep them in a safe place and you can collect them later.
          </p>
        </div>
        <p className="text-center text-xs text-muted-foreground">Nothing is paid on this page. Please pay at least two weeks before the wedding.</p>
      </div>

      <div className="grid gap-5 rounded-lg bg-[#9a7b2f]/10 p-6 ring-1 ring-[#9a7b2f]/30 sm:p-7">
        <div className="flex items-start gap-4">
          <BedDouble className="mt-0.5 size-8 shrink-0 text-[#9a7b2f]" strokeWidth={1.5} />
          <div>
            <p className="text-lg font-medium">Not staying at Mulberry House?</p>
            <p className="mt-1 text-sm leading-relaxed">
              That&apos;s completely fine. Mulberry House is optional, and there are other hotels and B&amp;Bs nearby. Just let us know, so we can free up the rooms for others.
            </p>
            {planNow && data.plan !== "mulberry-house" && (
              <p className="mt-2 text-sm text-muted-foreground">
                At the moment we have you down as <strong className="font-medium text-foreground">{planNow}</strong>.
              </p>
            )}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <button type="button" className={pillBtnOutline + " bg-card"} disabled={planBusy || data.plan === "elsewhere"} onClick={() => plan("elsewhere")}>
            {data.plan === "elsewhere" && <Check className="size-4" />} I&apos;m staying elsewhere
          </button>
          <button type="button" className={pillBtnOutline + " bg-card"} disabled={planBusy || data.plan === "not-staying"} onClick={() => plan("not-staying")}>
            {data.plan === "not-staying" && <Check className="size-4" />} Not staying overnight
          </button>
          <a href="/places-to-stay" target="_blank" rel="noopener noreferrer" className={pillBtnOutline + " bg-card"}>
            See other places <ArrowRight className="size-4" />
          </a>
        </div>
      </div>

      {!data.canChoose ? (
        <p className="rounded-md border bg-card p-5 text-center text-sm">You&apos;ve told us you can&apos;t make it, so rooms can&apos;t be chosen from this link. If that has changed, please get in touch.</p>
      ) : (
        <>
          {data.mine.length > 0 && (
            <div className="rounded-md border border-green-600/40 bg-green-50 p-4 text-sm text-green-900">
              <p className="flex items-center gap-2 font-medium">
                <Check className="size-4" /> Your {data.mine.length === 1 ? "room" : "rooms"}: {data.mine.map((m) => ROOMS.find((r) => r.id === m.room_id)?.name).join(", ")}
              </p>
              <p className="mt-1">Once we have your booking details, we&apos;ll share them with Mulberry House, who will email your payment link. You can change your choice below until then.</p>
            </div>
          )}

          {AREAS.map((area) => {
            // rooms with a photo first, otherwise in the venue's order
            const rooms = ROOMS.filter((r) => r.area === area.id && !r.reserved).sort((a, b) => Number(!!roomPhoto(b)) - Number(!!roomPhoto(a)));
            return (
              <section key={area.id} className="grid gap-8">
                <div className="text-center">
                  <h2 className="text-3xl font-light tracking-[0.1em] uppercase sm:text-5xl" style={serif}>
                    {area.label}
                  </h2>
                  <div className="ornament mt-5" aria-hidden>
                    <i />
                  </div>
                  <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted-foreground">
                    {area.id.startsWith("main") && <Footprints className="size-4" strokeWidth={1.5} />} {area.blurb}
                  </p>
                </div>
                <ul className="grid gap-6 sm:grid-cols-2 sm:gap-8">
                  {rooms.map((room) => {
                    const mine = mineBy.get(room.id);
                    const gone = taken.has(room.id);
                    const isOpen = openId === room.id;
                    return (
                      <li
                        key={room.id}
                        className={`flex flex-col overflow-hidden rounded-lg bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04),0_16px_34px_-20px_rgba(70,62,30,0.4)] ring-1 transition-all ${
                          mine ? "ring-2 ring-green-600" : "ring-foreground/10"
                        } ${gone ? "opacity-60" : !isOpen ? "hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(0,0,0,0.04),0_22px_40px_-18px_rgba(70,62,30,0.5)]" : ""} ${isOpen ? "sm:col-span-2" : ""}`}
                      >
                        <span className={`h-1.5 w-full ${mine ? "bg-green-600" : "bg-[#9a7b2f]/70"}`} aria-hidden />
                        {roomPhoto(room) && (
                          <div className="relative aspect-[3/2] w-full bg-secondary">
                            <Image src={roomPhoto(room)!} alt={`${room.name}, ${room.type}`} fill sizes="(min-width: 640px) 420px, 92vw" className="object-cover" />
                          </div>
                        )}
                        {!roomPhoto(room) && (
                          <div className="flex aspect-[3/2] w-full flex-col items-center justify-center gap-1 bg-secondary px-6 text-center text-muted-foreground">
                            <Camera className="size-7" strokeWidth={1.3} />
                            <p className="text-sm font-medium">Photo coming soon</p>
                            {similarRoomWithPhoto(room) && <p className="text-xs">Similar to {similarRoomWithPhoto(room)!.name}</p>}
                          </div>
                        )}
                        <div className="flex flex-1 flex-col p-6 sm:p-7">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <h3 className="text-3xl leading-none font-medium tracking-wide" style={serif}>
                                {room.name}
                              </h3>
                              <p className="mt-2 text-sm text-muted-foreground">{room.type}</p>
                            </div>
                            {room.rate !== null && (
                              <div className="shrink-0 rounded-md bg-[#9a7b2f]/12 px-3.5 py-2 text-center">
                                <div className="text-xl leading-none font-medium tabular-nums">£{room.rate}</div>
                                <div className="mt-1 text-[10px] tracking-[0.15em] text-muted-foreground uppercase">per night</div>
                              </div>
                            )}
                          </div>
                          <p className="mt-5 flex items-start gap-2.5 text-sm leading-relaxed">
                            <Users className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} /> {room.capacityText}
                          </p>
                          {(room.features.length > 0 || room.dogFriendly || room.wheelchair) && (
                            <ul className="mt-4 flex flex-wrap gap-2 text-xs">
                              {room.features.map((f) => (
                                <li key={f} className="rounded-full bg-[#9a7b2f]/12 px-3 py-1.5">
                                  {f}
                                </li>
                              ))}
                              {room.dogFriendly && (
                                <li className="inline-flex items-center gap-1.5 rounded-full bg-[#9a7b2f]/12 px-3 py-1.5">
                                  <Dog className="size-3.5" /> Dog friendly ({gbp(DOG_PRICE)} per dog)
                                </li>
                              )}
                              {room.wheelchair && (
                                <li className="inline-flex items-center gap-1.5 rounded-full bg-[#9a7b2f]/12 px-3 py-1.5">
                                  <Accessibility className="size-3.5" /> Wheelchair accessible
                                </li>
                              )}
                            </ul>
                          )}
                          {room.rateNote && <p className="mt-3 text-xs text-muted-foreground">{room.rateNote}</p>}

                          {!isOpen && (
                            <div className="mt-auto pt-6">
                              {gone ? (
                                <span className="inline-flex h-12 w-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground">Taken</span>
                              ) : mine ? (
                                <button type="button" className={`${pillBtnOutline} w-full !ring-green-600 text-green-800`} onClick={() => setOpenId(room.id)}>
                                  <Check className="size-4" /> Your room: view or change
                                </button>
                              ) : (
                                <button type="button" className={`${pillBtn} w-full`} onClick={() => setOpenId(room.id)}>
                                  Choose this room <ArrowRight className="size-4" />
                                </button>
                              )}
                            </div>
                          )}
                          {isOpen && <RoomForm room={room} mine={mine} data={data} token={token} onDone={() => setOpenId(null)} />}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </>
      )}

      <p className="text-center text-sm text-muted-foreground">Staying elsewhere? <a href="/places-to-stay" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">See other places to stay nearby</a>.</p>

      <p className="text-center text-sm text-muted-foreground">Questions about the rooms? Please ask us, or email Mulberry House reception at reception@mulberry-house.com.</p>
    </div>
  );
}
