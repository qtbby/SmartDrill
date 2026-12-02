import { useState } from "react";
import { collection, deleteDoc, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase.js";

const initialDraft = {
  name: "",
  fromNode: "",
  destinationType: "node",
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
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const campusRoutes = routes.filter((route) => route.campusId === campus?.id);
  const activeLocations = evacuationLocations.filter(
    (location) => location.campusId === campus?.id && location.active !== false,
  );

  async function saveRoute(event) {
    event.preventDefault();
    if (!campus) return;
    const name = draft.name.trim();
    const fromNode = draft.fromNode.trim();
    const toNode = draft.destinationType === "node" ? draft.toNode.trim() : "";
    const capacityPerMinute = Number(draft.capacityPerMinute);
    if (!name || !fromNode || (draft.destinationType === "node" && !toNode)) {
      setError("Enter a route name and its starting and ending nodes.");
      return;
    }
    if (draft.destinationType === "location" && !draft.evacuationLocationId) {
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
        name,
        fromNode,
        toNode,
        ...(draft.destinationType === "location" ? { evacuationLocationId: draft.evacuationLocationId } : {}),
        capacityPerMinute,
        bidirectional: draft.destinationType === "node" && draft.bidirectional,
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

  return (
    <section className="panel campus-routes-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">EVACUATION NETWORK</p>
          <h2>{campus ? `${campus.name} route capacities` : "Route capacities"}</h2>
        </div>
        <span className="count-pill">{campusRoutes.length}</span>
      </div>
      <div className="route-capacity-notice">
        Flow is measured in people per minute. Use presence zone names exactly for starting nodes
        and repeat junction names exactly between connected routes. Evacuation-site capacity is
        unknown and is not inferred from mapped area or school enrollment.
      </div>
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
              <strong>No walkway capacities configured</strong>
              <p>Max-flow guidance will remain unavailable until routes are defined.</p>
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

          <form className="route-capacity-form" onSubmit={saveRoute}>
            <h3>{editingRoute ? "Edit route capacity" : "Add a route capacity"}</h3>
            <label htmlFor="route-name">Route or walkway name</label>
            <input id="route-name" maxLength={100} required value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
            <label htmlFor="route-from-node">From zone or junction (must match presence zone for a source)</label>
            <input id="route-from-node" maxLength={100} required value={draft.fromNode}
              onChange={(event) => setDraft((current) => ({ ...current, fromNode: event.target.value }))} />
            <label htmlFor="route-destination-type">Destination type</label>
            <select id="route-destination-type" value={draft.destinationType}
              onChange={(event) => setDraft((current) => ({
                ...current,
                destinationType: event.target.value,
                bidirectional: event.target.value === "node" ? current.bidirectional : false,
              }))}>
              <option value="node">Junction / walkway node</option>
              <option value="location">Evacuation location</option>
            </select>
            {draft.destinationType === "node" ? (
              <>
                <label htmlFor="route-to-node">To junction (match the next route’s starting node)</label>
                <input id="route-to-node" maxLength={100} required value={draft.toNode}
                  onChange={(event) => setDraft((current) => ({ ...current, toNode: event.target.value }))} />
                <label className="route-bidirectional-toggle">
                  <input type="checkbox" checked={draft.bidirectional}
                    onChange={(event) => setDraft((current) => ({ ...current, bidirectional: event.target.checked }))} />
                  Same capacity in both directions
                </label>
              </>
            ) : (
              <>
                <label htmlFor="route-evacuation-location">Evacuation location</label>
                <select id="route-evacuation-location" required value={draft.evacuationLocationId}
                  onChange={(event) => setDraft((current) => ({ ...current, evacuationLocationId: event.target.value }))}>
                  <option value="">Select an active location</option>
                  {activeLocations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                </select>
                {activeLocations.length === 0 && (
                  <p className="muted">Add an active evacuation point or area before connecting a route to it.</p>
                )}
              </>
            )}
            <label htmlFor="route-capacity">Capacity (people per minute)</label>
            <input id="route-capacity" type="number" min="0.01" max="100000" step="any" required
              value={draft.capacityPerMinute}
              onChange={(event) => setDraft((current) => ({ ...current, capacityPerMinute: event.target.value }))} />
            <div className="route-capacity-form-actions">
              {editingRoute && (
                <button className="button button-quiet" type="button" disabled={saving}
                  onClick={() => { setEditingRoute(null); setDraft({ ...initialDraft }); setError(""); }}>
                  Cancel edit
                </button>
              )}
              <button className="button button-primary" type="submit"
                disabled={saving || !campus || (draft.destinationType === "location" && activeLocations.length === 0)}>
                {saving ? "Saving..." : editingRoute ? "Update route" : "Save route"}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
