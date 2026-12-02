import { useEffect, useState } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Polygon, Polyline, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";

const MIN_MAP_ZOOM = 3;
const MAX_MAP_ZOOM = 19;

function readStoredZoom(storageKey, onZoomError) {
  if (!storageKey) return null;

  try {
    const storedZoom = window.localStorage.getItem(storageKey);
    if (storedZoom === null) return null;
    const zoom = Number(storedZoom);
    return Number.isFinite(zoom) && zoom >= MIN_MAP_ZOOM && zoom <= MAX_MAP_ZOOM
      ? zoom
      : null;
  } catch (error) {
    onZoomError(`Could not restore saved map zoom: ${error.message}`);
    return null;
  }
}

function PersistMapZoom({ storageKey, onZoomError }) {
  const map = useMap();

  useEffect(() => {
    if (!storageKey) return undefined;

    const storedZoom = readStoredZoom(storageKey, onZoomError);
    if (storedZoom !== null) map.setZoom(storedZoom, { animate: false });

    function saveZoom() {
      try {
        window.localStorage.setItem(storageKey, String(map.getZoom()));
        onZoomError("");
      } catch (error) {
        onZoomError(`Could not save map zoom: ${error.message}`);
      }
    }

    map.on("zoomend", saveZoom);
    return () => map.off("zoomend", saveZoom);
  }, [map, storageKey, onZoomError]);

  return null;
}

function RecenterControl({ campusLocation }) {
  const map = useMap();

  useEffect(() => {
    map.setView(campusLocation.center, campusLocation.zoom);
  }, [map, campusLocation.center[0], campusLocation.center[1], campusLocation.zoom]);

  useEffect(() => {
    const control = L.control({ position: "topright" });
    let button;

    control.onAdd = () => {
      button = L.DomUtil.create("button", "map-recenter-button");
      button.type = "button";
      button.textContent = "Return to campus";
      button.setAttribute("aria-label", "Return map to the campus center");
      L.DomEvent.disableClickPropagation(button);
      L.DomEvent.disableScrollPropagation(button);
      L.DomEvent.on(button, "click", () => map.setView(campusLocation.center, campusLocation.zoom));
      return button;
    };

    control.addTo(map);
    return () => control.remove();
  }, [map, campusLocation.center[0], campusLocation.center[1], campusLocation.zoom]);

  return null;
}

function MapClickHandler({ enabled, onMapPick }) {
  useMapEvents({
    click(event) {
      if (enabled) onMapPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    },
  });

  return null;
}

function MapInteractionLock({ locked }) {
  const map = useMap();

  useEffect(() => {
    const interactions = [
      map.dragging,
      map.scrollWheelZoom,
      map.doubleClickZoom,
      map.touchZoom,
      map.boxZoom,
      map.keyboard,
    ];

    interactions.forEach((interaction) => {
      if (locked) interaction.disable();
      else interaction.enable();
    });

    return () => interactions.forEach((interaction) => interaction.enable());
  }, [map, locked]);

  return null;
}

function FocusEvacuationLocation({ location }) {
  const map = useMap();
  const boundaryKey = location?.kind === "area" && Array.isArray(location.coordinates)
    ? location.coordinates.map(({ lat, lng }) => `${lat},${lng}`).join("|")
    : "";

  useEffect(() => {
    if (!location) return;

    if (location.kind === "point" && Number.isFinite(location.lat) && Number.isFinite(location.lng)) {
      map.setView([location.lat, location.lng], Math.max(map.getZoom(), 17));
      return;
    }

    if (location.kind === "area" && Array.isArray(location.coordinates) && location.coordinates.length >= 3) {
      const bounds = L.latLngBounds(location.coordinates.map(({ lat, lng }) => [lat, lng]));
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 17 });
    }
  }, [map, location?.id, location?.kind, location?.lat, location?.lng, boundaryKey]);

  return null;
}

function CampusMarkers({ campuses, autoPan }) {
  return campuses.map((campus) => (
    Number.isFinite(campus.lat) && Number.isFinite(campus.lng) ? (
      <CircleMarker
        key={`campus-${campus.id}`}
        center={[campus.lat, campus.lng]}
        radius={7}
        pathOptions={{ color: "#2568a8", fillColor: "#2f8f5b", fillOpacity: 0.9 }}
      >
        <Popup autoPan={autoPan}>
          <strong>{campus.name}</strong>
        </Popup>
      </CircleMarker>
    ) : null
  ));
}

function FitCampusBounds({ campuses, enabled, zoom, zoomStorageKey, onZoomError }) {
  const map = useMap();
  const campusBoundsKey = campuses
    .map(({ id, lat, lng }) => `${id}:${lat}:${lng}`)
    .join("|");

  useEffect(() => {
    if (!enabled) return;
    const preferredZoom = readStoredZoom(zoomStorageKey, onZoomError);
    const points = campuses
      .filter((campus) => Number.isFinite(campus.lat) && Number.isFinite(campus.lng))
      .map((campus) => [campus.lat, campus.lng]);
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], preferredZoom ?? zoom, { animate: false });
      return;
    }
    map.fitBounds(points, { padding: [36, 36], maxZoom: 14, animate: false });
    if (preferredZoom !== null) map.setZoom(preferredZoom, { animate: false });
  }, [map, campusBoundsKey, enabled, zoom, zoomStorageKey, onZoomError]);

  return null;
}

