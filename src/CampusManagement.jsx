import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import MapPanel from "./MapPanel.jsx";
import { campusMap } from "./config.js";
import { db } from "./firebase.js";
import { formatCoordinates } from "./reportConfidence.js";
import RouteManagement from "./RouteManagement.jsx";

const emptyCampusDraft = {
  name: "",
  lat: String(campusMap.center[0]),
  lng: String(campusMap.center[1]),
};

function emptyLocationDraft(kind = "point") {
  return {
    kind,
    name: "",
    description: "",
    active: true,
    lat: "",
    lng: "",
    coordinates: [],
  };
}

function StatusMessage({ children, kind = "error" }) {
  return <p className={`status-message status-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

export default function CampusManagement({
  admin,
  campuses,
  campusesLoading,
  campusesError,
  locations,
  locationsLoading,
  locationsError,
  routes,
  routesLoading,
  routesError,
  onViewCampus,
}) {
  const [selectedCampusId, setSelectedCampusId] = useState("");
  const [campusDraft, setCampusDraft] = useState(emptyCampusDraft);
  const [campusFormOpen, setCampusFormOpen] = useState(false);
  const [editingCampusId, setEditingCampusId] = useState("");
  const [campusSaving, setCampusSaving] = useState(false);
  const [campusError, setCampusError] = useState("");
  const [campusSuccess, setCampusSuccess] = useState("");
  const [campusPickMode, setCampusPickMode] = useState(false);
  const [locationDraft, setLocationDraft] = useState(emptyLocationDraft());
  const [editingLocation, setEditingLocation] = useState(null);
  const [locationFormOpen, setLocationFormOpen] = useState(false);
  const [locationSaving, setLocationSaving] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [locationSuccess, setLocationSuccess] = useState("");
  const [locationPickMode, setLocationPickMode] = useState("");
  const [locationActionError, setLocationActionError] = useState("");

  const activeCampuses = campuses.filter((campus) => campus.active !== false);
  const selectedCampus = activeCampuses.find((campus) => campus.id === selectedCampusId) || null;
  const selectedLocations = locations.filter((location) => location.campusId === selectedCampusId);
  const unassignedLocations = locations.filter((location) => !location.campusId);
  const mapCenter = selectedCampus
    ? { center: [selectedCampus.lat, selectedCampus.lng], zoom: 15 }
    : { center: campusMap.center, zoom: campusMap.zoom };

  useEffect(() => {
    if (!selectedCampusId && activeCampuses.length > 0) setSelectedCampusId(activeCampuses[0].id);
  }, [activeCampuses, selectedCampusId]);

  function startNewCampus() {
    setCampusFormOpen(true);
    setCampusDraft({ ...emptyCampusDraft });
    setEditingCampusId("");
    setCampusError("");
    setCampusSuccess("");
    setCampusPickMode(false);
  }

  function editCampus(campus) {
    setCampusFormOpen(true);
    setCampusDraft({
      name: campus.name || "",
      lat: String(campus.lat),
      lng: String(campus.lng),
    });
    setEditingCampusId(campus.id);
    setCampusError("");
    setCampusSuccess("");
    setCampusPickMode(false);
  }

  function handleMapPick(point) {
    if (campusPickMode) {
      setCampusDraft((current) => ({ ...current, lat: String(point.lat), lng: String(point.lng) }));
      setCampusPickMode(false);
      return;
    }

    if (locationPickMode === "point") {
      setLocationDraft((current) => ({ ...current, lat: String(point.lat), lng: String(point.lng) }));
      setLocationPickMode("");
      return;
    }
    if (locationPickMode === "area") {
      setLocationDraft((current) => {
        const lastPoint = current.coordinates[current.coordinates.length - 1];
        if (lastPoint && Math.abs(lastPoint.lat - point.lat) < 0.000001
          && Math.abs(lastPoint.lng - point.lng) < 0.000001) return current;
        return { ...current, coordinates: [...current.coordinates, point] };
      });
    }
  }

  async function saveCampus(event) {
    event.preventDefault();
    const name = campusDraft.name.trim();
    const lat = Number(campusDraft.lat);
    const lng = Number(campusDraft.lng);
    if (!name || name.length > 100) {
      setCampusError("Enter a campus name up to 100 characters.");
      return;
    }
    if (!campusDraft.lat.trim() || !campusDraft.lng.trim()
      || !Number.isFinite(lat) || lat < -90 || lat > 90
      || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setCampusError("Enter valid coordinates or choose the campus center on the map.");
      return;
    }

    setCampusSaving(true);
    setCampusError("");
    setCampusSuccess("");
    try {
      const campusRef = editingCampusId
        ? doc(db, "campuses", editingCampusId)
        : doc(collection(db, "campuses"));
      const existingCampus = campuses.find((campus) => campus.id === editingCampusId);
      await setDoc(campusRef, {
        name,
        lat,
        lng,
        active: true,
        createdAt: existingCampus?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
      setSelectedCampusId(campusRef.id);
      setEditingCampusId("");
      setCampusFormOpen(false);
      setCampusDraft({ ...emptyCampusDraft });
      setCampusPickMode(false);
      setCampusSuccess(editingCampusId ? "Campus updated." : "Campus added.");
    } catch (error) {
      setCampusError(`Could not save this campus: ${error.message}`);
    } finally {
      setCampusSaving(false);
    }
  }

  function startNewLocation(kind) {
    if (!selectedCampus) {
      setLocationActionError("Add or select a campus before adding locations.");
      return;
    }
    setEditingLocation(null);
    setLocationDraft(emptyLocationDraft(kind));
    setLocationFormOpen(true);
    setLocationError("");
    setLocationSuccess("");
    setLocationActionError("");
    setLocationPickMode("");
  }

  function editLocation(location) {
    setEditingLocation(location);
    setLocationDraft({
      kind: location.kind,
      name: location.name || "",
      description: location.description || "",
      active: location.active !== false,
      lat: typeof location.lat === "number" ? String(location.lat) : "",
      lng: typeof location.lng === "number" ? String(location.lng) : "",
      coordinates: Array.isArray(location.coordinates) ? location.coordinates : [],
    });
    setLocationFormOpen(true);
    setLocationError("");
    setLocationPickMode("");
  }

  async function assignUnassignedLocation(location) {
    if (!selectedCampus) return;
    setLocationActionError("");
    try {
      await updateDoc(doc(db, "evacuationLocations", location.id), {
        campusId: selectedCampus.id,
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
    } catch (error) {
      setLocationActionError(`Could not assign this location: ${error.message}`);
    }
  }

  async function deleteLocation(location) {
    if (!window.confirm(`Delete "${location.name || "this location"}" from ${selectedCampus?.name}?`)) return;
    setLocationActionError("");
    try {
      await deleteDoc(doc(db, "evacuationLocations", location.id));
    } catch (error) {
      setLocationActionError(`Could not delete this location: ${error.message}`);
    }
  }

  async function saveLocation(event) {
    event.preventDefault();
    setLocationError("");
    const name = locationDraft.name.trim();
    if (!selectedCampus || !name) {
      setLocationError("Select a campus and enter a location name.");
      return;
    }

    let geometry;
    if (locationDraft.kind === "point") {
      const lat = Number(locationDraft.lat);
      const lng = Number(locationDraft.lng);
      if (!locationDraft.lat.trim() || !locationDraft.lng.trim()
        || !Number.isFinite(lat) || lat < -90 || lat > 90
        || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        setLocationError("Enter valid coordinates or pick a point on the map.");
        return;
      }
      geometry = { lat, lng };
    } else {
      if (locationDraft.coordinates.length < 3) {
        setLocationError("An area needs at least three boundary points.");
        return;
      }
      geometry = { coordinates: locationDraft.coordinates };
    }

    setLocationSaving(true);
    setLocationError("");
    try {
      const locationRef = editingLocation
        ? doc(db, "evacuationLocations", editingLocation.id)
        : doc(collection(db, "evacuationLocations"));
      await setDoc(locationRef, {
        campusId: selectedCampus.id,
        kind: locationDraft.kind,
        name,
        description: locationDraft.description.trim(),
        active: locationDraft.active,
        ...geometry,
        createdAt: editingLocation?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
      setLocationDraft(emptyLocationDraft());
      setLocationFormOpen(false);
      setEditingLocation(null);
      setLocationPickMode("");
      setLocationSuccess(editingLocation ? "Campus location updated." : "Campus location added.");
    } catch (error) {
      setLocationError(`Could not save this location: ${error.message}`);
    } finally {
      setLocationSaving(false);
    }
  }

  function cancelLocationForm() {
    setLocationFormOpen(false);
    setEditingLocation(null);
    setLocationDraft(emptyLocationDraft());
    setLocationPickMode("");
    setLocationError("");
  }

  return (
    <main className="dashboard-content campus-management-page">
      <section className="welcome-row">
        <div>
          <p className="eyebrow">ADMINISTRATION</p>
          <h1>Campus management</h1>
          <p className="muted">Create campuses and manage their evacuation points and areas.</p>
        </div>
        <button className="button button-primary" type="button" onClick={startNewCampus}>
          Add campus
        </button>
      </section>

      <section className="panel campus-overview-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">CAMPUS NETWORK</p><h2>All campuses</h2></div>
          <span className="count-pill count-green">{activeCampuses.length}</span>
        </div>
        <MapPanel
          reports={[]}
          alerts={[]}
          evacuationLocations={[]}
          draftLocation={null}
          mapPickMode={campusPickMode ? "campus-center" : locationPickMode}
          campusLocation={mapCenter}
          campuses={activeCampuses}
          fitAllCampuses
          onMapPick={handleMapPick}
        />
      </section>

      {(campusesError || campusError) && <StatusMessage>{campusesError || campusError}</StatusMessage>}
      {campusSuccess && <StatusMessage kind="success">{campusSuccess}</StatusMessage>}

      {campusFormOpen && (
        <section className="panel campus-form-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">CAMPUS DETAILS</p><h2>{editingCampusId ? "Edit campus" : "Add a campus"}</h2></div>
            <button className="button button-quiet" type="button" onClick={() => {
              setCampusFormOpen(false);
              setEditingCampusId("");
              setCampusDraft({ ...emptyCampusDraft });
              setCampusError("");
            }}>Close</button>
          </div>
          <form className="campus-form" onSubmit={saveCampus}>
            <label htmlFor="campus-name">Campus name</label>
            <input
              id="campus-name"
              value={campusDraft.name}
              onChange={(event) => setCampusDraft((current) => ({ ...current, name: event.target.value }))}
              maxLength={100}
              required
            />
            <div className="campus-coordinate-grid">
              <label htmlFor="new-campus-lat">Latitude</label>
              <label htmlFor="new-campus-lng">Longitude</label>
              <input
                id="new-campus-lat"
                type="number"
                min="-90"
                max="90"
                step="any"
                value={campusDraft.lat}
                onChange={(event) => setCampusDraft((current) => ({ ...current, lat: event.target.value }))}
                required
              />
              <input
                id="new-campus-lng"
                type="number"
                min="-180"
                max="180"
                step="any"
                value={campusDraft.lng}
                onChange={(event) => setCampusDraft((current) => ({ ...current, lng: event.target.value }))}
                required
              />
            </div>
            <button
              className="button button-quiet"
              type="button"
              onClick={() => setCampusPickMode((active) => !active)}
            >
              {campusPickMode ? "Cancel map selection" : "Pick center on map"}
            </button>
            {campusError && <StatusMessage>{campusError}</StatusMessage>}
            <div className="campus-form-actions">
              <button className="button button-primary" type="submit" disabled={campusSaving}>
                {campusSaving ? "Saving..." : editingCampusId ? "Save campus" : "Add campus"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel campus-list-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">SAVED CAMPUSES</p><h2>Campuses</h2></div>
        </div>
        {campusesLoading ? (
          <div className="loading-state"><span className="spinner" />Loading campuses...</div>
        ) : campusesError ? (
          <StatusMessage>{campusesError}</StatusMessage>
        ) : activeCampuses.length === 0 ? (
          <div className="empty-state compact-empty">
            <strong>No campuses added yet</strong>
            <p>Add a campus to start managing its points and areas.</p>
          </div>
        ) : (
          <div className="campus-card-list">
            {activeCampuses.map((campus) => {
              const campusLocations = locations.filter((location) => location.campusId === campus.id);
              const pointCount = campusLocations.filter((location) => location.kind === "point").length;
              const areaCount = campusLocations.filter((location) => location.kind === "area").length;
              return (
                <article className={`campus-card${campus.id === selectedCampusId ? " campus-card-selected" : ""}`} key={campus.id}>
                  <button
                    className="campus-card-select"
                    type="button"
                    onClick={() => setSelectedCampusId(campus.id)}
                    aria-pressed={campus.id === selectedCampusId}
                  >
                    <strong>{campus.name}</strong>
                    <span>{formatCoordinates(campus.lat, campus.lng)}</span>
                    <small>{pointCount} point{pointCount === 1 ? "" : "s"} · {areaCount} area{areaCount === 1 ? "" : "s"}</small>
                  </button>
                  <div className="campus-card-actions">
                    <button className="button button-quiet" type="button" onClick={() => onViewCampus(campus.id)}>
                      View dashboard
                    </button>
                    <button className="button button-quiet" type="button" onClick={() => editCampus(campus)}>Rename / edit</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel campus-locations-panel">
        <div className="panel-heading evacuation-heading">
          <div>
            <p className="eyebrow">EVACUATION LOCATIONS</p>
            <h2>{selectedCampus ? selectedCampus.name : "Select a campus"}</h2>
          </div>
          <div className="evacuation-heading-actions">
            <button className="button button-quiet" type="button" disabled={!selectedCampus} onClick={() => startNewLocation("point")}>Add point</button>
            <button className="button button-primary" type="button" disabled={!selectedCampus} onClick={() => startNewLocation("area")}>Add area</button>
          </div>
        </div>
        {locationsError && <StatusMessage>{locationsError}</StatusMessage>}
        {locationActionError && <StatusMessage>{locationActionError}</StatusMessage>}
        {locationSuccess && <StatusMessage kind="success">{locationSuccess}</StatusMessage>}
        {locationsLoading ? (
          <div className="loading-state"><span className="spinner" />Loading campus locations...</div>
        ) : (
          <div className="evacuation-layout">
            <div className="evacuation-list">
              {!selectedCampus ? (
                <div className="empty-state compact-empty"><strong>Add or select a campus first</strong></div>
              ) : selectedLocations.length === 0 ? (
                <div className="empty-state compact-empty">
                  <strong>No locations for this campus</strong>
                  <p>Add a point or draw an area on the map.</p>
                </div>
              ) : selectedLocations.map((location) => (
                <article className="evacuation-card" key={location.id}>
                  <div className="evacuation-card-heading">
                    <div>
                      <span className={`evacuation-kind kind-${location.kind}`}>{location.kind}</span>
                      <strong>{location.name || "Unnamed location"}</strong>
                    </div>
                    <span className={`location-status ${location.active ? "location-active" : "location-inactive"}`}>
                      {location.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  {location.description && <p>{location.description}</p>}
                  <span className="evacuation-coordinates">
                    {location.kind === "point"
                      ? formatCoordinates(location.lat, location.lng)
                      : `${Array.isArray(location.coordinates) ? location.coordinates.length : 0} boundary points`}
                  </span>
                  <div className="location-card-actions">
                    <button className="button button-quiet evacuation-edit" type="button" onClick={() => editLocation(location)}>Edit</button>
                    <button className="button button-danger evacuation-edit" type="button" onClick={() => deleteLocation(location)}>Delete</button>
                  </div>
                </article>
              ))}
              {unassignedLocations.length > 0 && selectedCampus && (
                <section className="unassigned-locations">
                  <h3>Unassigned existing locations</h3>
                  {unassignedLocations.map((location) => (
                    <div className="unassigned-location-row" key={location.id}>
                      <span>{location.name || "Unnamed location"} ({location.kind})</span>
                      <button className="button button-quiet" type="button" onClick={() => assignUnassignedLocation(location)}>
                        Assign here
                      </button>
                    </div>
                  ))}
                </section>
              )}
            </div>

            {locationFormOpen && selectedCampus && (
              <form className="evacuation-form" onSubmit={saveLocation}>
                <h3>{editingLocation ? "Edit" : "Add"} evacuation {locationDraft.kind}</h3>
                <label htmlFor="evacuation-name">Name</label>
                <input
                  id="evacuation-name"
                  value={locationDraft.name}
                  onChange={(event) => setLocationDraft((current) => ({ ...current, name: event.target.value }))}
                  maxLength={80}
                  required
                />
                <label htmlFor="evacuation-description">Instructions or description</label>
                <textarea
                  id="evacuation-description"
                  value={locationDraft.description}
                  onChange={(event) => setLocationDraft((current) => ({ ...current, description: event.target.value }))}
                  rows={3}
                  maxLength={500}
                />
                {locationDraft.kind === "point" ? (
                  <div className="evacuation-coordinate-fields">
                    <label htmlFor="evacuation-lat">Latitude</label>
                    <input
                      id="evacuation-lat"
                      type="number"
                      min="-90"
                      max="90"
                      step="any"
                      value={locationDraft.lat}
                      onChange={(event) => setLocationDraft((current) => ({ ...current, lat: event.target.value }))}
                      required
                    />
                    <label htmlFor="evacuation-lng">Longitude</label>
                    <input
                      id="evacuation-lng"
                      type="number"
                      min="-180"
                      max="180"
                      step="any"
                      value={locationDraft.lng}
                      onChange={(event) => setLocationDraft((current) => ({ ...current, lng: event.target.value }))}
                      required
                    />
                    <button className="button button-quiet map-pick-button" type="button" onClick={() => setLocationPickMode((mode) => mode === "point" ? "" : "point")}>
                      {locationPickMode === "point" ? "Cancel map pick" : "Pick point on map"}
                    </button>
                  </div>
                ) : (
                  <div className="area-drawing-controls">
                    <div className="area-drawing-buttons">
                      <button className="button button-quiet" type="button" onClick={() => setLocationPickMode((mode) => mode === "area" ? "" : "area")}>
                        {locationPickMode === "area" ? "Finish drawing" : "Draw boundary on map"}
                      </button>
                      <button className="button button-quiet" type="button" disabled={!locationDraft.coordinates.length} onClick={() => setLocationDraft((current) => ({ ...current, coordinates: current.coordinates.slice(0, -1) }))}>Undo point</button>
                      <button className="button button-quiet" type="button" disabled={!locationDraft.coordinates.length} onClick={() => setLocationDraft((current) => ({ ...current, coordinates: [] }))}>Clear boundary</button>
                    </div>
                    <p className="area-point-count">{locationDraft.coordinates.length} boundary points. At least 3 are needed.</p>
                  </div>
                )}
                <label className="location-active-toggle">
                  <input
                    type="checkbox"
                    checked={locationDraft.active}
                    onChange={(event) => setLocationDraft((current) => ({ ...current, active: event.target.checked }))}
                  />
                  Available for evacuation
                </label>
                {locationError && <p className="status-message" role="alert">{locationError}</p>}
                <div className="evacuation-form-actions">
                  <button className="button button-quiet" type="button" onClick={cancelLocationForm}>Cancel</button>
                  <button className="button button-primary" type="submit" disabled={locationSaving}>
                    {locationSaving ? "Saving..." : editingLocation ? "Save changes" : "Add location"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>
      <RouteManagement
        admin={admin}
        campus={selectedCampus}
        routes={routes}
        routesLoading={routesLoading}
        routesError={routesError}
        evacuationLocations={locations}
      />
    </main>
  );
}
