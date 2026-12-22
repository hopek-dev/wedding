"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Accessibility, Check, Dog, Footprints, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chooseRoom, releaseRoom, type RoomPickerData } from "@/app/actions/rooms";
import { AREAS, DOG_PRICE, NIGHT_BEFORE, NIGHT_BEFORE_ANSWER, ROOMS, WEDDING_NIGHT, Z_BED_PRICE, checkChoice, emptyChoice, estimateTotal, type Room, type RoomChoice, type RoomSelection } from "@/lib/rooms";

const serif = { fontFamily: "var(--font-cormorant), Georgia, serif" } as const;
const selectCls = "h-10 rounded-md border bg-background px-2 text-sm";
const gbp = (n: number) => `£${n.toFixed(2)}`;
const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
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
    <div className="mt-4 grid gap-3 border-t pt-4">
      <Field label="Who is staying in this room">
        <Input value={c.guest_names} onChange={(e) => set("guest_names", e.target.value)} placeholder="Full names" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Contact phone number">
          <Input type="tel" inputMode="tel" value={c.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Email (Mulberry House emails your payment link here)">
          <Input type="email" inputMode="email" value={c.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
        <input type="checkbox" className="mt-1" checked={c.early_checkin} onChange={(e) => set("early_checkin", e.target.checked)} />
        <span>
          We&apos;d like early check-in from 12.30PM <span className="text-muted-foreground">(only three rooms can have it, and it can&apos;t be guaranteed. We&apos;ll let you know.)</span>
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={c.night_before} onChange={(e) => set("night_before", e.target.checked)} />
        <span>
          We&apos;d also like the night before, {NIGHT_BEFORE}{" "}
          <span className="text-muted-foreground">(the venue can&apos;t confirm this until {NIGHT_BEFORE_ANSWER}; we&apos;ll tell you then. Your room is held for the wedding night either way.)</span>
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
        <Button onClick={save} disabled={busy}>
          {busy && <Loader2 className="size-4 animate-spin" />} {mine ? "Save changes" : `Choose ${room.name}`}
        </Button>
        {mine && (
          <Button variant="outline" onClick={release} disabled={busy}>
            Give up this room
          </Button>
        )}
        <Button variant="ghost" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

export function RoomPicker({ token, data }: { token: string; data: RoomPickerData }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const mineBy = useMemo(() => new Map(data.mine.map((m) => [m.room_id, m])), [data.mine]);
  const taken = useMemo(() => new Set(data.takenIds), [data.takenIds]);
  const names = data.firstNames.join(" & ");

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <div className="grid gap-4 text-[15px] leading-relaxed font-light">
        <p className="text-center text-2xl" style={serif}>
          {names ? `Hello ${names}, ` : ""}here are the rooms Mulberry House is holding for our guests.
        </p>
        <ul className="grid gap-2 rounded-md border bg-card/60 p-5 text-sm">
          <li>
            Rooms are confirmed for <b className="font-medium">the night of the wedding, {WEDDING_NIGHT}</b>. The venue can&apos;t yet say whether rooms are free the night before ({NIGHT_BEFORE}); we&apos;ll find out on <b className="font-medium">{NIGHT_BEFORE_ANSWER}</b> and tell you straight away. You can ask for the night before when you choose your room.
          </li>
          <li>Choose your room below, and tell us who is staying. We send everyone&apos;s choices to Mulberry House, who then <b className="font-medium">email you a payment link</b>. Nothing is paid here.</li>
          <li>Rooms are chosen on a first come, first served basis. A room can only be held by one booking.</li>
          <li>Rates are per night, include bed and breakfast, and are based on 2 people. Check-in is from 2.00PM; breakfast is 8.30 to 10.00AM; check-out is by 10.00AM.</li>
          <li>Z-beds and sofa beds are {gbp(Z_BED_PRICE)} per person per night, and are for children or a teenager only, not adults. Travel cots are free, but the venue has a limited number.</li>
          <li>There is <b className="font-medium">no lift</b> to the Main House rooms. If anyone in your party can&apos;t manage stairs, please choose a courtyard room.</li>
          <li>Rooms should be paid for at least two weeks before the wedding. Any changes go through us and we pass them on to the venue.</li>
        </ul>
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
              <p className="mt-1">We&apos;ll send the list to Mulberry House, who will email your payment link. You can change your choice below until then.</p>
            </div>
          )}

          {AREAS.map((area) => {
            const rooms = ROOMS.filter((r) => r.area === area.id && !r.reserved);
            return (
              <section key={area.id} className="grid gap-3">
                <div>
                  <h2 className="text-3xl font-light tracking-[0.06em] uppercase" style={serif}>
                    {area.label}
                  </h2>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    {area.id.startsWith("main") && <Footprints className="size-4" strokeWidth={1.5} />} {area.blurb}
                  </p>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {rooms.map((room) => {
                    const mine = mineBy.get(room.id);
                    const gone = taken.has(room.id);
                    const isOpen = openId === room.id;
                    return (
                      <li key={room.id} className={`rounded-md border bg-card/60 p-4 ${mine ? "border-green-600 ring-1 ring-green-600/40" : ""} ${gone ? "opacity-55" : ""} ${isOpen ? "sm:col-span-2" : ""}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-2xl font-medium tracking-wide" style={serif}>
                              {room.name}
                            </h3>
                            <p className="text-sm text-muted-foreground">{room.type}</p>
                          </div>
                          <div className="text-right">
                            <div className="text-lg font-medium tabular-nums">{room.rate !== null ? gbp(room.rate) : ""}</div>
                            <div className="text-xs text-muted-foreground">per night, B&amp;B</div>
                          </div>
                        </div>
                        <p className="mt-2 text-sm">{room.capacityText}</p>
                        {(room.features.length > 0 || room.dogFriendly || room.wheelchair) && (
                          <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
                            {room.features.map((f) => (
                              <li key={f} className="rounded-full bg-secondary px-2.5 py-1">
                                {f}
                              </li>
                            ))}
                            {room.dogFriendly && (
                              <li className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1">
                                <Dog className="size-3" /> Dog friendly ({gbp(DOG_PRICE)} per dog)
                              </li>
                            )}
                            {room.wheelchair && (
                              <li className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1">
                                <Accessibility className="size-3" /> Wheelchair accessible
                              </li>
                            )}
                          </ul>
                        )}
                        {room.rateNote && <p className="mt-2 text-xs text-muted-foreground">{room.rateNote}</p>}

                        {!isOpen && (
                          <div className="mt-3">
                            {gone ? (
                              <span className="text-sm text-muted-foreground">Taken</span>
                            ) : mine ? (
                              <Button size="sm" variant="outline" onClick={() => setOpenId(room.id)}>
                                <Check className="size-4" /> Your room: view or change
                              </Button>
                            ) : (
                              <Button size="sm" onClick={() => setOpenId(room.id)}>
                                Choose this room
                              </Button>
                            )}
                          </div>
                        )}
                        {isOpen && <RoomForm room={room} mine={mine} data={data} token={token} onDone={() => setOpenId(null)} />}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </>
      )}

      <p className="text-center text-sm text-muted-foreground">Questions about the rooms? Please ask us, or email Mulberry House reception at reception@mulberry-house.com.</p>
    </div>
  );
}
