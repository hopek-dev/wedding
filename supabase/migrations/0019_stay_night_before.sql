-- Guests can ask for the night before the wedding as well. Mulberry House has only confirmed rooms for the night of the
-- wedding; whether the night before is possible is known on 17th January. Run after 0018_stay_rooms.sql.

alter table stay_room_selections add column night_before boolean not null default false;
