import { WEDDING } from "@/lib/site-content";
import { formatOrdinalDate } from "@/lib/format";

// The rooms Mulberry House holds for the wedding, from the venue's rooming list (Jan to Dec 2027). Guests choose a room on
// /rooms/[their link]; the planner turns the choices into the venue's rooming list (see /stay).

export type RoomArea = "main-first" | "main-top" | "courtyard-large" | "courtyard-small";

export const AREAS: Array<{ id: RoomArea; label: string; blurb: string }> = [
  { id: "main-first", label: "Main House, first floor", blurb: "One flight of stairs. There is no lift." },
  { id: "main-top", label: "Main House, top floor", blurb: "Two flights of stairs. There is no lift." },
  { id: "courtyard-large", label: "Large courtyard rooms", blurb: "Ground level, a sofa bed for children, and no stairs." },
  { id: "courtyard-small", label: "Small courtyard rooms", blurb: "Ground level and no stairs, for two guests." },
];

export interface Room {
  id: string;
  name: string;
  type: string;
  area: RoomArea;
  rate: number | null; // per night, bed and breakfast, based on 2 people; null = not for guests to pay for
  rateNote?: string;
  maxAdults: number;
  maxChildren: number; // children or a teenager, on the Z-bed or sofa bed (adults cannot use these)
  extraBed: "Z-bed" | "sofa bed" | null;
  cots: number; // travel cots that can fit
  dogFriendly: boolean;
  wheelchair: boolean; // marked wheelchair accessible by the venue
  capacityText: string; // as the venue words it
  features: string[];
  reserved?: string; // not offered to guests: why
}

