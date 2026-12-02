import type { PlaceVisit } from "./app";

// Made-up coordinates over 25 km apart (STAY_RADIUS_KM), so the second starts a new stay.
const LISBON = { latitude: 38.725, longitude: -9.15 };
const PORTO = { latitude: 41.148, longitude: -8.611 };

/** Two days at Lisbon, then two at Porto: one automatic chapter, right before Porto's first day. */
export const TRIP: readonly PlaceVisit[] = [
  { day: "2025-07-12", place: LISBON },
  { day: "2025-07-13", place: LISBON },
  { day: "2025-07-14", place: PORTO },
  { day: "2025-07-15", place: PORTO },
];
