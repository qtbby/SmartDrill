import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregatePresenceByZone, getFreshPresence } from "./activePresence.js";
import { calculateMaxFlow } from "./maxFlowCalculator.js";

test("presence hides stale and other-campus records and aggregates active users by zone", () => {
  const now = 2_000_000;
  const records = [
    { uid: "u1", campusId: "north", zone: "Gym", lat: 7, lng: 125, lastSeen: new Date(now - 1000) },
    { uid: "u2", campusId: "north", zone: "Gym", lat: 7.1, lng: 125.1, lastSeen: new Date(now - 2000) },
    { uid: "u3", campusId: "south", zone: "Gym", lat: 8, lng: 126, lastSeen: new Date(now - 1000) },
    { uid: "u4", campusId: "north", zone: "Old", lat: 7, lng: 125, lastSeen: new Date(now - 600_001) },
  ];

  const fresh = getFreshPresence(records, "north", now);
  assert.equal(fresh.length, 2);
  assert.deepEqual(aggregatePresenceByZone(fresh, [{ id: "north", name: "North Campus" }]), [{
    campusId: "north",
    campusName: "North Campus",
    zone: "Gym",
    count: 2,
    lat: 7.05,
    lng: 125.05,
  }]);
});

test("presence freshness includes the exact ten-minute cutoff but rejects missing and future timestamps", () => {
  const now = 2_000_000;
  const records = [
    { uid: "edge", campusId: "north", zone: "Gym", lat: 7, lng: 125, lastSeen: new Date(now - 600_000) },
    { uid: "missing", campusId: "north", zone: "Gym", lat: 7, lng: 125 },
    { uid: "future", campusId: "north", zone: "Gym", lat: 7, lng: 125, lastSeen: new Date(now + 1) },
  ];

  assert.deepEqual(getFreshPresence(records, "north", now).map(({ uid }) => uid), ["edge"]);
});

test("max flow routes crowd through configured capacities and reports the cut bottleneck", () => {
  const result = calculateMaxFlow({
    zoneCounts: [{ zone: "Academic Building", count: 240 }],
    routes: [
      { fromNode: "Academic Building", toNode: "Main Walkway", capacityPerMinute: 100 },
      {
        fromNode: "Main Walkway",
        toNode: "",
        evacuationLocationId: "east-gate",
        capacityPerMinute: 12,
      },
    ],
    evacuationLocations: [{ id: "east-gate", name: "East Gate", kind: "point", active: true }],
    windowMinutes: 10,
  });

  assert.equal(result.totalDemandPerMinute, 24);
  assert.equal(result.totalFlowPerMinute, 12);
  assert.equal(result.totalFlowInWindow, 120);
  assert.equal(result.allDemandRouted, false);
  assert.deepEqual(result.unservedZones.map(({ zone }) => zone), ["Academic Building"]);
  assert.equal(result.bottlenecks[0].capacityPerMinute, 12);
  assert.equal(result.bottlenecks[0].flowPerMinute, 12);
  assert.deepEqual(result.guidance.map(({ locationName }) => locationName), ["East Gate"]);
  assert.equal(result.sinkCapacityKnown, false);
});

test("max flow splits evacuation routes and ignores inactive destinations", () => {
  const result = calculateMaxFlow({
    zoneCounts: [{ zone: "Gym", count: 200 }],
    routes: [
      {
        fromNode: "Gym",
        toNode: "",
        evacuationLocationId: "north",
        capacityPerMinute: 10,
      },
      {
        fromNode: "Gym",
        toNode: "",
        evacuationLocationId: "south",
        capacityPerMinute: 10,
      },
    ],
    evacuationLocations: [
      { id: "north", name: "North Gate", active: true },
      { id: "south", name: "South Gate", active: true },
      { id: "closed", name: "Closed Gate", active: false },
    ],
    windowMinutes: 10,
  });

  assert.equal(result.totalFlowPerMinute, 20);
  assert.equal(result.allDemandRouted, true);
  assert.deepEqual(result.guidance.map(({ locationName }) => locationName).sort(), ["North Gate", "South Gate"]);
});
