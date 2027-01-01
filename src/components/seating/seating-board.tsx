"use client";

import { Pencil } from "lucide-react";
import { declinedEverywhere, statusTally } from "@/lib/party";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createCeremonyRows, createTable, deleteAllTables, deleteTable, saveEventSeating, updateTable } from "@/app/actions/seating";
import { SEATING_SETUP_SQL } from "@/lib/seating-setup-sql";
import type { Guest, GuestRsvp, SeatAssignment, SeatingTable, WeddingEvent } from "@/lib/supabase/types";
import {
  DEFAULT_SEATS,
  SEAT_OPTIONS,
  autoSeat,
  buildPlanGuests,
  buildPlans,
  emptySeats,
  locate,
  place,
  resizeTable,
  rotateTable,
  seatRows,
  type Dest,
  type PlanGuest,
  type PlanTable,
} from "@/lib/seating-plan";
import { FloorPlan, defaultSpot, isUnplaced, roomKind, type Pos } from "./floor-plan";
import { fraunces, instrumentSans } from "./fonts";
import "./seating.css";

interface TableApi {
  rename: (id: string, name: string) => void;
  resize: (id: string, n: number) => void;
  rotate: (id: string, dir: 1 | -1) => void;
  remove: (id: string) => void;
}

// How a guest has answered for the event being planned: accepted, still pending, or declined. Guests who are
// not invited to the event have no mark.
const STATUS_MARK: Record<string, { symbol: string; label: string }> = {
  confirmed: { symbol: "\u2713", label: "Accepted" },
  invited: { symbol: "?", label: "Pending" },
  declined: { symbol: "\u2715", label: "Declined" },
};

function StatusBadge({ status }: { status: string }) {
  const m = STATUS_MARK[status];
  return m ? (
    <span className="stb" data-st={status} aria-label={m.label}>
      {m.symbol}
    </span>
  ) : null;
}

const hueStyle = (g: PlanGuest) =>
  g.hue === null ? undefined : ({ "--h": g.hue, "--s": "var(--pill-s)" } as CSSProperties);

function Pill({
  g,
  selected,
  query,
  where,
  status,
}: {
  g: PlanGuest;
  selected: boolean;
  query: string;
  where: string;
  status: string;
}) {
  const match = query ? (g.name.toLowerCase().includes(query) ? " hit" : " dim") : "";
  return (
    <div
      className={`pill${g.hue === null ? " neutral" : ""}${selected ? " sel-on" : ""}${match}`}
      data-g={g.id}
      title={`${g.name}${STATUS_MARK[status] ? `, ${STATUS_MARK[status].label.toLowerCase()}` : ""} (${where})`}
      data-st={status}
      style={hueStyle(g)}
    >
      <b>{g.first}</b>
      <i>{g.last}</i>
      <StatusBadge status={status} />
    </div>
  );
}

// Edits a table's name. Enter or clicking away saves, Escape cancels, and an
// empty name is ignored (the old name comes back) so a table is never nameless.
function NameEditor({
  value,
  onCommit,
  onDone,
  className,
  fontSize,
  label,
  autoFocus,
}: {
  value: string;
  onCommit: (name: string) => void;
  onDone?: () => void;
  className?: string;
  fontSize?: number;
  label: string;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);

  return (
    <input
      className={className}
      style={fontSize ? { fontSize } : undefined}
      value={draft}
      maxLength={24}
      aria-label={label}
      autoFocus={autoFocus}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (cancelled.current) {
          cancelled.current = false;
          return;
        }
        const next = draft.trim();
        if (next && next !== value) onCommit(next);
        else setDraft(value);
        onDone?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelled.current = true;
          setDraft(value);
          onDone?.();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function ConfirmButton({
  label,
  armedLabel,
  onConfirm,
  disabled,
}: {
  label: string;
  armedLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const k = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(k);
  }, [armed]);
  return (
    <button
      className={`btn${armed ? " armed" : ""}`}
      type="button"
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? armedLabel : label}
    </button>
  );
}

