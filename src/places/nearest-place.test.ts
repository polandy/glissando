import { describe, expect, it } from "vitest";
import { nearestPlace, parsePlaceList, PLACE_LOOKUP_MAX_KM } from "./nearest-place";

// A hand-written stand-in for the GeoNames TSV; each place proves one behaviour.
const LISBON = "Lisbon\t38.717\t-9.133";
const SINTRA = "Sintra\t38.800\t-9.378";
const FARO = "Faro\t37.017\t-7.935";
// Sits just east of the antimeridian; proves longitude-cell wraparound.
const DATELINE_PLACE = "Dateline Place\t10.000\t179.950";
// Sits close to the north pole; proves latitude cells beyond the pole don't crash the lookup.
const POLE_PLACE = "Pole Place\t89.900\t10.000";
// Just across a latitude-cell boundary from its query: proves the neighbour-cell search.
const GRID_BOUNDARY_TOWN = "Grid Boundary Town\t40.001\t2.001";
// Alone, so it proves the PLACE_LOOKUP_MAX_KM boundary with nothing else near.
const BOUNDARY_TOWN = "Boundary Town\t0.000\t50.000";

// Proves the longitude span of the cell search widens with latitude.
const HIGH_LATITUDE_PLACE = "High Latitude Place\t70.000\t0.900";

const FIXTURE_TSV = [
  LISBON,
  SINTRA,
  FARO,
  DATELINE_PLACE,
  POLE_PLACE,
  GRID_BOUNDARY_TOWN,
  BOUNDARY_TOWN,
].join("\n");

const fixtureIndex = () => parsePlaceList(FIXTURE_TSV);

describe("parsePlaceList", () => {
  it("parses a well-formed TSV place list", () => {
    const index = fixtureIndex();

    expect(nearestPlace(index, 38.717, -9.133)).toEqual({
      name: "Lisbon",
      latitude: 38.717,
      longitude: -9.133,
    });
  });

  it("parses a trailing newline's empty final line without error", () => {
    expect(() => parsePlaceList(`${FIXTURE_TSV}\n`)).not.toThrow();
  });

  it("returns an index that resolves every lookup to null when given an empty string", () => {
    const index = parsePlaceList("");

    expect(nearestPlace(index, 38.717, -9.133)).toBeNull();
  });

  it.each([
    ["too few columns", "Nowhere\t38.717"],
    ["too many columns", "Nowhere\t38.717\t-9.133\textra"],
    ["a non-numeric latitude", "Nowhere\tabc\t-9.133"],
    ["a non-numeric longitude", "Lisbon\t38.717\tabc"],
    ["an empty name", "\t38.717\t-9.133"],
  ])("throws naming the bad line on %s", (_, badLine) => {
    const tsvWithBadLine = [LISBON, badLine, SINTRA].join("\n");

    expect(() => parsePlaceList(tsvWithBadLine)).toThrow(/line 2/);
  });
});

describe("nearestPlace", () => {
  it("resolves a place's exact coordinates to that place, at distance 0", () => {
    const index = fixtureIndex();

    expect(nearestPlace(index, 37.017, -7.935)).toEqual({
      name: "Faro",
      latitude: 37.017,
      longitude: -7.935,
    });
  });

  it("resolves a point near Lisbon to Lisbon, not the more distant Sintra or Faro", () => {
    const index = fixtureIndex();

    const result = nearestPlace(index, 38.72, -9.14);

    expect(result?.name).toBe("Lisbon");
  });

  it("picks the actually-nearer of two close places, proven by distance, not just any match", () => {
    const index = fixtureIndex();
    // Haversine-measured ~12.48 km from Lisbon, ~10.68 km from Sintra; Faro ~226 km off.
    const query = { latitude: 38.76170862967957, longitude: -9.26497125628306 };

    const result = nearestPlace(index, query.latitude, query.longitude);

    expect(result?.name).toBe("Sintra");
  });

  it("returns null for a point far from every bundled place", () => {
    const index = fixtureIndex();

    // Mid-Atlantic: thousands of km from every fixture place above.
    expect(nearestPlace(index, 38.0, -30.0)).toBeNull();
  });

  it("finds a place just inside PLACE_LOOKUP_MAX_KM", () => {
    const index = fixtureIndex();
    // 0.4487614813534465° due north of (0, 50) is 49.9 km along the meridian.
    const justInsideKm = 49.9;
    expect(justInsideKm).toBeLessThan(PLACE_LOOKUP_MAX_KM);

    const result = nearestPlace(index, 0.4487614813534465, 50.0);

    expect(result?.name).toBe("Boundary Town");
  });

  it("returns null for a point just outside PLACE_LOOKUP_MAX_KM from the same place", () => {
    const index = fixtureIndex();
    // 0.450560124565284° due north of (0, 50) is 50.1 km, just past the boundary.
    const justOutsideKm = 50.1;
    expect(justOutsideKm).toBeGreaterThan(PLACE_LOOKUP_MAX_KM);

    const result = nearestPlace(index, 0.450560124565284, 50.0);

    expect(result).toBeNull();
  });

  it("finds a place in a neighbouring grid cell, not just the query's own cell", () => {
    const index = fixtureIndex();
    // Latitude 39.999 is cell 39, the place 40.001 is cell 40, ~0.22 km away.
    const result = nearestPlace(index, 39.999, 2.001);

    expect(result?.name).toBe("Grid Boundary Town");
  });

  it("finds a place across the antimeridian, proving longitude-cell wraparound", () => {
    const index = fixtureIndex();
    // ~10.95 km across the antimeridian; without wraparound the cells differ by hundreds.
    const result = nearestPlace(index, 10.0, -179.95);

    expect(result?.name).toBe("Dateline Place");
  });

  it("finds a place two longitude cells away at 70° north, where a degree is only ~38 km wide", () => {
    const index = parsePlaceList(HIGH_LATITUDE_PLACE);
    // ~45.7 km east-west, inside PLACE_LOOKUP_MAX_KM, but longitude cells 0 and 2 apart.
    const result = nearestPlace(index, 70.0, 2.1);

    expect(result?.name).toBe("High Latitude Place");
  });

  it("finds a place near the pole without crashing or misbehaving", () => {
    const index = fixtureIndex();
    // The neighbour search at 89.999 reaches a cell beyond latitude 90 that does not exist.
    const result = nearestPlace(index, 89.999, 10.05);

    expect(result?.name).toBe("Pole Place");
  });
});