// Rooms are confirmed for the night of the wedding only. Whether the venue can also offer the night before is not known
// until 18th January (it depends on that night not being booked for another wedding), so guests can ask for it and we tell them then.
const nightOf = (offset: number) => {
  const d = new Date(`${WEDDING.date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return formatOrdinalDate(d, { weekday: "long", month: "long", year: "numeric", timeZone: "UTC" });
};
export const WEDDING_NIGHT = nightOf(0);
export const NIGHT_BEFORE = nightOf(-1);
export const NIGHT_BEFORE_ANSWER = "18th January";

export const Z_BED_PRICE = 15; // per person per night, includes breakfast and linen
export const DOG_PRICE = 15; // per dog, includes a bed, treats and a water bowl

export const ROOMS: Room[] = [
  { id: "apple", name: "Apple", type: "Classic House Double", area: "main-first", rate: 170, maxAdults: 2, maxChildren: 0, extraBed: null, cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 max.", features: ["Just off the Flat Lounge"] },
  { id: "cherry", name: "Cherry", type: "Classic House Double", area: "main-first", rate: 170, maxAdults: 2, maxChildren: 0, extraBed: null, cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 max.", features: ["Just off the Flat Lounge"] },
  { id: "pear", name: "Pear", type: "Classic House Double", area: "main-first", rate: 170, maxAdults: 2, maxChildren: 0, extraBed: null, cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 max.", features: ["Just off the Flat Lounge"] },

  { id: "cornflower", name: "Cornflower", type: "Deluxe House Double", area: "main-top", rate: 200, maxAdults: 2, maxChildren: 1, extraBed: "Z-bed", cots: 1, dogFriendly: false, wheelchair: false, capacityText: "3 max. (can fit an extra Z-bed or cot)", features: ["Newly refurbished 2026", "Walk-in shower, no bathtub"] },
  { id: "briar", name: "Briar", type: "Deluxe House Double", area: "main-top", rate: 200, rateNote: "Rate based on 2 people; the venue will confirm any extra for more adults.", maxAdults: 4, maxChildren: 1, extraBed: "Z-bed", cots: 1, dogFriendly: false, wheelchair: false, capacityText: "4 to 6 max. (2 double beds; can fit an extra Z-bed and a travel cot)", features: ["Newly refurbished 2026", "Two double beds"] },
  { id: "honeysuckle", name: "Honeysuckle", type: "Deluxe House Double", area: "main-top", rate: 200, maxAdults: 2, maxChildren: 1, extraBed: "Z-bed", cots: 1, dogFriendly: false, wheelchair: false, capacityText: "3 max. (can fit an extra Z-bed)", features: ["Newly refurbished 2027"] },
  { id: "willow", name: "Willow", type: "Cosy Deluxe House Double", area: "main-top", rate: 185, maxAdults: 2, maxChildren: 0, extraBed: null, cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 max.", features: ["Newly refurbished 2026"] },

  { id: "basil", name: "Basil", type: "Superior Double Room", area: "courtyard-large", rate: 195, maxAdults: 2, maxChildren: 2, extraBed: "sofa bed", cots: 1, dogFriendly: true, wheelchair: false, capacityText: "2 adults + 2 children (2 children or 1 teenager on the pull-out sofa bed)", features: ["Luxury double vanity, large shower, no bathtub", "Can be twinned"] },
  { id: "bergamot", name: "Bergamot", type: "Superior Double Room", area: "courtyard-large", rate: 195, maxAdults: 2, maxChildren: 2, extraBed: "sofa bed", cots: 1, dogFriendly: true, wheelchair: true, capacityText: "2 adults + 2 children (2 children or 1 teenager on the pull-out sofa bed)", features: ["Luxury double vanity, large shower, no bathtub", "Can be twinned"] },
  { id: "geranium", name: "Geranium", type: "Superior Double Room", area: "courtyard-large", rate: 195, maxAdults: 2, maxChildren: 2, extraBed: "sofa bed", cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 adults + 2 children (2 children or 1 teenager on the pull-out sofa bed)", features: ["Luxury double vanity, large shower, no bathtub"] },
  { id: "lavender", name: "Lavender", type: "Superior Double Room", area: "courtyard-large", rate: 195, maxAdults: 2, maxChildren: 2, extraBed: "sofa bed", cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 adults + 2 children (2 children or 1 teenager on the pull-out sofa bed)", features: ["Luxury single vanity, large shower and bathtub"] },
  { id: "neroli", name: "Neroli", type: "Superior Double Room", area: "courtyard-large", rate: 195, maxAdults: 2, maxChildren: 2, extraBed: "sofa bed", cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 adults + 2 children (2 children or 1 teenager on the pull-out sofa bed)", features: ["Luxury single vanity, large shower and bathtub"] },

  ...["Chamomile", "Coriander", "Eucalyptus", "Jasmine", "Mandarin", "Oregano", "Peppermint", "Rosemary", "Sage", "Tarragon", "Thyme", "Ylang Ylang"].map(
    (name): Room => ({ id: name.toLowerCase().replace(/\s+/g, "-"), name, type: "Small Double Room", area: "courtyard-small", rate: 165, maxAdults: 2, maxChildren: 0, extraBed: null, cots: 1, dogFriendly: false, wheelchair: false, capacityText: "2 max.", features: [] })
  ),
];

export const roomById = (id: string) => ROOMS.find((r) => r.id === id);
export const BOOKABLE_ROOMS = ROOMS.filter((r) => !r.reserved).length;

// What a guest tells us for a room.
export interface RoomChoice {
  guest_names: string; // who is in the room
  phone: string;
  email: string; // the venue emails the payment link here
  adults: number;
  children: number; // on the Z-bed or sofa bed
  cots: number;
  dogs: number;
  ramp: boolean; // needs the portable ramp (courtyard rooms)
  early_checkin: boolean; // would like the 12.30PM early check-in, which the venue cannot guarantee
  night_before: boolean; // would also like the night before the wedding, if the venue can offer it (known on 18th January)
  notes: string;
}

export interface RoomSelection extends RoomChoice {
  room_id: string;
  host_id: string;
  created_at: string;
}

// One night: the room rate plus the extras. Returns null for a room that isn't priced for guests.
export function estimateTotal(room: Room, c: Pick<RoomChoice, "children" | "dogs">): number | null {
  if (room.rate === null) return null;
  return room.rate + c.children * Z_BED_PRICE + c.dogs * DOG_PRICE;
}

// Checks a choice against the room's limits. Returns a message for the guest, or null when it is fine.
export function checkChoice(room: Room, c: RoomChoice): string | null {
  if (room.reserved) return `${room.name} is not available to guests.`;
  if (!c.guest_names.trim()) return "Please add the names of who is staying in the room.";
  if (!/^\S+@\S+\.\S+$/.test(c.email.trim())) return "Please add an email address: Mulberry House sends the payment link there.";
  if (c.phone.replace(/\D/g, "").length < 7) return "Please add a contact phone number.";
  const whole = (n: number) => Number.isInteger(n) && n >= 0;
  if (![c.adults, c.children, c.cots, c.dogs].every(whole)) return "Numbers of people, cots and dogs must be whole numbers.";
  if (c.adults < 1) return "At least one adult needs to stay in the room.";
  if (c.adults > room.maxAdults) return `${room.name} sleeps ${room.maxAdults} adult${room.maxAdults === 1 ? "" : "s"} at most.`;
  if (c.children > room.maxChildren) {
    return room.maxChildren === 0
      ? `${room.name} can't take an extra bed. Children can't be added to this room.`
      : `${room.name} has space for ${room.maxChildren} child${room.maxChildren === 1 ? "" : "ren"} on the ${room.extraBed}. Z-beds and sofa beds are for children or a teenager only.`;
  }
  if (c.cots > room.cots) return `${room.name} can fit ${room.cots} travel cot${room.cots === 1 ? "" : "s"}.`;
  if (c.dogs > 0 && !room.dogFriendly) return `${room.name} is not dog friendly.`;
  if (c.dogs > 2) return "Please contact us if you are bringing more than 2 dogs.";
  return null;
}

export const emptyChoice = (): RoomChoice => ({ guest_names: "", phone: "", email: "", adults: 2, children: 0, cots: 0, dogs: 0, ramp: false, early_checkin: false, night_before: false, notes: "" });

// Photos for specific rooms, by room id. A room without an entry shows no photo.
const PHOTO_BY_ROOM: Record<string, string> = {
  briar: "/rooms/family-two-beds.png",
  cornflower: "/rooms/deluxe-house-double.png",
  coriander: "/rooms/small-double.png",
  geranium: "/rooms/superior-double.png",
  pear: "/rooms/classic-house-double.png",
  willow: "/rooms/willow.png",
};
export function roomPhoto(room: Pick<Room, "id">): string | null {
  return PHOTO_BY_ROOM[room.id] ?? null;
}

// For a room with no photo yet: the room of the same type that does have one, to point guests at ("similar to ...").
export function similarRoomWithPhoto(room: Pick<Room, "id" | "type">): Room | null {
  const withPhoto = ROOMS.filter((r) => r.id !== room.id && r.type === room.type && roomPhoto(r));
  return withPhoto.find((r) => r.id !== "briar") ?? withPhoto[0] ?? null;
}
