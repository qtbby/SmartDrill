import { reportConfidence } from "./config.js";

function toDate(value) {
  if (value && typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function distanceMeters(first, second) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDifference = radians(second.lat - first.lat);
  const longitudeDifference = radians(second.lng - first.lng);
  const firstLatitude = radians(first.lat);
  const secondLatitude = radians(second.lat);
  const haversine =
    Math.sin(latitudeDifference / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDifference / 2) ** 2;

  return 6_371_000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

export function getNearbyUniqueUserCount(report, reports) {
  const reportTime = toDate(report.createdAt);
  if (!reportTime) return 0;

  const timeWindowMs = reportConfidence.timeWindowMinutes * 60 * 1000;
  const nearbyUsers = new Set();

  for (const candidate of reports) {
    const candidateTime = toDate(candidate.createdAt);
    if (
      candidate.type !== report.type ||
      typeof candidate.userId !== "string" ||
      !candidateTime ||
      Math.abs(candidateTime.getTime() - reportTime.getTime()) > timeWindowMs ||
      distanceMeters(report, candidate) > reportConfidence.nearbyMeters
    ) {
      continue;
    }

    nearbyUsers.add(candidate.userId);
  }

  return nearbyUsers.size;
}

export function formatReportTime(value) {
  const date = toDate(value);
  return date ? date.toLocaleString() : "Time unavailable";
}

export function formatCoordinates(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return "Location unavailable";
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
