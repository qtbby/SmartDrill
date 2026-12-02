import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase.js";

const initialDraft = {
  name: "",
  fromNode: "",
  destinationType: "location",
  toNode: "",
  evacuationLocationId: "",
  capacityPerMinute: "",
  bidirectional: true,
};

function StatusMessage({ children, kind = "error" }) {
  return <p className={`status-message status-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

export default function RouteManagement({
  admin,
  campus,
  routes,
  routesLoading,
  routesError,
  evacuationLocations,
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [editingRoute, setEditingRoute] = useState(null);
  const [advancedMode, setAdvancedMode] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const campusRoutes = routes.filter((route) => route.campusId === campus?.id);
  const activeLocations = evacuationLocations.filter(
    (location) => location.campusId === campus?.id && location.active !== false,
  );

  useEffect(() => {
    setDraft({ ...initialDraft });
    setEditingRoute(null);
    setAdvancedMode(false);
    setError("");
    setSuccess("");
  }, [campus?.id]);

  async function saveRoute(event) {
    event.preventDefault();
    if (!campus) return;
    const name = draft.name.trim();
    const fromNode = draft.fromNode.trim();
    const usesEvacuationLocation = !advancedMode || draft.destinationType === "location";
    const toNode = advancedMode && draft.destinationType === "node" ? draft.toNode.trim() : "";
    const evacuationLocation = activeLocations.find((location) => location.id === draft.evacuationLocationId);
    const capacityPerMinute = Number(draft.capacityPerMinute);
    if (!fromNode || (advancedMode && !name) || (advancedMode && draft.destinationType === "node" && !toNode)) {
      setError(advancedMode
        ? "Enter a route name and its starting and ending nodes."
        : "Enter the starting zone for this route.");
      return;
    }
    if (usesEvacuationLocation && !evacuationLocation) {
      setError("Choose an active evacuation location for this route.");
      return;
    }
    if (!draft.capacityPerMinute.trim() || !Number.isFinite(capacityPerMinute) || capacityPerMinute <= 0) {
      setError("Enter a route capacity greater than zero people per minute.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const routeRef = editingRoute
        ? doc(db, "campusRoutes", editingRoute.id)
        : doc(collection(db, "campusRoutes"));
      await setDoc(routeRef, {
        campusId: campus.id,
        name: advancedMode ? name : `${fromNode} to ${evacuationLocation.name}`.slice(0, 100),
        fromNode,
        toNode,
        ...(usesEvacuationLocation ? { evacuationLocationId: evacuationLocation.id } : {}),
        capacityPerMinute,
        bidirectional: advancedMode && draft.destinationType === "node" && draft.bidirectional,
        createdAt: editingRoute?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
      setDraft({ ...initialDraft });
      setSuccess(editingRoute ? "Route capacity updated." : "Route capacity saved.");
      setEditingRoute(null);
    } catch (saveError) {
      setError(`Could not save this route: ${saveError.message}`);
    } finally {
      setSaving(false);
    }
  }

  async function removeRoute(route) {
    if (!window.confirm(`Delete the configured route "${route.name}"?`)) return;
    setDeletingId(route.id);
    setError("");
    setSuccess("");
    try {
      await deleteDoc(doc(db, "campusRoutes", route.id));
      if (editingRoute?.id === route.id) {
        setEditingRoute(null);
        setDraft({ ...initialDraft });
        setAdvancedMode(false);
      }
      setSuccess("Route deleted.");
    } catch (deleteError) {
      setError(`Could not delete this route: ${deleteError.message}`);
    } finally {
      setDeletingId("");
    }
  }

  function editRoute(route) {
    setEditingRoute(route);
    setAdvancedMode(true);
    setDraft({
      name: route.name || "",
      fromNode: route.fromNode || "",
      destinationType: route.evacuationLocationId ? "location" : "node",
      toNode: route.toNode || "",
      evacuationLocationId: route.evacuationLocationId || "",
      capacityPerMinute: String(route.capacityPerMinute || ""),
      bidirectional: route.bidirectional === true,
    });
    setError("");
    setSuccess("");
  }

  function toggleAdvancedMode() {
    setAdvancedMode((current) => !current);
    setError("");
    setSuccess("");
  }

  return (
    <section className="panel campus-routes-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">EVACUATION NETWORK</p>
          <h2>{campus ? `${campus.name} evacuation routes` : "Evacuation routes"}</h2>
        </div>
        <span className="count-pill">{campusRoutes.length}</span>
      </div>
      <details className="route-network-guide">
        <summary>How the evacuation network works</summary>
        <div className="route-network-guide-content">
          <p>For most campuses, connect a live zone directly to an active evacuation point or area, then enter its people-per-minute capacity.</p>
          <p>Use Advanced setup only when a route passes through junctions. Connect each segment by reusing the junction name.</p>
          <p className="route-network-caution">
            Throughput is a planning estimate based on route capacity. Evacuation-site capacity is
            unknown, so this is not a safety certification.
          </p>
        </div>
      </details>
      {!campus ? (
        <div className="empty-state compact-empty"><strong>Select or add a campus first</strong></div>
      ) : (
        <>
          {routesError && <StatusMessage>{routesError}</StatusMessage>}
          {error && <StatusMessage>{error}</StatusMessage>}
          {success && <StatusMessage kind="success">{success}</StatusMessage>}
          {routesLoading ? (
            <div className="loading-state"><span className="spinner" />Loading route capacities...</div>
          ) : campusRoutes.length === 0 ? (
            <div className="empty-state compact-empty">
              <strong>No routes yet</strong>
              <p>Add a direct route below to connect a live zone to an evacuation location.</p>
            </div>
          ) : (
            <div className="route-capacity-list">
              {campusRoutes.map((route) => {
                const destination = route.evacuationLocationId
                  ? activeLocations.find((location) => location.id === route.evacuationLocationId)?.name
                    || "Unavailable evacuation location"
                  : route.toNode;
                return (
                  <article className="route-capacity-card" key={route.id}>
                    <div>
                      <strong>{route.name}</strong>
                      <p>{route.fromNode} → {destination}</p>
                      <small>{Number(route.capacityPerMinute).toLocaleString()} people/min
                        {route.bidirectional ? " · both directions" : ""}
                      </small>
                    </div>
                    <div className="location-card-actions">
                      <button className="button button-quiet evacuation-edit" type="button" onClick={() => editRoute(route)}>
                        Edit
                      </button>
                      <button
                        className="button button-danger evacuation-edit"
                        type="button"
                        disabled={deletingId === route.id}
                        onClick={() => removeRoute(route)}
                      >
                        {deletingId === route.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!editingRoute && (
            <div className="route-mode-switch">
              <p>{advancedMode
                ? "Add one segment at a time and join segments with the same junction name."
                : "This simple route connects one live zone directly to an evacuation location."}</p>
              <button className="button button-quiet" type="button" onClick={toggleAdvancedMode}>
                {advancedMode ? "Use simple setup" : "Need junctions? Advanced setup"}
              </button>
            </div>
          )}

          <form className="route-capacity-form" onSubmit={saveRoute}>
            <h3>{editingRoute
              ? "Edit route segment"
              : advancedMode ? "Add an advanced route segment" : "Connect a zone to an evacuation location"}</h3>
            {!advancedMode && !editingRoute && (
              <p className="route-form-help">Use the zone name shown in Live location sharing. The route name is created automatically.</p>
            )}
            {advancedMode && (
              <>
                <label htmlFor="route-name">Route or walkway name</label>
                <input id="route-name" maxLength={100} required value={draft.name}
                  onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
              </>
            )}
            <label htmlFor="route-from-node">{advancedMode ? "From zone or junction" : "Starting live zone"}</label>
            <input id="route-from-node" maxLength={100} required value={draft.fromNode}
              placeholder={advancedMode ? "e.g. Gym or Main Gate junction" : "e.g. Gym"}
              onChange={(event) => setDraft((current) => ({ ...current, fromNode: event.target.value }))} />
            {advancedMode && (
              <>
                <label htmlFor="route-destination-type">This segment ends at</label>
                <select id="route-destination-type" value={draft.destinationType}
                  onChange={(event) => setDraft((current) => ({
                    ...current,
                    destinationType: event.target.value,
                    bidirectional: event.target.value === "node" ? current.bidirectional : false,
                  }))}>
                  <option value="node">A junction / walkway node</option>
                  <option value="location">An evacuation location</option>
                </select>
              </>
            )}
            {!advancedMode || draft.destinationType === "location" ? (
              <>
                <label htmlFor="route-evacuation-location">
                  {advancedMode ? "Evacuation location" : "Destination"}
                </label>
                <select id="route-evacuation-location" required value={draft.evacuationLocationId}
                  onChange={(event) => setDraft((current) => ({ ...current, evacuationLocationId: event.target.value }))}>
                  <option value="">Select an active location</option>
                  {activeLocations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name} ({location.kind})
                    </option>
                  ))}
                </select>
                {activeLocations.length === 0 && (
                  <p className="muted">Add an active evacuation point or area above first.</p>
                )}
              </>
            ) : (
              <>
                <label htmlFor="route-to-node">To junction (use the same name as the next route’s From)</label>
                <input id="route-to-node" maxLength={100} required value={draft.toNode}
                  onChange={(event) => setDraft((current) => ({ ...current, toNode: event.target.value }))} />
                <label className="route-bidirectional-toggle">
                  <input type="checkbox" checked={draft.bidirectional}
                    onChange={(event) => setDraft((current) => ({ ...current, bidirectional: event.target.checked }))} />
                  Same capacity in both directions
                </label>
              </>
            )}
            <label htmlFor="route-capacity">Capacity (people per minute)</label>
            <input id="route-capacity" type="number" min="0.01" max="100000" step="any" required
              placeholder="e.g. 50"
              value={draft.capacityPerMinute}
              onChange={(event) => setDraft((current) => ({ ...current, capacityPerMinute: event.target.value }))} />
            <p className="route-form-help">Estimate how many people can pass through this route in one minute.</p>
            <div className="route-capacity-form-actions">
              {editingRoute && (
                <button className="button button-quiet" type="button" disabled={saving}
                  onClick={() => {
                    setEditingRoute(null);
                    setDraft({ ...initialDraft });
                    setAdvancedMode(false);
                    setError("");
                  }}>
                  Cancel edit
                </button>
              )}
              <button className="button button-primary" type="submit"
                disabled={saving || !campus || ((!advancedMode || draft.destinationType === "location") && activeLocations.length === 0)}>
                {saving ? "Saving..." : editingRoute ? "Update route" : advancedMode ? "Save route segment" : "Save direct route"}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
