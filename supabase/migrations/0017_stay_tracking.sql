-- Mulberry House stays: where each household stands with their room, and a log of the WhatsApp messages sent to them
-- (see /stay in the planner). One row per household, keyed by the invited guest (the one with no plus_one_of).
-- Who is staying comes from the "where are you staying" answer on each guest's RSVP; this only adds what you track.

create table stay_households (
  host_id uuid primary key references guests(id) on delete cascade,
  status text not null default 'not_booked' check (status in ('not_booked', 'booked', 'cancelled')),
  rooms int not null default 1 check (rooms >= 0),
  reference text not null default '', -- booking reference or room, whatever you want to note
  notes text not null default '',
  updated_at timestamptz not null default now()
);

-- Every time you tap WhatsApp for a household. Nothing is sent automatically.
create table stay_messages (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references guests(id) on delete cascade,
  template text not null,
  sent_at timestamptz not null default now()
);

create index stay_messages_host_idx on stay_messages(host_id);

alter table stay_households enable row level security;
alter table stay_messages enable row level security;