function FitEvacuationLocations({
  locations,
  campuses,
  campusLocation,
  enabled,
  zoomStorageKey,
  onZoomError,
}) {
  const map = useMap();
  const campusKey = campuses.map(({ id, lat, lng }) => `${id}:${lat}:${lng}`).join("|");
  const locationsKey = locations.map((location) => {
    const coordinates = Array.isArray(location.coordinates)
      ? location.coordinates.map(({ lat, lng }) => `${lat},${lng}`).join("|")
      : "";
    return `${location.id}:${location.kind}:${location.lat}:${location.lng}:${coordinates}`;
  }).join(";");

  useEffect(() => {
    if (!enabled) return;
    const preferredZoom = readStoredZoom(zoomStorageKey, onZoomError);

    const points = [];
    campuses.forEach((campus) => {
      if (Number.isFinite(campus.lat) && Number.isFinite(campus.lng)) {
        points.push([campus.lat, campus.lng]);
      }
    });
    locations.forEach((location) => {
      if (location.kind === "point" && Number.isFinite(location.lat) && Number.isFinite(location.lng)) {
        points.push([location.lat, location.lng]);
      } else if (location.kind === "area" && Array.isArray(location.coordinates)) {
        location.coordinates.forEach(({ lat, lng }) => {
          if (Number.isFinite(lat) && Number.isFinite(lng)) points.push([lat, lng]);
        });
      }
    });

    if (points.length === 0) {
      map.setView(campusLocation.center, preferredZoom ?? campusLocation.zoom, { animate: false });
      return;
    }

    const bounds = L.latLngBounds(points);
    if (bounds.getSouthWest().equals(bounds.getNorthEast())) {
      map.setView(bounds.getCenter(), preferredZoom ?? campusLocation.zoom, { animate: false });
      return;
    }

    map.fitBounds(bounds, { padding: [18, 18], maxZoom: campusLocation.zoom, animate: false });
    if (preferredZoom !== null) map.setZoom(preferredZoom, { animate: false });
  }, [
    map,
    campusKey,
    locationsKey,
    enabled,
    campusLocation.center[0],
    campusLocation.center[1],
    campusLocation.zoom,
    zoomStorageKey,
    onZoomError,
  ]);

  return null;
}

function EvacuationLocation({ location, autoPan }) {
  const activeColor = location.active ? "#2568a8" : "#b85f16";

  if (location.kind === "point" && typeof location.lat === "number" && typeof location.lng === "number") {
    return (
      <CircleMarker
        center={[location.lat, location.lng]}
        radius={8}
        pathOptions={{ color: activeColor, fillColor: activeColor, fillOpacity: location.active ? 0.9 : 0.35 }}
      >
        <Popup autoPan={autoPan}>
          <strong>Evacuation point: {location.name}</strong>
          {location.description && <><br />{location.description}</>}
        </Popup>
      </CircleMarker>
    );
  }

  if (location.kind === "area" && Array.isArray(location.coordinates) && location.coordinates.length >= 3) {
    return (
      <Polygon
        positions={location.coordinates.map(({ lat, lng }) => [lat, lng])}
        pathOptions={{
          color: activeColor,
          fillColor: activeColor,
          fillOpacity: location.active ? 0.18 : 0.07,
          dashArray: location.active ? undefined : "5 6",
        }}
      >
        <Popup autoPan={autoPan}>
          <strong>Evacuation area: {location.name}</strong>
          {location.description && <><br />{location.description}</>}
        </Popup>
      </Polygon>
    );
  }

  return null;
}

