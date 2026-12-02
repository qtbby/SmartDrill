import test from "node:test";
import assert from "node:assert/strict";
import { getNearbyUniqueUserCount } from "./reportConfidence.js";

function report(id, userId, type, lat, lng, minutesAfterStart) {
  return {
    id,
    userId,
    type,
    lat,
    lng,
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, minutesAfterStart)),
  };
}

test("counts each nearby reporter once, even when one user submits more than once", () => {
  const reports = [
    report("focus", "user-a", "fire", 7.31, 125.67, 0),
    report("duplicate", "user-a", "fire", 7.3101, 125.67, 1),
    report("second", "user-b", "fire", 7.31, 125.6701, 2),
    report("third", "user-c", "fire", 7.31, 125.6702, 3),
  ];

  assert.equal(getNearbyUniqueUserCount(reports[0], reports), 3);
});

test("counts reports at the distance and time limits and ignores reports outside them", () => {
  const start = report("focus", "user-a", "flood", 7.31, 125.67, 0);
  const atDistanceLimit = report("edge-distance", "user-b", "flood", 7.31 + 500 / 111_320, 125.67, 5);
  const outsideDistance = report("far", "user-c", "flood", 7.31 + 501 / 111_320, 125.67, 1);
  const outsideTime = report("late", "user-d", "flood", 7.31, 125.67, 6);
  const differentType = report("other", "user-e", "storm", 7.31, 125.67, 1);

  assert.equal(
    getNearbyUniqueUserCount(start, [start, atDistanceLimit, outsideDistance, outsideTime, differentType]),
    2,
  );
});