// Guests who declined, or were never invited to an event, can't hold a seat at it: clear any left over.
function cleanPlans(plans: Record<string, PlanTable[]>, rsvps: GuestRsvp[]) {
  const allowed = new Map<string, Set<string>>();
  for (const r of rsvps) {
    if (r.status !== "invited" && r.status !== "confirmed") continue;
    if (!allowed.has(r.event_id)) allowed.set(r.event_id, new Set());
    allowed.get(r.event_id)!.add(r.guest_id);
  }
  const out: Record<string, PlanTable[]> = {};
  const dirty: string[] = [];
  for (const [eid, tables] of Object.entries(plans)) {
    const ok = allowed.get(eid) ?? new Set<string>();
    let changed = false;
    const cleaned = tables.map((t) => ({
      ...t,
      seats: t.seats.map((g) => {
        if (g !== null && !ok.has(g)) {
          changed = true;
          return null;
        }
        return g;
      }),
    }));
    out[eid] = changed ? cleaned : tables;
    if (changed) dirty.push(eid);
  }
  return { plans: out, dirty };
}

export function SeatingBoard({
  events: allEvents,
  guests,
  rsvps,
  initialTables,
  initialAssignments,
  setupProblem,
}: {
  events: WeddingEvent[];
  guests: Guest[];
  rsvps: GuestRsvp[];
  initialTables: SeatingTable[];
  initialAssignments: SeatAssignment[];
  setupProblem: string | null;
}) {
  // The evening party has no seating plan.
  const events = useMemo(() => allEvents.filter((e) => !/evening/i.test(e.name)), [allEvents]);
  const planGuests = useMemo(() => buildPlanGuests(guests), [guests]);
  const nameOf = useCallback((id: string) => planGuests.get(id)?.name ?? "Guest", [planGuests]);

  const [eventId, setEventId] = useState(events[0]?.id ?? "");
  const [cleanup] = useState(() => cleanPlans(buildPlans(initialTables, initialAssignments), rsvps));
  const [plans, setPlans] = useState(cleanup.plans);
  const [defSeats, setDefSeats] = useState(DEFAULT_SEATS);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [copyText, setCopyText] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(2);
  const [full, setFull] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  // Where each table sits on the room layout (percent of the room). Tables never moved get the venue's spots.
  const [pos, setPos] = useState<Record<string, Pos>>(() => {
    const out: Record<string, Pos> = {};
    const seen: Record<string, number> = {};
    for (const t of initialTables) {
      const i = (seen[t.event_id] = (seen[t.event_id] ?? -1) + 1);
      const p = { x: Number(t.x), y: Number(t.y) };
      const kind = roomKind(events.find((e) => e.id === t.event_id)?.name ?? "");
      out[t.id] = isUnplaced(p) ? defaultSpot(i, kind) : p;
    }
    return out;
  });

  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());

  const posRef = useRef(pos);
  useEffect(() => {
    posRef.current = pos;
  });
  const plan = useMemo(() => plans[eventId] ?? [], [plans, eventId]);
  const live = useRef({ plan, selected, eventId });
  useEffect(() => {
    live.current = { plan, selected, eventId };
  });

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 2600);
  }, []);

  // Saves run one after another so a slow request can never overwrite a newer plan.
  const enqueue = useCallback((job: () => Promise<unknown>) => {
    saveChain.current = saveChain.current
      .then(async () => {
        const result = (await job()) as { ok?: boolean; error?: string } | undefined;
        if (result && result.ok === false) throw new Error(result.error || "Couldn't save");
        setSaveError(null);
      })
      .catch((err: unknown) => setSaveError(err instanceof Error && err.message ? err.message : "Couldn't save your changes."));
  }, []);

  const commit = useCallback(
    (next: PlanTable[], opts?: { saveSeats?: boolean }) => {
      const id = live.current.eventId;
      live.current.plan = next;
      setPlans((p) => ({ ...p, [id]: next }));
      if (opts?.saveSeats !== false) enqueue(() => saveEventSeating(id, seatRows(next)));
    },
    [enqueue]
  );

  const doPlace = useCallback(
    (id: string, dest: Dest) => {
      const r = place(live.current.plan, id, dest, nameOf);
      if (r.ok) commit(r.tables);
      if (r.msg) toast(r.msg);
      return r.ok;
    },
    [commit, nameOf, toast]
  );

  // Full screen: Escape leaves it, and the page behind doesn't scroll.
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [full]);

  // Save the plans that had to be cleaned of guests who can't hold a seat (see cleanPlans).
  useEffect(() => {
    for (const eid of cleanup.dirty) enqueue(() => saveEventSeating(eid, seatRows(cleanup.plans[eid])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the venue's default spots for tables that were never placed, once.
  useEffect(() => {
    for (const t of initialTables) {
      if (isUnplaced({ x: Number(t.x), y: Number(t.y) }) && posRef.current[t.id]) {
        const p = posRef.current[t.id];
        enqueue(() => updateTable(t.id, p));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ----- guests for the current event -----
  const statusOf = (guestId: string) =>
    rsvps.find((r) => r.guest_id === guestId && r.event_id === eventId)?.status ?? "not_invited";
  const seatedIds = new Set(plan.flatMap((t) => t.seats.filter((x): x is string => x !== null)));
  // Only guests invited to this event who haven't declined can be seated; everyone else is left out entirely.
  const eligible = guests.filter((g) => ["invited", "confirmed"].includes(statusOf(g.id)));
  // How everyone has answered for this event, for the counts.
  // The same headcount as the rest of the planner: +1s not named yet follow their host (they can't be seated until named).
  const tally = statusTally(guests, statusOf, declinedEverywhere(rsvps));
  const answered = { confirmed: tally.confirmed, invited: tally.awaiting, declined: tally.declined };
  const q = query.trim().toLowerCase();
  const unseated = eligible
    .filter((g) => !seatedIds.has(g.id))
    .map((g) => planGuests.get(g.id)!)
    .sort((a, b) => a.name.localeCompare(b.name));
  const shown = q ? unseated.filter((g) => g.name.toLowerCase().includes(q)) : unseated;
  const capTotal = plan.reduce((a, t) => a + t.seats.length, 0);
  const uniform = plan.length > 0 && plan.every((t) => t.seats.length === plan[0].seats.length) ? plan[0].seats.length : null;
  const kind = roomKind(events.find((e) => e.id === eventId)?.name ?? "");
  const unit = kind === "ceremony" ? "row" : "table";
  const eventName = events.find((e) => e.id === eventId)?.name ?? "this event";
  const hasRows = plan.some((t) => t.shape === "rect");
  const editTable = plan.find((t) => t.id === editId) ?? null;
  const selLoc = selected !== null ? locate(plan, selected) : null;

  // ----- table actions -----
  const api: TableApi = useMemo(
    () => ({
      rename: (id, name) => {
        commit(live.current.plan.map((t) => (t.id === id ? { ...t, name } : t)), { saveSeats: false });
        enqueue(() => updateTable(id, { name }));
      },
      resize: (id, n) => {
        let lost = 0;
        const next = live.current.plan.map((t) => {
          if (t.id !== id) return t;
          const r = resizeTable(t, n);
          lost = r.lost;
          return r.table;
        });
        commit(next);
        enqueue(() => updateTable(id, { capacity: n }));
        if (lost) toast(`${lost} guest${lost > 1 ? "s" : ""} moved to unseated.`);
      },
      rotate: (id, dir) => commit(live.current.plan.map((t) => (t.id === id ? rotateTable(t, dir) : t))),
      remove: (id) => {
        const t = live.current.plan.find((x) => x.id === id);
        if (!t) return;
        const k = t.seats.filter((x) => x !== null).length;
        commit(live.current.plan.filter((x) => x.id !== id), { saveSeats: false });
        enqueue(() => deleteTable(id));
        toast(`${t.name} removed${k ? `; ${k} guest${k > 1 ? "s" : ""} moved to unseated.` : "."}`);
      },
    }),
    [commit, enqueue, toast]
  );

  async function setUpRows() {
    const res = await createCeremonyRows(eventId);
    if (!res.ok) {
      toast(res.error || "Couldn't set up the rows.");
      return;
    }
    const built = buildPlans(res.tables, []);
    const next = built[eventId] ?? [];
    setPos((p) => ({ ...p, ...Object.fromEntries(res.tables.map((t) => [t.id, { x: Number(t.x), y: Number(t.y) }])) }));
    live.current.plan = next;
    setPlans((p) => ({ ...p, [eventId]: next }));
    setSelected(null);
    setEditId(null);
    toast("Ceremony rows set up: 20 rows of 5.");
  }

  async function addTable() {
    const rows = kind === "ceremony";
    const word = rows ? "Row" : "Table";
    const nums = live.current.plan.map((t) => Number(t.name.match(/^(?:Table|Row) (\d+)$/)?.[1] ?? 0));
    const name = `${word} ${Math.max(0, ...nums) + 1}`;
    const shape = rows ? "rect" : "round";
    const cap = rows ? 5 : defSeats;
    try {
      const created = await createTable({ event_id: eventId, name, shape, capacity: cap, x: 50, y: 50 });
      const base = live.current.plan;
      const spot = defaultSpot(base.length, kind);
      setPos((p) => ({ ...p, [created.id]: spot }));
      enqueue(() => updateTable(created.id, spot));
      commit([...base, { id: created.id, name, seats: emptySeats(cap), shape }], { saveSeats: false });
      toast(rows ? "Row added." : "Table added at the end.");
    } catch {
      toast("Couldn't add the table.");
    }
  }

  function resizeAll(n: number) {
    let lost = 0;
    const next = live.current.plan.map((t) => {
      if (t.shape === "rect") return t;
      const r = resizeTable(t, n);
      lost += r.lost;
      return r.table;
    });
    commit(next);
    for (const t of next) if (t.shape !== "rect") enqueue(() => updateTable(t.id, { capacity: n }));
    toast(`All tables set to ${n} seats.${lost ? ` ${lost} guest${lost > 1 ? "s" : ""} moved to unseated.` : ""}`);
  }

  function listText() {
    const out: string[] = [];
    for (const t of plan) {
      const names = t.seats.filter((x): x is string => x !== null).map((id) => `${nameOf(id)}${STATUS_MARK[statusOf(id)] ? ` [${STATUS_MARK[statusOf(id)].label.toLowerCase()}]` : ""}`);
      out.push(`${t.name} (${names.length}/${t.seats.length})`);
      names.forEach((n, i) => out.push(`  ${i + 1}. ${n}`));
      out.push("");
    }
    out.push(`Unseated (${unseated.length})`);
    unseated.forEach((g) => out.push(`  - ${g.name}${STATUS_MARK[statusOf(g.id)] ? ` [${STATUS_MARK[statusOf(g.id)].label.toLowerCase()}]` : ""}`));
    return out.join("\n");
  }

  function copy() {
    const txt = listText();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(txt).then(() => toast("Seating list copied."), () => setCopyText(txt));
    } else setCopyText(txt);
  }

  // ----- drag + click interaction, wired once and reading live state -----
  useEffect(() => {
    type Drag = {
      id: string;
      el: HTMLElement;
      sx: number;
      sy: number;
      on: boolean;
      ghost: HTMLElement | null;
      target: { el: Element; dest: Dest } | null;
    };
    let drag: Drag | null = null;
    let suppress = false;

    const seatTarget = (seat: HTMLElement) => ({
      el: seat as Element,
      dest: { type: "seat", t: seat.dataset.t!, s: Number(seat.dataset.s) } as Dest,
    });
    const nearestSeat = (floor: Element, x: number, y: number) => {
      let best: HTMLElement | null = null;
      let bd = Infinity;
      floor.querySelectorAll<HTMLElement>("[data-seat]").forEach((s) => {
        const r = s.getBoundingClientRect();
        const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
        if (d < bd) {
          bd = d;
          best = s;
        }
      });
      return best as HTMLElement | null;
    };
    const targetAt = (x: number, y: number, gid: string) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return null;
      const seat = el.closest<HTMLElement>("[data-seat]");
      if (seat) return seatTarget(seat);
      const fl = el.closest(".sp .room-table");
      if (fl) {
        const lin = fl.querySelector<HTMLElement>("[data-table]")!;
        const tid = lin.dataset.table!;
        const here = locate(live.current.plan, gid);
        // Over the cloth: from this same table snap to the nearest seat, otherwise take the next free seat.
        if (el.closest("[data-table]") && !(here && here.t.id === tid)) {
          return { el: lin as Element, dest: { type: "table", t: tid } as Dest };
        }
        const near = nearestSeat(fl, x, y);
        return near ? seatTarget(near) : null;
      }
      if (el.closest("#sp-pool, .sp .side")) {
        return { el: document.getElementById("sp-pool") as Element, dest: { type: "pool" } as Dest };
      }
      return null;
    };
    const clearOver = () => document.querySelectorAll(".sp .over").forEach((e) => e.classList.remove("over"));

    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      const el = t.closest<HTMLElement>(".sp [data-g]");
      if (!el) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.pointerType !== "mouse" && el.classList.contains("chip") && !t.closest(".grip")) return;
      drag = { id: el.dataset.g!, el, sx: e.clientX, sy: e.clientY, on: false, ghost: null, target: null };
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      if (!drag.on) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
        drag.on = true;
        const gh = document.createElement("div");
        gh.className = "sp-ghost";
        gh.textContent = planGuests.get(drag.id)?.name ?? "";
        document.body.appendChild(gh);
        drag.ghost = gh;
        drag.el.classList.add("lifted");
        document.body.classList.add("sp-dragging");
      }
      e.preventDefault();
      drag.ghost!.style.transform = `translate(${e.clientX + 14}px,${e.clientY + 14}px)`;
      const tray = document.querySelector<HTMLElement>(".sp .side");
      let floorBottom = window.innerHeight;
      if (tray && getComputedStyle(tray).position === "fixed") floorBottom = tray.getBoundingClientRect().top;
      if (e.clientY < 70) window.scrollBy(0, -14);
      else if (e.clientY > floorBottom - 70 && e.clientY < floorBottom) window.scrollBy(0, 14);
      const vp = document.querySelector<HTMLElement>(".sp .room-view");
      if (vp) {
        const vr = vp.getBoundingClientRect();
        if (e.clientY > vr.top && e.clientY < vr.bottom && e.clientX > vr.left && e.clientX < vr.right) {
          if (e.clientX < vr.left + 40) vp.scrollLeft -= 14;
          else if (e.clientX > vr.right - 40) vp.scrollLeft += 14;
          if (e.clientY < vr.top + 40) vp.scrollTop -= 14;
          else if (e.clientY > vr.bottom - 40) vp.scrollTop += 14;
        }
      }
      clearOver();
      drag.target = targetAt(e.clientX, e.clientY, drag.id);
      drag.target?.el.classList.add("over");
    };
    const end = (commitDrop: boolean) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!d.on) return;
      suppress = true;
      setTimeout(() => (suppress = false), 0);
      d.ghost?.remove();
      document.body.classList.remove("sp-dragging");
      clearOver();
      d.el.classList.remove("lifted");
      setSelected(null);
      if (commitDrop && d.target) doPlace(d.id, d.target.dest);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const click = (e: MouseEvent) => {
      if (suppress) return;
      const t = e.target as Element;
      if (!t.closest(".sp")) return;
      if (t.closest("input, select, textarea")) return;
      const sel = live.current.selected;
      const tbs = live.current.plan;
      const chip = t.closest<HTMLElement>(".chip");
      const seat = t.closest<HTMLElement>("[data-seat]");
      // A tablecloth tap is retargeted to its table while the pointer is captured for dragging.
      const tb = t.closest<HTMLElement>("[data-table]") ?? t.closest(".room-table")?.querySelector<HTMLElement>("[data-table]") ?? null;
      if (chip) {
        const id = chip.dataset.g!;
        setSelected(sel === id ? null : id);
        return;
      }
      if (seat) {
        const table = tbs.find((x) => x.id === seat.dataset.t);
        if (!table) return;
        const s = Number(seat.dataset.s);
        const occ = table.seats[s];
        if (sel === null) {
          if (occ !== null) setSelected(occ);
          return;
        }
        if (occ === sel) {
          setSelected(null);
          return;
        }
        doPlace(sel, { type: "seat", t: table.id, s });
        setSelected(null);
        return;
      }
      if (tb && sel !== null) {
        if (doPlace(sel, { type: "table", t: tb.dataset.table! })) setSelected(null);
        return;
      }
      if (t.closest("#sp-pool") && sel !== null && locate(tbs, sel)) {
        doPlace(sel, { type: "pool" });
        setSelected(null);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    const noNative = (e: Event) => {
      if ((e.target as Element).closest?.(".sp [data-g]")) e.preventDefault();
    };

    document.addEventListener("dragstart", noNative);
    document.addEventListener("selectstart", noNative);
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("dragstart", noNative);
      document.removeEventListener("selectstart", noNative);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("click", click);
      document.removeEventListener("keydown", key);
      document.body.classList.remove("sp-dragging");
      document.querySelectorAll(".sp-ghost").forEach((g) => g.remove());
    };
  }, [doPlace, planGuests]);

  if (events.length === 0) return <p className="text-sm text-muted-foreground">Add an event first.</p>;

  const selectedGuest = selected !== null ? planGuests.get(selected) : undefined;

  return (
    <div className={`sp ${fraunces.variable} ${instrumentSans.variable}`}>
      <div className="app">
        {(setupProblem || saveError) && (
          <div className="alert" role="alert">
            <strong>{setupProblem ? "Seating can't be saved yet." : "Your last change didn't save."}</strong>{" "}
            {/seat_index/.test(setupProblem ?? saveError ?? "")
              ? "The database is missing the seat position column. Run the SQL below once in the Supabase SQL editor, then reload this page."
              : (saveError ?? setupProblem)}
            {/seat_index/.test(setupProblem ?? saveError ?? "") && (
              <>
                <pre>{SEATING_SETUP_SQL}</pre>
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => navigator.clipboard.writeText(SEATING_SETUP_SQL).then(() => toast("SQL copied."))}
                >
                  Copy SQL
                </button>
              </>
            )}
            {!setupProblem && saveError && (
              <button
                className="btn sm"
                type="button"
                onClick={() => enqueue(() => saveEventSeating(live.current.eventId, seatRows(live.current.plan)))}
              >
                Try again
              </button>
            )}
          </div>
        )}
        <header className="bar">
          <div className="title">
            <h1>Guest Seating Plan</h1>
            <p>
              Drag a guest onto any seat to move or swap, including seats in the same {unit}. Or tap a guest, then tap a
              seat.
              <span className="hide-sm">
                {" "}
                Drop on a {unit} for its next free seat, or on the Unseated list to remove a guest.
              </span>
            </p>
          </div>
          <div className="tools">
            {kind !== "ceremony" && (
              <>
            <label className="field">
              All tables
              <select
                className="sel"
                value={uniform ?? ""}
                disabled={plan.length === 0}
                onChange={(e) => e.target.value && resizeAll(Number(e.target.value))}
              >
                {uniform === null && <option value="">Mixed</option>}
                {SEAT_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o} seats
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              New table
              <select className="sel" value={defSeats} onChange={(e) => setDefSeats(Number(e.target.value))}>
                {SEAT_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o} seats
                  </option>
                ))}
              </select>
            </label>
              </>
            )}
            <button className="btn primary" type="button" onClick={addTable}>
              + Add {unit}
            </button>
            <ConfirmButton
              label="Auto-seat by family"
              armedLabel={`Replace ${eventName} seating?`}
              disabled={plan.length === 0}
              onConfirm={() => {
                const pool = eligible.map((g) => planGuests.get(g.id)!);
                commit(autoSeat(live.current.plan, pool));
                setSelected(null);
                toast(kind === "ceremony" ? "Guests seated by family, front rows first." : "Guests grouped by family across the tables.");
              }}
            />
            <ConfirmButton
              label="Unseat all"
              armedLabel="Unseat everyone?"
              onConfirm={() => {
                commit(live.current.plan.map((t) => ({ ...t, seats: emptySeats(t.seats.length) })));
                setSelected(null);
              }}
            />
            <ConfirmButton
              label="Clear all"
              armedLabel={`Delete all ${unit}s?`}
              disabled={plan.length === 0}
              onConfirm={() => {
                commit([], { saveSeats: false });
                enqueue(() => deleteAllTables(live.current.eventId));
                setSelected(null);
                toast(`All ${unit}s and seating cleared for this event.`);
              }}
            />
            <button className="btn" type="button" onClick={copy}>
              Copy seating list
            </button>
          </div>
        </header>

        <div className="events" role="tablist">
          {events.map((e) => (
            <button
              key={e.id}
              type="button"
              role="tab"
              aria-selected={e.id === eventId}
              className={e.id === eventId ? "on" : ""}
              onClick={() => {
                setEventId(e.id);
                setSelected(null);
                setQuery("");
              }}
            >
              {e.name}
            </button>
          ))}
        </div>

        <div className="stats">
          <span>
            <b>{eligible.length}</b>guests
          </span>
          <span>
            <b>{seatedIds.size}</b>seated
          </span>
          <span>
            <b>{unseated.length}</b>unseated
          </span>
          <span>
            <b>{plan.length}</b>
            {unit}s
          </span>
          <span>
            <b>{Math.max(0, capTotal - seatedIds.size)}</b>open seats of {capTotal}
          </span>
        </div>

        <div className="rsvp-legend" aria-label="How guests have answered for this event">
          <span data-st="confirmed">
            <StatusBadge status="confirmed" /> <b>{answered.confirmed}</b> accepted
          </span>
          <span data-st="invited">
            <StatusBadge status="invited" /> <b>{answered.invited}</b> pending
          </span>
          <small>The mark on each guest shows their answer for this event.</small>
        </div>

        <div className={`selbar${selected !== null ? " on" : ""}`} aria-live="polite">
          {selectedGuest ? (
            <>
              <span>
                <b>{selectedGuest.name}</b>
                {selLoc ? ` at ${selLoc.t.name}, seat ${selLoc.s + 1}` : " is unseated"}. Click a seat or {unit} to move.
                {selLoc ? " Click the unseated list to remove." : ""}
              </span>
              <button className="btn sm" type="button" onClick={() => setSelected(null)}>
                Cancel
              </button>
            </>
          ) : (
            "Nothing selected. Use the search box to find a guest on the floor."
          )}
        </div>

        <div className={`layout${full ? " full" : ""}`}>
          <aside className={`side${trayOpen ? "" : " tray-closed"}`}>
            <div className="side-head">
              <h2>
                Unseated <span>{unseated.length}</span>
              </h2>
              <button className="btn sm tray-toggle" type="button" aria-expanded={trayOpen} onClick={() => setTrayOpen(!trayOpen)}>
                {trayOpen ? "Hide" : "Show"}
              </button>
              <input
                className="search"
                type="search"
                placeholder="Find a guest"
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div id="sp-pool">
              {unseated.length === 0 ? (
                <div className="empty-note">{eligible.length === 0 ? "No guests to seat yet." : "Everyone has a seat."}</div>
              ) : shown.length === 0 ? (
                <div className="empty-note">No unseated guest matches.</div>
              ) : (
                shown.map((g) => (
                  <div
                    key={g.id}
                    className={`chip${g.hue === null ? " neutral" : ""}${selected === g.id ? " sel-on" : ""}`}
                    data-g={g.id}
                    style={hueStyle(g)}
                  >
                    <span className="grip" />
                    <span className="nm">{g.name}</span>
                    <span className="stl" data-st={statusOf(g.id)}>
                      {STATUS_MARK[statusOf(g.id)]?.label}
                    </span>
                    <StatusBadge status={statusOf(g.id)} />
                  </div>
                ))
              )}
            </div>
          </aside>

          <main className="room-col">
            <div className="room-bar">
              <span className="grow">{kind === "ceremony"
                ? "Drag a guest onto a seat. Drag a row\u2019s name bar to move it; tap it to rename or resize."
                : "Drag a guest onto a seat. Drag a table\u2019s cloth to move it; tap it to rename or resize."}</span>
              {kind === "ceremony" && !hasRows && (
                <ConfirmButton
                  label="Set up ceremony rows"
                  armedLabel={plan.length ? "Replace current tables with rows?" : "Set up 20 rows?"}
                  onConfirm={setUpRows}
                />
              )}
              <button className="btn sm" type="button" onClick={() => setFull(!full)}>
                {full ? "Exit full screen" : "Full screen"}
              </button>
              <span>Zoom</span>
              <button className="btn sm" type="button" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, +(zoom - 0.5).toFixed(1)))} aria-label="Zoom out">
                &minus;
              </button>
              <button className="btn sm" type="button" onClick={() => setZoom(1)}>
                Fit
              </button>
              <button className="btn sm" type="button" disabled={zoom >= 3.5} onClick={() => setZoom(Math.min(3.5, +(zoom + 0.5).toFixed(1)))} aria-label="Zoom in">
                +
              </button>
            </div>
            <FloorPlan
              plan={plan}
              pos={pos}
              zoom={zoom}
              kind={kind}
              editId={editId}
              seatContent={(t, s) => {
                const id = t.seats[s];
                const g = id !== null ? planGuests.get(id) : undefined;
                return g ? <Pill g={g} selected={selected === g.id} query={q} where={`${t.name}, seat ${s + 1}`} status={statusOf(g.id)} /> : null;
              }}
              onMove={(id, p) => setPos((cur) => ({ ...cur, [id]: p }))}
              onDrop={(id, p) => {
                setPos((cur) => ({ ...cur, [id]: p }));
                enqueue(() => updateTable(id, p));
              }}
              onTap={(id) => {
                if (live.current.selected === null) setEditId((cur) => (cur === id ? null : id));
              }}
            />
            {editTable && (
              <div className="tbar room-edit">
                <label className="name-field">
                  <Pencil size={13} aria-hidden />
                  <NameEditor key={`${editTable.id}:${editTable.name}`} label={`${editTable.shape === "rect" ? "Row" : "Table"} name`} value={editTable.name} onCommit={(name) => api.rename(editTable.id, name)} />
                </label>
                <select value={editTable.seats.length} aria-label={`Seats at ${editTable.name}`} onChange={(e) => api.resize(editTable.id, +e.target.value)}>
                  {(editTable.shape === "rect" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : SEAT_OPTIONS).map((o) => (
                    <option key={o} value={o}>
                      {o} seats
                    </option>
                  ))}
                </select>
                <span className="sep" />
                <button className="btn sm" type="button" title="Rotate guests counter-clockwise" aria-label="Rotate counter-clockwise" onClick={() => api.rotate(editTable.id, -1)}>
                  ↺
                </button>
                <button className="btn sm" type="button" title="Rotate guests clockwise" aria-label="Rotate clockwise" onClick={() => api.rotate(editTable.id, 1)}>
                  ↻
                </button>
                <ConfirmButton
                  label="Remove"
                  armedLabel="Remove?"
                  onConfirm={() => {
                    api.remove(editTable.id);
                    setEditId(null);
                  }}
                />
                <button className="btn sm" type="button" onClick={() => setEditId(null)}>
                  Done
                </button>
              </div>
            )}
          </main>
        </div>
      </div>

      <div className={`toast${toastMsg ? " show" : ""}`} role="status">
        {toastMsg}
      </div>
      {copyText !== null && (
        <div className="modal">
          <div className="box">
            <b>Seating list</b>
            <textarea readOnly defaultValue={copyText} autoFocus onFocus={(e) => e.target.select()} />
            <button className="btn primary" type="button" onClick={() => setCopyText(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
