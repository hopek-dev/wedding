"use client";

import { useRef, useState, type ReactNode } from "react";
import type { PlanTable } from "@/lib/seating-plan";
import { ceremonyRowSpot } from "@/lib/seating-layout";

// The Mulberry House room, drawn to the venue's floor plan (2000 x 1500). Tables are positioned as
// percentages of the room, so the layout scales with the screen. Everything else in the room is fixed.
export const ROOM_W = 2000;
export const ROOM_H = 1500;

export interface Pos {
  x: number;
  y: number;
}

// Table centres from the venue floor plan, in the order tables were created (Table 1 first).
const pct = (x: number, y: number): Pos => ({ x: +((x / ROOM_W) * 100).toFixed(2), y: +((y / ROOM_H) * 100).toFixed(2) });
export const VENUE_TABLE_SPOTS: Pos[] = [
  pct(245, 1147),
  pct(604, 1015),
  pct(986, 982),
  pct(1383, 1002),
  pct(1781, 1058),
  pct(1673, 714),
  pct(1749, 352),
  pct(1435, 143),
  pct(1233, 498),
  pct(833, 584),
  pct(469, 607),
  pct(155, 797),
];

// A table that was never moved still has the database default of 50 / 50.
export const isUnplaced = (p: Pos) => p.x === 50 && p.y === 50;

// The spot for the nth table on the floor: the venue's spots first, then a tidy row along the bottom edge.
// The venue plan is for the reception only; other events (the ceremony) get a plain room with tables in a grid
// until their own layout is drawn.
export type RoomKind = "reception" | "ceremony" | "plain";
export const roomKind = (eventName: string): RoomKind =>
  /reception/i.test(eventName) ? "reception" : /ceremony/i.test(eventName) ? "ceremony" : "plain";

export function defaultSpot(index: number, kind: RoomKind = "reception"): Pos {
  if (kind === "ceremony") return ceremonyRowSpot(index);
  if (kind === "plain") return { x: 14 + (index % 5) * 18, y: 16 + Math.floor(index / 5) * 26 };
  if (index < VENUE_TABLE_SPOTS.length) return VENUE_TABLE_SPOTS[index];
  const k = index - VENUE_TABLE_SPOTS.length;
  return { x: 8 + (k % 10) * 9, y: 96 };
}

interface Block {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dark?: boolean;
  note?: boolean;
  rotate?: number;
}
const box = (label: string, x: number, y: number, w: number, h: number, extra: Partial<Block> = {}): Block => ({
  label,
  x: (x / ROOM_W) * 100,
  y: (y / ROOM_H) * 100,
  w: (w / ROOM_W) * 100,
  h: (h / ROOM_H) * 100,
  ...extra,
});
const FIXED: Block[] = [
  box("", 0, 0, 510, 265, { dark: true }),
  box("Toilets & cloakroom", 511, 0, 649, 268),
  box("Bar", 0, 266, 423, 190),
  box("Cake table", 449, 1281, 112, 112),
  box("Top table", 822, 1285, 270, 90),
  box("Memory table", 1349, 1270, 113, 112),
  box("Easel", 1860, 1255, 120, 40, { rotate: 30 }),
];

const CEREMONY: Block[] = [
  box("Registrar table", 840, 60, 320, 110),
  box("We can reserve seating for you in these first 2 rows", 120, 290, 440, 120, { note: true }),
];

// Seat and table sizes in room units (the room is 2000 wide). Pills are the guest name tags on the chairs.
export const SEAT_W = 52;
export const SEAT_H = 24;
const ringRadius = (n: number) => Math.max(90, Math.round((n * 58) / (2 * Math.PI)));
const unitsToCqw = (u: number) => `${(u / ROOM_W) * 100}cqw`;

