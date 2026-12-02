export const ACTIVE_PRESENCE_MAX_AGE_MS = 10 * 60 * 1000;

function timestampMillis(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return null;
}

export function getFreshPresence(records, campusId, now = Date.now()) {
  return (Array.isArray(records) ? records : []).filter((record) => {
    const seenAt = timestampMillis(record.lastSeen);
    return typeof record.uid === "string"
      && typeof record.campusId === "string"
      && (campusId === "all" || record.campusId === campusId)
      && Number.isFinite(record.lat)
      && record.lat >= -90
      && record.lat <= 90
      && Number.isFinite(record.lng)
      && record.lng >= -180
      && record.lng <= 180
      && typeof record.zone === "string"
      && record.zone.trim().length > 0
      && seenAt !== null
      && seenAt <= now
      && now - seenAt <= ACTIVE_PRESENCE_MAX_AGE_MS;
  });
}

export function aggregatePresenceByZone(records, campuses = []) {
  const campusNames = new Map(campuses.map((campus) => [campus.id, campus.name || "Campus"]));
  const groups = new Map();
  records.forEach((record) => {
    const zone = record.zone.trim();
    const key = `${record.campusId}\u0000${zone}`;
    const group = groups.get(key) || {
      campusId: record.campusId,
      campusName: campusNames.get(record.campusId) || record.campusId,
      zone,
      count: 0,
      latTotal: 0,
      lngTotal: 0,
      coordinateCount: 0,
    };
    group.count += 1;
    group.latTotal += record.lat;
    group.lngTotal += record.lng;
    group.coordinateCount += 1;
    groups.set(key, group);
  });

  return [...groups.values()]
    .map(({ latTotal, lngTotal, coordinateCount, ...group }) => ({
      ...group,
      lat: latTotal / coordinateCount,
      lng: lngTotal / coordinateCount,
    }))
    .sort((first, second) =>
      first.campusName.localeCompare(second.campusName) || first.zone.localeCompare(second.zone));
}
