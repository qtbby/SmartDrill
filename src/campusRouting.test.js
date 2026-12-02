import assert from "node:assert/strict";
import { test } from "node:test";
import { getNearestCampusId, getReportCampusId } from "./campusRouting.js";

const campuses = [
  { id: "north", lat: 7.32, lng: 125.67 },
  { id: "south", lat: 7.30, lng: 125.67 },
];

test("assigns a location to the nearest campus", () => {
  assert.equal(getNearestCampusId({ lat: 7.319, lng: 125.67 }, campuses), "north");
  assert.equal(getNearestCampusId({ lat: 7.301, lng: 125.67 }, campuses), "south");
  assert.equal(getNearestCampusId({}, campuses), null);
});

test("keeps reports from before campus routing unassigned unless manually assigned", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  assert.equal(
    getReportCampusId({ lat: 7.319, lng: 125.67, createdAt: new Date("2025-12-31T23:59:59Z") }, campuses, start),
    null,
  );
  assert.equal(
    getReportCampusId({ campusId: "south", lat: 7.319, lng: 125.67 }, campuses, start),
    "south",
  );
  assert.equal(
    getReportCampusId({ lat: 7.319, lng: 125.67, createdAt: new Date("2026-01-01T00:00:00Z") }, campuses, start),
    "north",
  );
});