export function FloorPlan({
  plan,
  pos,
  zoom,
  kind,
  editId,
  seatContent,
  onMove,
  onDrop,
  onTap,
}: {
  plan: PlanTable[];
  pos: Record<string, Pos>;
  zoom: number;
  kind: RoomKind;
  editId: string | null;
  seatContent: (t: PlanTable, s: number) => ReactNode;
  onMove: (id: string, p: Pos) => void;
  onDrop: (id: string, p: Pos) => void;
  onTap: (id: string) => void;
}) {
  const roomRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const grab = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);

  const at = (e: React.PointerEvent): Pos | null => {
    const el = roomRef.current;
    const g = grab.current;
    if (!el || !g) return null;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100 - g.dx;
    const y = ((e.clientY - r.top) / r.height) * 100 - g.dy;
    return { x: +Math.min(97, Math.max(3, x)).toFixed(2), y: +Math.min(97, Math.max(3, y)).toFixed(2) };
  };

  return (
    <div className="room-view">
      <div className="room" ref={roomRef} style={{ width: `${zoom * 100}%` }}>
        {(kind === "reception" ? FIXED : kind === "ceremony" ? CEREMONY : []).map((b, i) => (
          <div
            key={i}
            className={`room-block${b.dark ? " dark" : ""}${b.note ? " note" : ""}`}
            style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%`, transform: b.rotate ? `rotate(${b.rotate}deg)` : undefined }}
          >
            {b.label}
          </div>
        ))}
        {plan.length === 0 && <div className="no-tables">{kind === "ceremony" ? "No rows yet. Press \u201cSet up ceremony rows\u201d above." : "No tables for this event yet. Press \u201c+ Add table\u201d."}</div>}
        {plan.map((t) => {
          const n = t.seats.length;
          const R = ringRadius(n);
          const row = t.shape === "rect";
          const D = row ? n * 58 + 6 : 2 * R + SEAT_W + 8;
          const H = row ? SEAT_H + 26 : D;
          const p = pos[t.id] ?? { x: 50, y: 50 };
          const filled = t.seats.filter((x) => x !== null).length;
          const full = filled === n;
          return (
            <div
              key={t.id}
              className={`room-table${dragging === t.id ? " drag" : ""}${editId === t.id ? " editing" : ""}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: unitsToCqw(D), height: unitsToCqw(H) }}
              onPointerDown={(e) => {
                // Guest name tags and seats have their own drag; only the tablecloth moves the table.
                if ((e.target as Element).closest("[data-seat]")) return;
                if (e.pointerType === "mouse" && e.button !== 0) return;
                const el = roomRef.current;
                if (!el) return;
                const r = el.getBoundingClientRect();
                grab.current = {
                  dx: ((e.clientX - r.left) / r.width) * 100 - p.x,
                  dy: ((e.clientY - r.top) / r.height) * 100 - p.y,
                  sx: e.clientX,
                  sy: e.clientY,
                  moved: false,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(t.id);
              }}
              onPointerMove={(e) => {
                const g = grab.current;
                if (dragging !== t.id || !g) return;
                if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return;
                g.moved = true;
                const next = at(e);
                if (next) onMove(t.id, next);
                // Keep the table under the pointer when dragging near the edge of the scrolling room.
                const vp = roomRef.current?.parentElement;
                if (vp) {
                  const vr = vp.getBoundingClientRect();
                  if (e.clientX < vr.left + 40) vp.scrollLeft -= 14;
                  else if (e.clientX > vr.right - 40) vp.scrollLeft += 14;
                  if (e.clientY < vr.top + 40) vp.scrollTop -= 14;
                  else if (e.clientY > vr.bottom - 40) vp.scrollTop += 14;
                }
              }}
              onPointerUp={(e) => {
                const g = grab.current;
                if (dragging !== t.id || !g) return;
                const next = g.moved ? at(e) : null;
                grab.current = null;
                setDragging(null);
                if (next) onDrop(t.id, next);
                else if (!g.moved) onTap(t.id);
              }}
              onPointerCancel={() => {
                grab.current = null;
                setDragging(null);
              }}
            >
              {t.seats.map((_, s) => {
                const a = ((s + 0.5) * 2 * Math.PI) / n;
                const cx = row ? ((3 + (s + 0.5) * 58) / D) * 100 : ((D / 2 + R * Math.sin(a)) / D) * 100;
                const cy = row ? ((26 + SEAT_H / 2) / H) * 100 : ((D / 2 - R * Math.cos(a)) / D) * 100;
                return (
                  <div
                    key={s}
                    className={`seat room-seat${t.seats[s] !== null ? " taken" : ""}`}
                    data-seat=""
                    data-t={t.id}
                    data-s={s}
                    style={{ left: `${cx}%`, top: `${cy}%` }}
                  >
                    {seatContent(t, s) ?? s + 1}
                  </div>
                );
              })}
              <div
                className={`room-cloth${row ? " room-rowlabel" : ""}${full ? " full" : ""}`}
                data-table={t.id}
                style={row ? { height: `${(22 / H) * 100}%` } : { width: `${(2 * (R - 33) / D) * 100}%`, height: `${(2 * (R - 33) / D) * 100}%` }}
              >
                <b>{t.name}</b>
                <small>
                  {filled}/{n}
                  {full ? " full" : ""}
                </small>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
