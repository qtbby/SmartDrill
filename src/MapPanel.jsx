import { useEffect, useState } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Polygon, Polyline, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";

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

function CampusMarkers({ campuses }) {
  return campuses.map((campus) => (
    Number.isFinite(campus.lat) && Number.isFinite(campus.lng) ? (
      <CircleMarker
        key={`campus-${campus.id}`}
        center={[campus.lat, campus.lng]}
        radius={7}
        pathOptions={{ color: "#2568a8", fillColor: "#2f8f5b", fillOpacity: 0.9 }}
      >
        <Popup>
          <strong>{campus.name}</strong>
        </Popup>
      </CircleMarker>
    ) : null
  ));
}

function FitCampusBounds({ campuses, enabled, zoom }) {
  const map = useMap();
  const campusBoundsKey = campuses
    .map(({ id, lat, lng }) => `${id}:${lat}:${lng}`)
    .join("|");

  useEffect(() => {
    if (!enabled) return;
    const points = campuses
      .filter((campus) => Number.isFinite(campus.lat) && Number.isFinite(campus.lng))
      .map((campus) => [campus.lat, campus.lng]);
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], zoom);
      return;
    }
    map.fitBounds(points, { padding: [36, 36], maxZoom: 14 });
  }, [map, campusBoundsKey, enabled, zoom]);

  return null;
}

function EvacuationLocation({ location }) {
  const activeColor = location.active ? "#2568a8" : "#b85f16";

  if (location.kind === "point" && typeof location.lat === "number" && typeof location.lng === "number") {
    return (
      <CircleMarker
        center={[location.lat, location.lng]}
        radius={8}
        pathOptions={{ color: activeColor, fillColor: activeColor, fillOpacity: location.active ? 0.9 : 0.35 }}
      >
        <Popup>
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
        <Popup>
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
  campusLocation,
  campuses = [],
  fitAllCampuses = false,
  onMapPick,
}) {
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [tileError, setTileError] = useState(false);

  return (
    <div className="map-wrapper">
      <MapContainer className="campus-map" center={campusLocation.center} zoom={campusLocation.zoom} scrollWheelZoom>
        <MapClickHandler enabled={Boolean(mapPickMode)} onMapPick={onMapPick} />
        <RecenterControl campusLocation={campusLocation} />
        <FitCampusBounds campuses={campuses} enabled={fitAllCampuses} zoom={campusLocation.zoom} />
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
            <Popup>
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
            <Popup>
              <strong>Active {alert.type} alert</strong>
              <br />
              {alert.message}
            </Popup>
          </CircleMarker>
        ))}
        {evacuationLocations.map((location) => (
          <EvacuationLocation key={`evacuation-${location.id}`} location={location} />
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
            <Popup>
              <strong>{zone.zone}</strong>
              <br />
              {zone.count.toLocaleString()} active evacuees
              <br />
              {zone.campusName}
            </Popup>
          </CircleMarker>
        ))}
        <CampusMarkers campuses={campuses} />
        {draftLocation?.kind === "point" && Number.isFinite(draftLocation.lat) && Number.isFinite(draftLocation.lng) && (
          <CircleMarker
            center={[draftLocation.lat, draftLocation.lng]}
            radius={8}
            pathOptions={{ color: "#f59e0b", fillColor: "#f59e0b", fillOpacity: 0.9 }}
          >
            <Popup>New evacuation point</Popup>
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
      </MapContainer>
      {mapPickMode && (
        <div className="map-notice map-pick-notice">
          Click the map to {
            mapPickMode === "point"
              ? "place the point"
              : mapPickMode === "campus-center"
                ? "set the campus center"
                : "add an area boundary vertex"
          }.
        </div>
      )}
      {!tilesLoaded && <div className="map-notice"><span className="spinner" />Loading OpenStreetMap tiles...</div>}
      {tileError && <div className="map-notice map-error">Some map tiles could not load. Check your connection.</div>}
    </div>
  );
}
