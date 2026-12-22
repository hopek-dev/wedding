-- Rooms at Mulberry House chosen by guests (on /rooms/[their link]). One row per room, and a room can only be held by
-- one household, so the first guest to choose it gets it. The rooms themselves are listed in src/lib/rooms.ts.

create table stay_room_selections (
  room_id text primary key,
  host_id uuid not null references guests(id) on delete cascade, -- the invited guest the household is keyed by
  guest_names text not null,
  phone text not null default '',
  email text not null default '',
  adults int not null default 2 check (adults >= 1),
  children int not null default 0 check (children >= 0), -- on the Z-bed or sofa bed
  cots int not null default 0 check (cots >= 0),
  dogs int not null default 0 check (dogs >= 0),
  ramp boolean not null default false,
  early_checkin boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index stay_room_selections_host_idx on stay_room_selections(host_id);

alter table stay_room_selections enable row level security;