export default function MapPanel({
  reports,
  alerts,
  evacuationLocations,
  presenceZones = [],
  draftLocation,
  mapPickMode,
  lockMapWhilePicking = true,
  campusLocation,
  campuses = [],
  fitAllCampuses = false,
  showRecenterControl = true,
  focusLocation = null,
  fitEvacuationLocations = false,
  interactive = true,
  zoomButtons = false,
  zoomStorageKey = "",
  onMapPick,
}) {
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [tileError, setTileError] = useState(false);
  const [zoomPersistenceError, setZoomPersistenceError] = useState("");

  return (
    <div className={`map-wrapper${mapPickMode ? " map-pick-active" : ""}${mapPickMode && !lockMapWhilePicking ? " map-pick-navigable" : ""}${!interactive ? " map-fixed" : ""}`}>
      <MapContainer
        className="campus-map"
        center={campusLocation.center}
        zoom={campusLocation.zoom}
        minZoom={MIN_MAP_ZOOM}
        maxZoom={MAX_MAP_ZOOM}
        zoomControl={interactive || zoomButtons}
        dragging={interactive}
        scrollWheelZoom={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        boxZoom={interactive}
        keyboard={interactive}
      >
        <MapInteractionLock locked={!interactive || Boolean(mapPickMode && lockMapWhilePicking)} />
        <PersistMapZoom storageKey={zoomStorageKey} onZoomError={setZoomPersistenceError} />
        <MapClickHandler enabled={Boolean(mapPickMode)} onMapPick={onMapPick} />
        {showRecenterControl && <RecenterControl campusLocation={campusLocation} />}
        <FitCampusBounds
          campuses={campuses}
          enabled={fitAllCampuses}
          zoom={campusLocation.zoom}
          zoomStorageKey={zoomStorageKey}
          onZoomError={setZoomPersistenceError}
        />
        <FocusEvacuationLocation location={focusLocation} />
        <FitEvacuationLocations
          locations={evacuationLocations}
          campuses={campuses}
          campusLocation={campusLocation}
          enabled={fitEvacuationLocations}
          zoomStorageKey={zoomStorageKey}
          onZoomError={setZoomPersistenceError}
        />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          eventHandlers={{
            load: () => setTilesLoaded(true),
            tileerror: () => {
              setTileError(true);
              setTilesLoaded(true);
            },
          }}
        />
        {reports.map((report) => (
          <CircleMarker
            key={`report-${report.id}`}
            center={[report.lat, report.lng]}
            radius={10}
            pathOptions={{
              color: "#f59e0b",
              fillColor: "#f59e0b",
              fillOpacity: 0.95,
              className: "sos-marker",
            }}
          >
            <Popup autoPan={interactive}>
              <strong>Pending {report.type} report</strong>
              <br />
              {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
            </Popup>
          </CircleMarker>
        ))}
        {alerts.map((alert) => (
          <CircleMarker
            key={`alert-${alert.id}`}
            center={[alert.lat, alert.lng]}
            radius={10}
            pathOptions={{ color: "#f59e0b", fillColor: "#b85f16", fillOpacity: 0.9 }}
          >
            <Popup autoPan={interactive}>
              <strong>Active {alert.type} alert</strong>
              <br />
              {alert.message}
            </Popup>
          </CircleMarker>
        ))}
        {evacuationLocations.map((location) => (
          <EvacuationLocation key={`evacuation-${location.id}`} location={location} autoPan={interactive} />
        ))}
        {presenceZones.map((zone) => (
          <CircleMarker
            key={`presence-${zone.campusId}-${zone.zone}`}
            center={[zone.lat, zone.lng]}
            radius={Math.min(30, 8 + Math.sqrt(zone.count) * 2.5)}
            pathOptions={{
              color: "#f59e0b",
              fillColor: "#f59e0b",
              fillOpacity: 0.3,
              weight: 2,
            }}
          >
            <Popup autoPan={interactive}>
              <strong>{zone.zone}</strong>
              <br />
              {zone.count.toLocaleString()} active evacuees
              <br />
              {zone.campusName}
            </Popup>
          </CircleMarker>
        ))}
        <CampusMarkers campuses={campuses} autoPan={interactive} />
        {draftLocation?.kind === "point" && Number.isFinite(draftLocation.lat) && Number.isFinite(draftLocation.lng) && (
          <CircleMarker
            center={[draftLocation.lat, draftLocation.lng]}
            radius={5}
            pathOptions={{ color: "#f59e0b", fillColor: "#f59e0b", fillOpacity: 0.9 }}
          >
            <Popup autoPan={interactive}>New evacuation point</Popup>
          </CircleMarker>
        )}
        {draftLocation?.kind === "area" && draftLocation.coordinates.length >= 2 && (
          draftLocation.coordinates.length >= 3 ? (
            <Polygon
              positions={draftLocation.coordinates.map(({ lat, lng }) => [lat, lng])}
              pathOptions={{ color: "#f59e0b", fillColor: "#f59e0b", fillOpacity: 0.16, dashArray: "5 6" }}
            />
          ) : (
            <Polyline
              positions={draftLocation.coordinates.map(({ lat, lng }) => [lat, lng])}
              pathOptions={{ color: "#f59e0b", dashArray: "5 6" }}
            />
          )
        )}
        {draftLocation?.kind === "area" && draftLocation.coordinates.map((point, index) => (
          <CircleMarker
            key={`draft-area-vertex-${index}`}
            center={[point.lat, point.lng]}
            radius={6}
            pathOptions={{ color: "#ffffff", fillColor: "#f59e0b", fillOpacity: 1, weight: 2 }}
          >
            <Popup autoPan={interactive}>Boundary point {index + 1}</Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      {mapPickMode && (
        <div className="map-notice map-pick-notice">
          {mapPickMode === "point" && !lockMapWhilePicking
            ? "Click the map to place or move the point."
            : mapPickMode === "area"
              ? "Map controls are paused. Click once per corner; use Undo point to correct the last one."
              : mapPickMode === "point"
                ? "Map controls are paused. Click once to place the point."
                : "Map controls are paused. Click once to set the campus center."}
        </div>
      )}
      {!tilesLoaded && <div className="map-notice"><span className="spinner" />Loading OpenStreetMap tiles...</div>}
      {tileError && <div className="map-notice map-error">Some map tiles could not load. Check your connection.</div>}
      {zoomPersistenceError && <div className="map-notice map-error">{zoomPersistenceError}</div>}
    </div>
  );
}
