function timestampMillis(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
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

export function getNearestCampusId(location, campuses) {
  if (!Number.isFinite(location?.lat) || !Number.isFinite(location?.lng)) return null;

  let nearestCampus = null;
  let nearestDistance = Infinity;
  for (const campus of campuses) {
    if (!Number.isFinite(campus.lat) || !Number.isFinite(campus.lng)) continue;
    const distance = distanceMeters(location, campus);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestCampus = campus;
    }
  }
  return nearestCampus?.id || null;
}

export function getReportCampusId(report, campuses, assignmentStartedAt) {
  if (typeof report.campusId === "string" && report.campusId) return report.campusId;

  const reportTime = timestampMillis(report.createdAt);
  const assignmentStartTime = timestampMillis(assignmentStartedAt);
  if (
    assignmentStartTime !== null
    && (reportTime === null || reportTime < assignmentStartTime)
  ) {
    return null;
  }

  return getNearestCampusId(report, campuses);
}
