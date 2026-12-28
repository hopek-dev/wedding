"use client";

import { useRef, useState } from "react";
import type { PlanGuest, PlanTable } from "@/lib/seating-plan";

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
export function defaultSpot(index: number): Pos {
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

// Size of a table on the floor, in 1/2000ths of the room width: the chair ring grows with the seat count.
const ringRadius = (n: number) => 62 + n * 4;

export function FloorPlan({
  plan,
  pos,
  guests,
  onMove,
  onDrop,
}: {
  plan: PlanTable[];
  pos: Record<string, Pos>;
  guests: Map<string, PlanGuest>;
  onMove: (id: string, p: Pos) => void;
  onDrop: (id: string, p: Pos) => void;
}) {
  const roomRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);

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
    <div className="room-wrap">
      <p className="room-help">Drag a table to move it. The position saves automatically.</p>
      <div className="room" ref={roomRef}>
        {FIXED.map((b, i) => (
          <div
            key={i}
            className={`room-block${b.dark ? " dark" : ""}`}
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              width: `${b.w}%`,
              height: `${b.h}%`,
              transform: b.rotate ? `rotate(${b.rotate}deg)` : undefined,
            }}
          >
            {b.label}
          </div>
        ))}
        {plan.map((t) => {
          const n = t.seats.length;
          const R = ringRadius(n);
          const D = ((R + 24) * 2) / ROOM_W;
          const p = pos[t.id] ?? { x: 50, y: 50 };
          const filled = t.seats.filter((s) => s !== null).length;
          return (
            <div
              key={t.id}
              className={`room-table${dragging === t.id ? " drag" : ""}`}
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${D * 100}cqw`, height: `${D * 100}cqw` }}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse" && e.button !== 0) return;
                const el = roomRef.current;
                if (!el) return;
                const r = el.getBoundingClientRect();
                grab.current = {
                  dx: ((e.clientX - r.left) / r.width) * 100 - p.x,
                  dy: ((e.clientY - r.top) / r.height) * 100 - p.y,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(t.id);
              }}
              onPointerMove={(e) => {
                if (dragging !== t.id) return;
                const next = at(e);
                if (next) onMove(t.id, next);
              }}
              onPointerUp={(e) => {
                if (dragging !== t.id) return;
                const next = at(e);
                grab.current = null;
                setDragging(null);
                if (next) onDrop(t.id, next);
              }}
              onPointerCancel={() => {
                grab.current = null;
                setDragging(null);
              }}
            >
              {t.seats.map((id, s) => {
                const a = ((s + 0.5) * 2 * Math.PI) / n;
                const cx = 50 + ((R * Math.sin(a)) / (R + 24)) * 50;
                const cy = 50 - ((R * Math.cos(a)) / (R + 24)) * 50;
                const g = id !== null ? guests.get(id) : undefined;
                return (
                  <span
                    key={s}
                    className={`room-chair${g ? " taken" : ""}`}
                    style={{ left: `${cx}%`, top: `${cy}%`, transform: `translate(-50%,-50%) rotate(${(a * 180) / Math.PI}deg)` }}
                    title={g ? g.name : `Seat ${s + 1}`}
                  />
                );
              })}
              <div className="room-cloth" style={{ width: `${((R - 34) / (R + 24)) * 100}%`, height: `${((R - 34) / (R + 24)) * 100}%` }}>
                <b>{t.name}</b>
                <small>
                  {filled}/{n}
                </small>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
