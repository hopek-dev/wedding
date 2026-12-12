-- Countdown messages: WhatsApp messages the planner sends to guests on set dates in the run-up to the wedding
-- (see /countdown in the planner). The messages open in WhatsApp for the planner to send; nothing is sent automatically.

create table countdown_messages (
  id uuid primary key default gen_random_uuid(),
  title text not null, -- the planner's own label, never shown to guests
  days_before int check (days_before >= 0), -- due this many days before the wedding...
  send_on date, -- ...or on this fixed date (for one-off updates)
  body text not null, -- the message; a blank line starts a new paragraph
  links text[] not null default '{}', -- rsvp, schedule, gifts, faq, travel, stay, story
  audience text not null default 'not_declined' check (audience in ('everyone', 'not_declined', 'not_replied', 'attending')),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (days_before is not null or send_on is not null)
);

-- A row means "this guest's message was sent". Deleting the row marks it as not sent again.
create table countdown_sends (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references countdown_messages(id) on delete cascade,
  guest_id uuid not null references guests(id) on delete cascade,
  sent_at timestamptz not null default now(),
  unique (message_id, guest_id)
);

create index countdown_sends_message_idx on countdown_sends(message_id);

alter table countdown_messages enable row level security;
alter table countdown_sends enable row level security;
