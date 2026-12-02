import { useEffect, useRef, useState } from "react";
import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import CampusManagement from "./CampusManagement.jsx";
import MapPanel from "./MapPanel.jsx";
import { campusMap, emergencyContacts, reportConfidence } from "./config.js";
import { auth, db, firebaseConfigError } from "./firebase.js";
import { formatCoordinates, formatReportTime, getNearbyUniqueUserCount } from "./reportConfidence.js";
import { getReportCampusId } from "./campusRouting.js";
import { aggregatePresenceByZone, getFreshPresence } from "./utils/activePresence.js";
import { calculateMaxFlow } from "./utils/maxFlowCalculator.js";
import { optimizeLogoForFirestore } from "./logoImage.js";

function Login({ onLogin, error, loading, logoUrl }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function submit(event) {
    event.preventDefault();
    onLogin(email.trim(), password);
  }

  return (
    <main className="login-screen">
      <section className="login-card">
        <img className="brand-mark" src={logoUrl} alt="Organization logo" />
        <p className="eyebrow">STAY SMART, STAY SAFE</p>
        <h1>Smart Drill</h1>
        <p className="login-copy">Sign in to review emergency reports and manage campus alerts.</p>
        <form className="login-form" onSubmit={submit}>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="your school email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <label htmlFor="password">Password</label>
          <div className="password-field">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary login-submit" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
        <p className="login-footnote">Authorized school administrators only</p>
      </section>
    </main>
  );
}

function StatusMessage({ children, kind = "error" }) {
  return <p className={`status-message status-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

function formatBalancedSteps(result) {
  const steps = result.guidance.map((item) =>
    `${item.zone}: direct approximately ${Math.round(item.peopleInWindow)} people via ${item.routeNames.join(" → ")} to ${item.locationName}.`,
  );
  if (result.unservedZones.length > 0) {
    steps.push("Some evacuees have no configured safe-capacity route; coordinate directly with emergency staff before directing them.");
  }
  return steps;
}

function ContactCard({
  contact,
  editing,
  phoneDraft,
  saving,
  error,
  onEdit,
  onCancel,
  onPhoneChange,
  onSave,
}) {
  const phoneLink = contact.phone.replace(/[^\d+]/g, "");

  return (
    <article className="contact-card">
      <span className="contact-label">{contact.label}</span>
      <strong>{contact.name}</strong>
      {editing ? (
        <form className="contact-editor" onSubmit={onSave}>
          <label className="sr-only" htmlFor={`phone-${contact.id}`}>Phone number for {contact.label}</label>
          <input
            id={`phone-${contact.id}`}
            type="tel"
            autoComplete="tel"
            maxLength={30}
            value={phoneDraft}
            disabled={saving}
            onChange={(event) => onPhoneChange(event.target.value)}
            required
          />
          {error && <StatusMessage>{error}</StatusMessage>}
          <div className="contact-editor-actions">
            <button className="button button-quiet" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save number"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <a className="contact-call" href={`tel:${phoneLink}`}>
            <span className="contact-number">{contact.phone}</span>
          </a>
          <button className="button button-quiet contact-edit-button" type="button" onClick={onEdit} disabled={saving}>
            Edit number
          </button>
        </>
      )}
    </article>
  );
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function downloadReviewLogsCsv(reports, getCampusName) {
  const rows = [
    ["Report ID", "Campus", "Decision", "Emergency type", "Reporter UID", "Latitude", "Longitude", "Reported at", "Reviewed at", "Reviewed by"],
    ...reports.map((report) => [
      report.id,
      getCampusName(report),
      report.status,
      report.type,
      report.userId,
      report.lat,
      report.lng,
      formatReportTime(report.createdAt),
      formatReportTime(report.reviewedAt),
      report.reviewedBy,
    ]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `smart-drill-reviewed-reports-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function Dashboard({ admin, onLogout, logoUrl, onLogoChange }) {
  const settingsMenuRef = useRef(null);
  const [reports, setReports] = useState([]);
  const [reviewedReports, setReviewedReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [campuses, setCampuses] = useState([]);
  const [campusRoutes, setCampusRoutes] = useState([]);
  const [activePresence, setActivePresence] = useState([]);
  const [evacuationLocations, setEvacuationLocations] = useState([]);
  const [contacts, setContacts] = useState(emergencyContacts);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reviewedReportsLoading, setReviewedReportsLoading] = useState(true);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [campusesLoading, setCampusesLoading] = useState(true);
  const [routesLoading, setRoutesLoading] = useState(true);
  const [presenceLoading, setPresenceLoading] = useState(true);
  const [evacuationLoading, setEvacuationLoading] = useState(true);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [reviewedReportsError, setReviewedReportsError] = useState("");
  const [alertsError, setAlertsError] = useState("");
  const [campusesError, setCampusesError] = useState("");
  const [routesError, setRoutesError] = useState("");
  const [presenceError, setPresenceError] = useState("");
  const [evacuationError, setEvacuationError] = useState("");
  const [contactsError, setContactsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [editingContactId, setEditingContactId] = useState("");
  const [contactPhoneDraft, setContactPhoneDraft] = useState("");
  const [contactSaveError, setContactSaveError] = useState("");
  const [contactSaving, setContactSaving] = useState(false);
  const [reportToDelete, setReportToDelete] = useState(null);
  const [deleteAllReviewedReports, setDeleteAllReviewedReports] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deletingReport, setDeletingReport] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [logoSaving, setLogoSaving] = useState(false);
  const [logoSavingStage, setLogoSavingStage] = useState("");
  const [logoError, setLogoError] = useState("");
  const [logoSuccess, setLogoSuccess] = useState("");
  const [logoSettingsOpen, setLogoSettingsOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [selectedCampusId, setSelectedCampusId] = useState("all");
  const [activeView, setActiveView] = useState("dashboard");
  const [presenceNow, setPresenceNow] = useState(Date.now());
  const [approvalPreviewReport, setApprovalPreviewReport] = useState(null);
  const [approvalFlowPreview, setApprovalFlowPreview] = useState(null);
  const [approvalStepsDraft, setApprovalStepsDraft] = useState("");
  const [approvalError, setApprovalError] = useState("");
  const [evacuationWindowMinutes, setEvacuationWindowMinutes] = useState(10);
  const [evacuationWindowDraft, setEvacuationWindowDraft] = useState("10");
  const [evacuationWindowError, setEvacuationWindowError] = useState("");

  useEffect(() => {
    if (!settingsMenuOpen) return undefined;
    function closeOnOutsideClick(event) {
      if (!settingsMenuRef.current?.contains(event.target)) setSettingsMenuOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setSettingsMenuOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [settingsMenuOpen]);

  useEffect(() => {
    const stopCampuses = onSnapshot(
      collection(db, "campuses"),
      (snapshot) => {
        const nextCampuses = snapshot.docs.map((campus) => ({ id: campus.id, ...campus.data() }));
        nextCampuses.sort((first, second) => (first.name || "").localeCompare(second.name || ""));
        setCampuses(nextCampuses);
        setCampusesLoading(false);
        setCampusesError("");
      },
      (error) => {
        setCampusesError(`Could not load campuses: ${error.message}`);
        setCampusesLoading(false);
      },
    );
    const stopCampusRoutes = onSnapshot(
      collection(db, "campusRoutes"),
      (snapshot) => {
        const nextRoutes = snapshot.docs.map((route) => ({ id: route.id, ...route.data() }));
        nextRoutes.sort((first, second) => (first.name || "").localeCompare(second.name || ""));
        setCampusRoutes(nextRoutes);
        setRoutesLoading(false);
        setRoutesError("");
      },
      (error) => {
        setRoutesError(`Could not load campus routes: ${error.message}`);
        setRoutesLoading(false);
      },
    );
    const stopActivePresence = onSnapshot(
      collection(db, "activePresence"),
      (snapshot) => {
        setActivePresence(snapshot.docs.map((record) => ({ id: record.id, ...record.data() })));
        setPresenceLoading(false);
        setPresenceError("");
      },
      (error) => {
        setPresenceError(`Could not load live student locations: ${error.message}`);
        setPresenceLoading(false);
      },
    );
    const stopReports = onSnapshot(
      query(collection(db, "reports"), where("status", "==", "pending")),
      (snapshot) => {
        const nextReports = snapshot.docs.map((report) => ({ id: report.id, ...report.data() }));
        nextReports.sort((first, second) => {
          const firstTime = first.createdAt?.toMillis?.() ?? 0;
          const secondTime = second.createdAt?.toMillis?.() ?? 0;
          return secondTime - firstTime;
        });
        setReports(nextReports);
        setReportsLoading(false);
        setReportsError("");
      },
      (error) => {
        setReportsError(`Could not load reports: ${error.message}`);
        setReportsLoading(false);
      },
    );
    const stopReviewedReports = onSnapshot(
      query(collection(db, "reports"), where("status", "in", ["approved", "rejected"])),
      (snapshot) => {
        const nextReports = snapshot.docs.map((report) => ({ id: report.id, ...report.data() }));
        nextReports.sort((first, second) => {
          const firstTime = first.reviewedAt?.toMillis?.() ?? 0;
          const secondTime = second.reviewedAt?.toMillis?.() ?? 0;
          return secondTime - firstTime;
        });
        setReviewedReports(nextReports);
        setReviewedReportsLoading(false);
        setReviewedReportsError("");
      },
      (error) => {
        setReviewedReportsError(`Could not load reviewed reports: ${error.message}`);
        setReviewedReportsLoading(false);
      },
    );
    const stopAlerts = onSnapshot(
      query(collection(db, "alerts"), where("active", "==", true)),
      (snapshot) => {
        setAlerts(snapshot.docs.map((alert) => ({ id: alert.id, ...alert.data() })));
        setAlertsLoading(false);
        setAlertsError("");
      },
      (error) => {
        setAlertsError(`Could not load alerts: ${error.message}`);
        setAlertsLoading(false);
      },
    );
    const stopEvacuationLocations = onSnapshot(
      collection(db, "evacuationLocations"),
      (snapshot) => {
        const nextLocations = snapshot.docs.map((location) => ({ id: location.id, ...location.data() }));
        nextLocations.sort((first, second) => (first.name || "").localeCompare(second.name || ""));
        setEvacuationLocations(nextLocations);
        setEvacuationLoading(false);
        setEvacuationError("");
      },
      (error) => {
        setEvacuationError(`Could not load evacuation locations: ${error.message}`);
        setEvacuationLoading(false);
      },
    );
    const stopContacts = onSnapshot(
      collection(db, "emergencyContacts"),
      (snapshot) => {
        const savedContacts = new Map(
          snapshot.docs.map((contact) => [contact.id, contact.data()]),
        );
        setContacts(emergencyContacts.map((contact) => ({
          ...contact,
          ...savedContacts.get(contact.id),
          id: contact.id,
        })));
        setContactsLoading(false);
        setContactsError("");
      },
      (error) => {
        setContactsError(`Could not load saved contact numbers: ${error.message}`);
        setContactsLoading(false);
      },
    );

    return () => {
      stopCampuses();
      stopCampusRoutes();
      stopActivePresence();
      stopReports();
      stopReviewedReports();
      stopAlerts();
      stopEvacuationLocations();
      stopContacts();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setPresenceNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeCampuses = campuses.filter((campus) => campus.active !== false);
  const campusAssignmentStartedAt = activeCampuses.reduce((earliest, campus) => {
    const time = campus.createdAt?.toMillis?.() ?? null;
    const earliestTime = earliest?.toMillis?.() ?? null;
    return time !== null && (earliestTime === null || time < earliestTime) ? campus.createdAt : earliest;
  }, null);
  const getReportCampus = (report) => getReportCampusId(report, activeCampuses, campusAssignmentStartedAt);
  const getAlertCampus = (alert) => {
    if (alert.campusId) return alert.campusId;
    const linkedReport = [...reports, ...reviewedReports].find((report) => report.id === alert.sourceReportId);
    return linkedReport
      ? getReportCampus(linkedReport)
      : getReportCampusId(alert, activeCampuses, campusAssignmentStartedAt);
  };
  const isInSelectedCampus = (record, getCampus) =>
    selectedCampusId === "all" || getCampus(record) === selectedCampusId;
  const visibleReports = reports.filter((report) => isInSelectedCampus(report, getReportCampus));
  const visibleReviewedReports = reviewedReports.filter((report) => isInSelectedCampus(report, getReportCampus));
  const visibleAlerts = alerts.filter((alert) => isInSelectedCampus(alert, getAlertCampus));
  const visibleEvacuationLocations = evacuationLocations.filter(
    (location) => selectedCampusId === "all" || location.campusId === selectedCampusId,
  );
  const activeCampusIds = new Set(activeCampuses.map((campus) => campus.id));
  const visiblePresence = getFreshPresence(activePresence, selectedCampusId, presenceNow)
    .filter((record) => activeCampusIds.has(record.campusId));
  const visiblePresenceZones = aggregatePresenceByZone(visiblePresence, activeCampuses);
  const selectedCampusPresenceCount = visiblePresence.length;
  const visibleMapCampuses = selectedCampusId === "all"
    ? activeCampuses
    : activeCampuses.filter((campus) => campus.id === selectedCampusId);
  const selectedCampus = activeCampuses.find((campus) => campus.id === selectedCampusId) || null;
  const mapCampusLocation = selectedCampus
    ? { center: [selectedCampus.lat, selectedCampus.lng], zoom: 15 }
    : { center: campusMap.center, zoom: campusMap.zoom };
  const getReportCampusName = (report) =>
    activeCampuses.find((campus) => campus.id === getReportCampus(report))?.name || "Unassigned";

  function getCampusFlow(campusId) {
    const campusPresence = getFreshPresence(activePresence, campusId, presenceNow)
      .filter((record) => activeCampusIds.has(record.campusId));
    const zones = aggregatePresenceByZone(campusPresence, activeCampuses)
      .filter((zone) => zone.campusId === campusId)
      .map(({ zone, count }) => ({ zone, count }));
    return calculateMaxFlow({
      zoneCounts: zones,
      routes: campusRoutes.filter((route) => route.campusId === campusId),
      evacuationLocations: evacuationLocations.filter((location) =>
        location.campusId === campusId && location.active !== false),
      windowMinutes: evacuationWindowMinutes,
    });
  }

  useEffect(() => {
    if (!approvalPreviewReport) return;
    const campusId = getReportCampus(approvalPreviewReport);
    const result = campusId
      ? getCampusFlow(campusId)
      : calculateMaxFlow({ zoneCounts: [], routes: [], evacuationLocations: [], windowMinutes: evacuationWindowMinutes });
    setApprovalFlowPreview(result);
  }, [approvalPreviewReport, campuses, activePresence, campusRoutes, evacuationLocations, presenceNow, evacuationWindowMinutes]);

  function updateEvacuationWindow(event) {
    const value = event.target.value;
    setEvacuationWindowDraft(value);
    const minutes = Number(value);
    if (!/^\d+$/.test(value) || !Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
      setEvacuationWindowError("Choose a whole number from 1 to 120 minutes.");
      return;
    }
    setEvacuationWindowMinutes(minutes);
    setEvacuationWindowError("");
  }

  const flowCampusIds = selectedCampusId === "all"
    ? activeCampuses.map((campus) => campus.id)
    : [selectedCampusId];
  const campusFlowResults = flowCampusIds.map((campusId) => ({
    campusId,
    campusName: activeCampuses.find((campus) => campus.id === campusId)?.name || campusId,
    result: getCampusFlow(campusId),
  }));
  const dashboardFlow = {
    totalPeople: campusFlowResults.reduce((sum, item) => sum + item.result.totalPeople, 0),
    totalFlowInWindow: campusFlowResults.reduce((sum, item) => sum + item.result.totalFlowInWindow, 0),
    totalDemandPerMinute: campusFlowResults.reduce((sum, item) => sum + item.result.totalDemandPerMinute, 0),
    allDemandRouted: campusFlowResults.length > 0 && campusFlowResults.every((item) => item.result.allDemandRouted),
    hasConfiguredRoutes: campusFlowResults.length > 0
      && campusFlowResults.every((item) => item.result.hasConfiguredRoutes),
    bottlenecks: campusFlowResults.flatMap((item) => item.result.bottlenecks.map((bottleneck) => ({
      ...bottleneck,
      campusName: item.campusName,
    }))),
  };

  function openApprovalPreview(report) {
    const campusId = getReportCampus(report);
    const result = campusId
      ? getCampusFlow(campusId)
      : calculateMaxFlow({ zoneCounts: [], routes: [], evacuationLocations: [], windowMinutes: evacuationWindowMinutes });
    setApprovalPreviewReport(report);
    setApprovalFlowPreview(result);
    setApprovalStepsDraft("Follow directions from school staff and local emergency services.");
    setApprovalError("");
  }

  function closeApprovalPreview() {
    setApprovalPreviewReport(null);
    setApprovalFlowPreview(null);
    setApprovalStepsDraft("");
    setApprovalError("");
  }

  async function reviewReport(report, status, steps) {
    setBusyId(report.id);
    setActionError("");

    try {
      const batch = writeBatch(db);
      const reportRef = doc(db, "reports", report.id);
      const reportCampusId = getReportCampus(report);
      batch.update(reportRef, {
        status,
        reviewedBy: admin.uid,
        reviewedAt: serverTimestamp(),
        ...(reportCampusId ? { campusId: reportCampusId } : {}),
      });

      if (status === "approved") {
        const alertRef = doc(collection(db, "alerts"));
        batch.set(alertRef, {
          type: report.type,
          lat: report.lat,
          lng: report.lng,
          message: `A ${report.type} emergency report was verified. Follow directions from school staff and local emergency services.`,
          steps: steps?.length
            ? steps
            : ["Follow directions from school staff and local emergency services."],
          createdAt: serverTimestamp(),
          approvedBy: admin.uid,
          active: true,
          sourceReportId: report.id,
          ...(reportCampusId ? { campusId: reportCampusId } : {}),
        });
      }

      await batch.commit();
      return true;
    } catch (error) {
      setActionError(`Could not ${status === "approved" ? "approve" : "reject"} this report: ${error.message}`);
      return false;
    } finally {
      setBusyId("");
    }
  }

  async function approveReportWithFlow(event) {
    event.preventDefault();
    if (!approvalPreviewReport) return;
    const steps = approvalStepsDraft.split(/\r?\n/).map((step) => step.trim()).filter(Boolean);
    if (steps.length === 0) {
      setApprovalError("Enter at least one evacuation instruction.");
      return;
    }
    const succeeded = await reviewReport(approvalPreviewReport, "approved", steps);
    if (succeeded) closeApprovalPreview();
  }

  async function assignReportToCampus(report, campusId) {
    if (!activeCampuses.some((campus) => campus.id === campusId)) return;
    setActionError("");
    try {
      await updateDoc(doc(db, "reports", report.id), { campusId });
    } catch (error) {
      setActionError(`Could not assign this report to a campus: ${error.message}`);
    }
  }

  async function endAlert(alert) {
    setBusyId(alert.id);
    setActionError("");
    try {
      await updateDoc(doc(db, "alerts", alert.id), { active: false });
    } catch (error) {
      setActionError(`Could not end this alert: ${error.message}`);
    } finally {
      setBusyId("");
    }
  }

  function requestDeleteReviewedReport(report) {
    const confirmed = window.confirm(
      `Permanently delete this ${report.type} report review log? This cannot be undone. Any linked ended alert will also be deleted. Export a CSV first if you need a copy.`,
    );
    if (!confirmed) return;
    setReportToDelete(report);
    setDeleteAllReviewedReports(false);
    setDeletePassword("");
    setDeleteError("");
  }

  function requestDeleteAllReviewedReports() {
    const confirmed = window.confirm(
      `Permanently delete all ${visibleReviewedReports.length} review logs for this view? This cannot be undone. Any linked ended alerts will also be deleted. Active linked alerts must be ended first. Export a CSV first if you need a copy.`,
    );
    if (!confirmed) return;
    setReportToDelete(null);
    setDeleteAllReviewedReports(true);
    setDeletePassword("");
    setDeleteError("");
  }

  function cancelDeleteReviewedReport() {
    setReportToDelete(null);
    setDeleteAllReviewedReports(false);
    setDeletePassword("");
    setDeleteError("");
  }

  async function permanentlyDeleteReviewedReport(event) {
    event.preventDefault();
    const reportsToDelete = deleteAllReviewedReports
      ? visibleReviewedReports
      : reportToDelete
        ? [reportToDelete]
        : [];
    if (reportsToDelete.length === 0) return;

    const currentUser = auth.currentUser;
    if (!currentUser?.email) {
      setDeleteError("The signed-in admin account must have an email and password to confirm deletion.");
      return;
    }
    if (!deletePassword) {
      setDeleteError("Enter your admin password to confirm permanent deletion.");
      return;
    }

    setDeletingReport(true);
    setDeleteError("");
    try {
      const credential = EmailAuthProvider.credential(currentUser.email, deletePassword);
      await reauthenticateWithCredential(currentUser, credential);

      const linkedAlerts = [];
      if (deleteAllReviewedReports) {
        const reportIds = reportsToDelete.map((report) => report.id);
        for (let index = 0; index < reportIds.length; index += 30) {
          const reportIdChunk = reportIds.slice(index, index + 30);
          const alerts = await getDocs(
            query(collection(db, "alerts"), where("sourceReportId", "in", reportIdChunk)),
          );
          linkedAlerts.push(...alerts.docs);
        }
      } else {
        const alerts = await getDocs(
          query(collection(db, "alerts"), where("sourceReportId", "==", reportsToDelete[0].id)),
        );
        linkedAlerts.push(...alerts.docs);
      }

      if (linkedAlerts.some((alert) => alert.data().active === true)) {
        throw new Error(
          deleteAllReviewedReports
            ? "End all active alerts linked to these review logs before deleting them."
            : "End the linked active alert before deleting this report log.",
        );
      }

      const deleteRefs = [
        ...linkedAlerts.map((alert) => alert.ref),
        ...reportsToDelete.map((report) => doc(db, "reports", report.id)),
      ];
      for (let index = 0; index < deleteRefs.length; index += 450) {
        const batch = writeBatch(db);
        deleteRefs.slice(index, index + 450).forEach((reference) => batch.delete(reference));
        await batch.commit();
      }
      cancelDeleteReviewedReport();
    } catch (error) {
      const message = error.code === "auth/invalid-credential" || error.code === "auth/wrong-password"
        ? "The password was not accepted. Check it and try again."
        : error.code === "auth/too-many-requests"
          ? "Too many attempts. Wait a little before trying again."
          : deleteAllReviewedReports
            ? `Could not delete all review logs: ${error.message} Some linked alerts or logs may already have been deleted. Refresh and retry.`
            : `Could not delete this review log: ${error.message}`;
      setDeleteError(message);
      setDeletePassword("");
    } finally {
      setDeletingReport(false);
    }
  }

  function startEditingContact(contact) {
    setEditingContactId(contact.id);
    setContactPhoneDraft(contact.phone);
    setContactSaveError("");
  }

  function cancelEditingContact() {
    setEditingContactId("");
    setContactPhoneDraft("");
    setContactSaveError("");
  }

  async function saveContact(event, contact) {
    event.preventDefault();
    const phone = contactPhoneDraft.trim();
    if (phone.replace(/\D/g, "").length < 3) {
      setContactSaveError("Enter a valid phone number with at least 3 digits.");
      return;
    }

    setContactSaving(true);
    setContactSaveError("");
    try {
      await setDoc(doc(db, "emergencyContacts", contact.id), {
        label: contact.label,
        name: contact.name,
        phone,
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
      cancelEditingContact();
    } catch (error) {
      setContactSaveError(`Could not save this phone number: ${error.message}`);
    } finally {
      setContactSaving(false);
    }
  }

  function selectLogo(event) {
    const file = event.target.files?.[0] || null;
    setLogoError("");
    setLogoSuccess("");
    if (!file) {
      setLogoFile(null);
      setLogoPreview("");
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type)) {
      setLogoError("Choose a PNG, JPG, WEBP, or SVG logo.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError("The logo must be 5 MB or smaller.");
      event.target.value = "";
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function saveLogo(event) {
    event.preventDefault();
    if (!logoFile) {
      setLogoError("Choose a logo file first.");
      return;
    }
    setLogoSaving(true);
    setLogoSavingStage("Optimizing logo...");
    setLogoError("");
    setLogoSuccess("");
    try {
      const logoDataUrl = await optimizeLogoForFirestore(logoFile);
      setLogoSavingStage("Saving branding settings...");
      await setDoc(doc(db, "appSettings", "branding"), {
        logoUrl: logoDataUrl,
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
      onLogoChange(logoDataUrl);
      setLogoFile(null);
      setLogoPreview("");
      setLogoSuccess("Organization logo updated.");
    } catch (error) {
      setLogoError(`Could not update the logo: ${error.message}`);
    } finally {
      setLogoSaving(false);
      setLogoSavingStage("");
    }
  }

  async function resetLogo() {
    setLogoSaving(true);
    setLogoSavingStage("Saving default branding settings...");
    setLogoError("");
    setLogoSuccess("");
    try {
      await setDoc(doc(db, "appSettings", "branding"), {
        logoUrl: "/dreamss-logo.png",
        updatedAt: serverTimestamp(),
        updatedBy: admin.uid,
      });
      onLogoChange("/dreamss-logo.png");
      setLogoFile(null);
      setLogoPreview("");
      setLogoSuccess("Default logo restored.");
    } catch (error) {
      setLogoError(`Could not restore the default logo: ${error.message}`);
    } finally {
      setLogoSaving(false);
      setLogoSavingStage("");
    }
  }

  function toggleLogoSettings() {
    setLogoSettingsOpen((open) => !open);
  }

  function toggleSettingsMenu() {
    setSettingsMenuOpen((open) => !open);
  }

  const likelyReports = visibleReports.filter(
    (report) => getNearbyUniqueUserCount(report, visibleReports) >= reportConfidence.minDifferentUsers,
  ).length;

  return (
    <div className="dashboard-shell">
      <header className="topbar">
        <div className="wordmark">
          <button
            className="logo-settings-trigger"
            type="button"
            onClick={toggleLogoSettings}
            aria-expanded={logoSettingsOpen}
            aria-controls="logo-settings"
            aria-label={logoSettingsOpen ? "Close organization logo settings" : "Open organization logo settings"}
          >
            <img className="wordmark-icon" src={logoUrl} alt="" aria-hidden="true" />
          </button>
          <span><strong>Smart Drill</strong><small>ADMIN RESPONSE CENTER</small></span>
        </div>
        <div className="topbar-right">
          <div className="dashboard-navigation">
            <button
              className={`button ${activeView === "dashboard" ? "button-primary" : "button-quiet"}`}
              type="button"
              onClick={() => setActiveView("dashboard")}
              aria-current={activeView === "dashboard" ? "page" : undefined}
            >
              Dashboard
            </button>
            <button
              className={`button ${activeView === "campuses" ? "button-primary" : "button-quiet"}`}
              type="button"
              onClick={() => {
                setActiveView("campuses");
                setSettingsMenuOpen(false);
              }}
              aria-current={activeView === "campuses" ? "page" : undefined}
            >
              Campuses
            </button>
          </div>
          <span className="admin-chip"><span className="online-dot" />{admin.email}</span>
          <div className="settings-menu" ref={settingsMenuRef}>
            <button
              className="button button-quiet settings-menu-trigger"
              type="button"
              onClick={toggleSettingsMenu}
              aria-expanded={settingsMenuOpen}
              aria-controls="admin-settings-panel"
            >
              Settings <span aria-hidden="true">⌄</span>
            </button>
            {settingsMenuOpen && (
              <section className="settings-menu-panel" id="admin-settings-panel" aria-label="Admin settings">
                <h2>Settings</h2>
                <button className="button button-quiet settings-menu-link" type="button" onClick={() => {
                  setActiveView("campuses");
                  setSettingsMenuOpen(false);
                }}>
                  Manage campuses
                </button>
                <div className="settings-menu-divider" />
                <button className="button button-quiet settings-logout" type="button" onClick={onLogout}>
                  Log out
                </button>
              </section>
            )}
          </div>
        </div>
      </header>

      {activeView === "campuses" ? (
        <CampusManagement
          admin={admin}
          campuses={campuses}
          campusesLoading={campusesLoading}
          campusesError={campusesError}
          locations={evacuationLocations}
          locationsLoading={evacuationLoading}
          locationsError={evacuationError}
          routes={campusRoutes}
          routesLoading={routesLoading}
          routesError={routesError}
          onViewCampus={(campusId) => {
            setSelectedCampusId(campusId);
            setActiveView("dashboard");
          }}
        />
      ) : (
      <main className="dashboard-content" id="dashboard">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">{selectedCampus?.name || "CAMPUS NETWORK"}</p>
            <h1>Emergency overview</h1>
            <p className="muted">Review distress reports and active alerts by campus.</p>
          </div>
          <div className="dashboard-campus-controls">
            <label htmlFor="dashboard-campus">View campus</label>
            <select
              id="dashboard-campus"
              value={selectedCampusId}
              onChange={(event) => setSelectedCampusId(event.target.value)}
            >
              <option value="all">All campuses</option>
              {activeCampuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
            </select>
            <span className="live-indicator"><span className="online-dot" /> LIVE UPDATES</span>
          </div>
        </section>

        <section className="stat-grid" aria-label="Dashboard summary">
          <article className="stat-card">
            <span className="stat-icon stat-red">!</span>
            <div><span className="stat-label">Pending reports</span><strong>{reportsLoading ? "—" : visibleReports.length}</strong></div>
          </article>
          <article className="stat-card">
            <span className="stat-icon stat-green">✓</span>
            <div><span className="stat-label">Active alerts</span><strong>{alertsLoading ? "—" : visibleAlerts.length}</strong></div>
          </article>
          <article className="stat-card">
            <span className="stat-icon stat-amber">✳</span>
            <div><span className="stat-label">Likely true</span><strong>{reportsLoading ? "—" : likelyReports}</strong></div>
          </article>
        </section>

        {actionError && <StatusMessage>{actionError}</StatusMessage>}

        {logoSettingsOpen && (
          <section className="panel logo-settings-panel" id="logo-settings">
            <div className="panel-heading logo-settings-heading">
              <div><p className="eyebrow">BRANDING</p><h2>Organization logo</h2></div>
              <div className="logo-settings-actions">
                <button className="button button-quiet" type="button" onClick={resetLogo} disabled={logoSaving}>
                  Restore default
                </button>
                <button className="button button-quiet" type="button" onClick={() => setLogoSettingsOpen(false)}>
                  Close
                </button>
              </div>
            </div>
            <div className="logo-settings-content">
              <img className="logo-settings-preview" src={logoPreview || logoUrl} alt="Current organization logo" />
              <form className="logo-upload-form" onSubmit={saveLogo}>
                <label htmlFor="organization-logo">Choose a new logo</label>
                <input
                  id="organization-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={selectLogo}
                  disabled={logoSaving}
                />
                <p className="muted">PNG, JPG, WEBP, or SVG. Original file up to 5 MB; optimized before saving in Firestore.</p>
                {logoSaving && (
                  <div className="logo-upload-progress" role="status" aria-live="polite">
                    <span>{logoSavingStage}</span>
                  </div>
                )}
                {logoError && <StatusMessage>{logoError}</StatusMessage>}
                {logoSuccess && <StatusMessage kind="success">{logoSuccess}</StatusMessage>}
                <button className="button button-primary" type="submit" disabled={!logoFile || logoSaving}>
                  {logoSaving ? logoSavingStage : "Update logo"}
                </button>
              </form>
            </div>
          </section>
        )}

        <div className="main-grid">
          <section className="panel reports-panel">
            <div className="panel-heading">
              <div><p className="eyebrow">REVIEW QUEUE</p><h2>Pending reports</h2></div>
              <span className="count-pill">{reportsLoading ? "…" : visibleReports.length}</span>
            </div>
            {reportsLoading ? (
              <div className="loading-state"><span className="spinner" />Loading reports...</div>
            ) : reportsError ? (
              <StatusMessage>{reportsError}</StatusMessage>
            ) : visibleReports.length === 0 ? (
              <div className="empty-state"><span className="empty-icon">✓</span><strong>All clear</strong><p>There are no pending emergency reports.</p></div>
            ) : (
              <div className="report-list">
                {visibleReports.map((report) => {
                  const nearbyUsers = getNearbyUniqueUserCount(report, visibleReports);
                  const isLikelyTrue = nearbyUsers >= reportConfidence.minDifferentUsers;

                  return (
                    <article className="report-card" key={report.id}>
                      <div className="report-topline">
                        <div className="report-type-wrap">
                          <span className={`type-dot type-${report.type}`} />
                          <h3>{report.type}</h3>
                          {isLikelyTrue && <span className="likely-badge">Likely TRUE</span>}
                        </div>
                        <time>{formatReportTime(report.createdAt)}</time>
                      </div>
                      <p className="report-location"><span aria-hidden="true">⌖</span> {formatCoordinates(report.lat, report.lng)}</p>
                      <p className="report-count">
                        <strong>{nearbyUsers}</strong> different {nearbyUsers === 1 ? "user" : "users"} reported this type within {reportConfidence.nearbyMeters} m and {reportConfidence.timeWindowMinutes} min
                      </p>
                      {getReportCampus(report) && (
                        <p className="report-count">Campus: <strong>{getReportCampusName(report)}</strong></p>
                      )}
                      {!getReportCampus(report) && activeCampuses.length > 0 && (
                        <label className="report-campus-assignment">
                          Assign campus
                          <select
                            defaultValue=""
                            onChange={(event) => assignReportToCampus(report, event.target.value)}
                          >
                            <option value="" disabled>Select campus</option>
                            {activeCampuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
                          </select>
                        </label>
                      )}
                      <div className="report-actions">
                        <button
                          className="button button-danger"
                          disabled={busyId === report.id}
                          onClick={() => reviewReport(report, "rejected")}
                        >
                          {busyId === report.id ? "Saving..." : "Reject"}
                        </button>
                        <button
                          className="button button-primary"
                          disabled={busyId === report.id}
                          onClick={() => openApprovalPreview(report)}
                        >
                          Approve & alert
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel alerts-panel">
            <div className="panel-heading">
              <div><p className="eyebrow">CAMPUS-WIDE</p><h2>Active alerts</h2></div>
              <span className="count-pill count-green">{alertsLoading ? "…" : visibleAlerts.length}</span>
            </div>
            {alertsLoading ? (
              <div className="loading-state"><span className="spinner" />Loading alerts...</div>
            ) : alertsError ? (
              <StatusMessage>{alertsError}</StatusMessage>
            ) : visibleAlerts.length === 0 ? (
              <div className="empty-state compact-empty"><strong>No active alerts</strong><p>Approved reports will appear here.</p></div>
            ) : (
              <div className="alert-list">
                {visibleAlerts.map((alert) => (
                  <article className="alert-card" key={alert.id}>
                    <div className="alert-heading">
                      <span className="alert-pulse" />
                      <strong>{alert.type} alert</strong>
                    </div>
                    <p>{alert.message}</p>
                    <span className="alert-location">{formatCoordinates(alert.lat, alert.lng)}</span>
                    <button className="button button-quiet end-alert" disabled={busyId === alert.id} onClick={() => endAlert(alert)}>
                      {busyId === alert.id ? "Saving..." : "End alert"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="dashboard-insights-grid">
          <section className="panel presence-panel">
            <div className="panel-heading">
              <div><p className="eyebrow">LIVE LOCATION SHARING</p><h2>Active evacuee density</h2></div>
              <span className="count-pill count-green">{presenceLoading ? "…" : selectedCampusPresenceCount}</span>
            </div>
            {presenceLoading ? (
              <div className="loading-state"><span className="spinner" />Loading live presence...</div>
            ) : presenceError ? (
              <StatusMessage>{presenceError}</StatusMessage>
            ) : visiblePresenceZones.length === 0 ? (
              <div className="empty-state compact-empty">
                <strong>No fresh location shares</strong>
                <p>Only user-shared locations updated within the last 10 minutes are counted.</p>
              </div>
            ) : (
              <div className="presence-zone-list">
                {visiblePresenceZones.map((zone) => (
                  <article className="presence-zone-row" key={`${zone.campusId}-${zone.zone}`}>
                    <span><strong>{zone.zone}</strong><small>{zone.campusName}</small></span>
                    <b>{zone.count.toLocaleString()}</b>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="panel flow-status-panel">
            <div className="panel-heading">
              <div><p className="eyebrow">{evacuationWindowMinutes}-MINUTE PLANNING WINDOW</p><h2>Max-flow throughput</h2></div>
            </div>
            <div className="flow-status-content">
              <label className="flow-window-control" htmlFor="evacuation-window">
                Planning window (minutes)
                <input id="evacuation-window" type="number" min="1" max="120" step="1"
                  value={evacuationWindowDraft} onChange={updateEvacuationWindow} />
              </label>
              {evacuationWindowError && (
                <StatusMessage>{evacuationWindowError} The displayed estimate uses the last valid window.</StatusMessage>
              )}
              {routesLoading || presenceLoading ? (
                <div className="loading-state"><span className="spinner" />Calculating configured routes...</div>
              ) : (
                <>
                  <div className="flow-status-metrics">
                    <span>Fresh evacuees<strong>{dashboardFlow.totalPeople.toLocaleString()}</strong></span>
                    <span>Route throughput<strong>{Math.floor(dashboardFlow.totalFlowInWindow).toLocaleString()} / {evacuationWindowMinutes} min</strong></span>
                  </div>
                  {presenceError ? (
                    <StatusMessage>Live presence is unavailable; throughput cannot be estimated: {presenceError}</StatusMessage>
                  ) : routesError ? (
                    <StatusMessage>Route data is unavailable; throughput cannot be estimated: {routesError}</StatusMessage>
                  ) : !dashboardFlow.hasConfiguredRoutes ? (
                    <div className="route-setup-message" role="status">
                      <div>
                        <strong>Route setup needed</strong>
                        <p>Add this campus’s walkway capacities in Campus management to calculate throughput.</p>
                      </div>
                      <button className="button button-quiet" type="button" onClick={() => setActiveView("campuses")}>
                        Configure routes
                      </button>
                    </div>
                  ) : dashboardFlow.totalPeople === 0 ? (
                    <StatusMessage>No fresh evacuee positions are available to estimate current demand.</StatusMessage>
                  ) : !dashboardFlow.allDemandRouted ? (
                    <StatusMessage>
                      Configured routes can route about {Math.floor(dashboardFlow.totalFlowInWindow)} of {dashboardFlow.totalPeople} people within {evacuationWindowMinutes} minutes.
                      {dashboardFlow.bottlenecks.length > 0 && ` Bottleneck: ${dashboardFlow.bottlenecks[0].routeName} carries ${dashboardFlow.bottlenecks[0].flowPerMinute} of ${dashboardFlow.bottlenecks[0].capacityPerMinute} people/min while estimated demand is ${dashboardFlow.totalDemandPerMinute.toFixed(1)} people/min.`}
                    </StatusMessage>
                  ) : (
                    <StatusMessage kind="success">Configured routes can carry current estimated demand within {evacuationWindowMinutes} minutes.</StatusMessage>
                  )}
                  <p className="route-capacity-notice">Evacuation-site capacity is unknown. This is a route-only estimate, not a safety certification.</p>
                </>
              )}
            </div>
          </section>
        </div>

        <section className="panel review-history-panel">
          <div className="panel-heading review-history-heading">
            <div>
              <p className="eyebrow">ADMIN AUDIT LOG</p>
              <h2>Reviewed SOS history</h2>
              <p className="muted">Approved and rejected reports. Export a copy before permanently deleting a record.</p>
            </div>
            <div className="review-history-actions">
              <span className="count-pill">{reviewedReportsLoading ? "…" : visibleReviewedReports.length}</span>
              <button
                className="button button-quiet"
                type="button"
                onClick={() => downloadReviewLogsCsv(visibleReviewedReports, getReportCampusName)}
                disabled={reviewedReportsLoading || visibleReviewedReports.length === 0}
              >
                Download CSV
              </button>
              <button
                className="button button-danger"
                type="button"
                onClick={requestDeleteAllReviewedReports}
                disabled={reviewedReportsLoading || visibleReviewedReports.length === 0 || deletingReport}
              >
                Delete all logs
              </button>
            </div>
          </div>
          {reviewedReportsLoading ? (
            <div className="loading-state"><span className="spinner" />Loading reviewed reports...</div>
          ) : reviewedReportsError ? (
            <StatusMessage>{reviewedReportsError}</StatusMessage>
          ) : visibleReviewedReports.length === 0 ? (
            <div className="empty-state compact-empty"><strong>No reviewed reports yet</strong><p>Approved or rejected reports will be recorded here.</p></div>
          ) : (
            <div className="review-history-list">
              {visibleReviewedReports.map((report) => (
                <article className="review-history-item" key={report.id}>
                  <div className="review-history-main">
                    <div className="review-history-title">
                      <span className={`review-decision decision-${report.status}`}>{report.status}</span>
                      <strong>{report.type}</strong>
                      <time>{formatReportTime(report.reviewedAt)}</time>
                    </div>
                    <p>{formatCoordinates(report.lat, report.lng)} <span>·</span> Reported {formatReportTime(report.createdAt)}</p>
                    <small>Campus: {getReportCampusName(report)}</small>
                    {!report.campusId && !getReportCampus(report) && activeCampuses.length > 0 && (
                      <label className="report-campus-assignment">
                        Assign campus
                        <select
                          defaultValue=""
                          onChange={(event) => assignReportToCampus(report, event.target.value)}
                        >
                          <option value="" disabled>Select campus</option>
                          {activeCampuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
                        </select>
                      </label>
                    )}
                    <small>Reporter UID: {report.userId || "Unavailable"} · Reviewed by: {report.reviewedBy || "Unavailable"}</small>
                  </div>
                  <button
                    className="button button-danger history-delete-button"
                    type="button"
                    onClick={() => requestDeleteReviewedReport(report)}
                  >
                    Delete log
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="panel map-panel">
          <div className="panel-heading map-heading">
            <div><p className="eyebrow">{selectedCampus?.name || "ALL CAMPUSES"}</p><h2>Live incident map</h2></div>
            <div className="map-legend">
              <span><i className="legend-dot legend-report" />Pending report</span>
              <span><i className="legend-dot legend-alert" />Active alert</span>
              <span><i className="legend-dot legend-evacuation" />Evacuation location</span>
              <span><i className="legend-dot legend-presence" />Active evacuee density</span>
            </div>
          </div>
          <MapPanel
            reports={visibleReports.filter((report) => typeof report.lat === "number" && typeof report.lng === "number")}
            alerts={visibleAlerts.filter((alert) => typeof alert.lat === "number" && typeof alert.lng === "number")}
            evacuationLocations={visibleEvacuationLocations}
            presenceZones={visiblePresenceZones}
            draftLocation={null}
            mapPickMode=""
            campusLocation={mapCampusLocation}
            campuses={visibleMapCampuses}
            fitAllCampuses={selectedCampusId === "all"}
            onMapPick={() => {}}
          />
        </section>

        <section className="panel evacuation-panel">
          <div className="panel-heading evacuation-heading">
            <div>
              <p className="eyebrow">CAMPUS ROUTES</p>
              <h2>{selectedCampus?.name || "All campuses"} locations</h2>
            </div>
            <button className="button button-quiet" type="button" onClick={() => setActiveView("campuses")}>
              Manage campuses
            </button>
          </div>
          {evacuationError && <StatusMessage>{evacuationError}</StatusMessage>}
          {evacuationLoading ? (
            <div className="loading-state"><span className="spinner" />Loading evacuation locations...</div>
          ) : (
            visibleEvacuationLocations.length === 0 ? (
              <div className="empty-state compact-empty">
                <strong>No evacuation locations for this view</strong>
                <p>Add points and areas from Campus management.</p>
              </div>
            ) : (
              <div className="evacuation-list evacuation-readonly-list">
                {visibleEvacuationLocations.map((location) => (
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
                  </article>
                ))}
              </div>
            )
          )}
        </section>

        <section className="panel contacts-panel">
          <div className="panel-heading contacts-heading">
            <div><p className="eyebrow">QUICK DIAL</p><h2>Emergency contacts</h2></div>
            <p className="muted">Tap a number to call, or edit it if it changes.</p>
          </div>
          {contactsLoading && <div className="loading-state"><span className="spinner" />Loading saved contact numbers...</div>}
          {contactsError && <StatusMessage>{contactsError}</StatusMessage>}
          <div className="contacts-grid">
            {contacts.map((contact) => (
              <ContactCard
                contact={contact}
                key={contact.id}
                editing={editingContactId === contact.id}
                phoneDraft={contactPhoneDraft}
                saving={contactSaving}
                error={editingContactId === contact.id ? contactSaveError : ""}
                onEdit={() => startEditingContact(contact)}
                onCancel={cancelEditingContact}
                onPhoneChange={setContactPhoneDraft}
                onSave={(event) => saveContact(event, contact)}
              />
            ))}
          </div>
        </section>

        <footer className="dashboard-footer">Smart Drill <span>·</span> Stay Smart, Stay Safe</footer>
      </main>
      )}
      {approvalPreviewReport && approvalFlowPreview && (
        <div className="approval-preview-overlay">
          <form
            className="approval-preview-dialog"
            onSubmit={approveReportWithFlow}
            role="dialog"
            aria-modal="true"
            aria-labelledby="approval-preview-title"
          >
            <p className="eyebrow">DISTRESS REVIEW & EVACUATION PREVIEW</p>
            <h2 id="approval-preview-title">Approve {approvalPreviewReport.type} report and publish alert?</h2>
            <p>
              Current estimate: {approvalFlowPreview.totalPeople} active evacuees,
              {` ${approvalFlowPreview.totalDemandPerMinute.toFixed(1)} people/min demand`}
              {" "}over a {evacuationWindowMinutes}-minute planning window.
              {" "}Configured route throughput: {approvalFlowPreview.totalFlowInWindow.toFixed(0)} people.
            </p>
            {(presenceLoading || routesLoading) && (
              <StatusMessage>Presence and route data are still loading; wait for updates before using any estimate.</StatusMessage>
            )}
            {approvalFlowPreview.totalPeople === 0 && !presenceLoading && !presenceError && (
              <StatusMessage>No fresh shared locations are available for this campus, so current crowd demand cannot be estimated.</StatusMessage>
            )}
            {!approvalFlowPreview.hasConfiguredRoutes && (
              <StatusMessage>
                No complete configured route network is available for this report’s campus. Auto-balanced guidance is unavailable.
              </StatusMessage>
            )}
            {approvalFlowPreview.bottlenecks.map((bottleneck, index) => (
              <StatusMessage key={`${bottleneck.routeName}-${index}`}>
                Bottleneck at {bottleneck.routeName}: carrying {bottleneck.flowPerMinute} of {bottleneck.capacityPerMinute} people/min; total campus demand is {approvalFlowPreview.totalDemandPerMinute.toFixed(1)} people/min
                {bottleneck.campusName ? ` (${bottleneck.campusName})` : ""}.
              </StatusMessage>
            ))}
            {!approvalFlowPreview.allDemandRouted && approvalFlowPreview.hasConfiguredRoutes && (
              <StatusMessage>
                Configured routes cannot serve all estimated demand within {evacuationWindowMinutes} minutes.
                Check the route graph and coordinate with emergency staff.
              </StatusMessage>
            )}
            <StatusMessage>
              Evacuation-site capacity is unknown. This route-only estimate does not certify site safety or occupancy.
            </StatusMessage>
            {presenceError && <StatusMessage>{presenceError}</StatusMessage>}
            <div className="approval-preview-actions">
              <button
                className="button button-quiet"
                type="button"
                disabled={presenceLoading || routesLoading || Boolean(presenceError || routesError || evacuationWindowError)
                  || !approvalFlowPreview.hasConfiguredRoutes || approvalFlowPreview.guidance.length === 0}
                onClick={() => setApprovalStepsDraft(formatBalancedSteps(approvalFlowPreview).join("\n"))}
              >
                Auto-balance guidance
              </button>
            </div>
            <p className="muted">Guidance is based on a live snapshot and may become outdated as people move. Recalculate before relying on it.</p>
            <label htmlFor="approval-alert-steps">Alert evacuation instructions (editable)</label>
            <textarea
              id="approval-alert-steps"
              rows={5}
              value={approvalStepsDraft}
              onChange={(event) => setApprovalStepsDraft(event.target.value)}
              maxLength={4000}
            />
            {approvalError && <StatusMessage>{approvalError}</StatusMessage>}
            <div className="delete-confirm-actions">
              <button className="button button-quiet" type="button" onClick={closeApprovalPreview} disabled={Boolean(busyId)}>
                Cancel
              </button>
              <button className="button button-primary" type="submit" disabled={Boolean(busyId)}>
                {busyId === approvalPreviewReport.id ? "Approving..." : "Approve & publish alert"}
              </button>
            </div>
          </form>
        </div>
      )}
      {(reportToDelete || deleteAllReviewedReports) && (
        <div className="delete-confirm-overlay">
          <form
            className="delete-confirm-dialog"
            onSubmit={permanentlyDeleteReviewedReport}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-review-title"
          >
            <p className="eyebrow">SECOND CONFIRMATION</p>
            <h2 id="delete-review-title">
              {deleteAllReviewedReports ? "Permanently delete all review logs?" : "Permanently delete review log?"}
            </h2>
            <p>
              Enter the password for <strong>{admin.email}</strong> to confirm.
              {deleteAllReviewedReports
                ? ` All ${visibleReviewedReports.length} review logs and their linked ended alerts will be permanently deleted.`
                : " The report and its linked ended alert will be permanently deleted."}
              {" "}Active linked alerts must be ended first.
            </p>
            <label htmlFor="delete-admin-password">Admin password</label>
            <input
              id="delete-admin-password"
              type="password"
              autoComplete="current-password"
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              required
              disabled={deletingReport}
            />
            {deleteError && <StatusMessage>{deleteError}</StatusMessage>}
            <div className="delete-confirm-actions">
              <button className="button button-quiet" type="button" onClick={cancelDeleteReviewedReport} disabled={deletingReport}>
                Cancel
              </button>
              <button className="button button-danger" type="submit" disabled={deletingReport}>
                {deletingReport
                  ? "Verifying and deleting..."
                  : deleteAllReviewedReports
                    ? "Confirm delete all"
                    : "Confirm permanent delete"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [admin, setAdmin] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [logoUrl, setLogoUrl] = useState("/dreamss-logo.png");

  useEffect(() => {
    if (firebaseConfigError) return undefined;
    const unsubscribe = onSnapshot(
      doc(db, "appSettings", "branding"),
      (snapshot) => {
        const savedUrl = snapshot.data()?.logoUrl;
        setLogoUrl(typeof savedUrl === "string" && savedUrl ? savedUrl : "/dreamss-logo.png");
      },
      () => setLogoUrl("/dreamss-logo.png"),
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    const favicon = document.querySelector('link[rel="icon"]');
    if (!favicon) return;
    favicon.href = logoUrl;
    favicon.removeAttribute("type");
  }, [logoUrl]);

  useEffect(() => {
    if (firebaseConfigError) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        if (active) {
          setAdmin(null);
          setAuthChecking(false);
          setLoginLoading(false);
        }
        return;
      }

      setAuthChecking(true);
      try {
        const userSnapshot = await getDoc(doc(db, "users", user.uid));
        if (!userSnapshot.exists() || userSnapshot.data().role !== "admin") {
          if (active) {
            setAdmin(null);
            setAuthError("This account does not have admin access. Ask an administrator to verify its user record.");
          }
          await signOut(auth);
          return;
        }
        if (active) {
          setAdmin({ uid: user.uid, email: user.email || "Administrator" });
          setAuthError("");
        }
      } catch (error) {
        if (active) {
          setAdmin(null);
          setAuthError(`Could not verify admin access: ${error.message}`);
        }
        await signOut(auth);
      } finally {
        if (active) {
          setAuthChecking(false);
          setLoginLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function login(email, password) {
    setAuthError("");
    setLoginLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      const messages = {
        "auth/invalid-credential": "The email or password is incorrect.",
        "auth/invalid-email": "Enter a valid email address.",
        "auth/too-many-requests": "Too many attempts. Wait a little and try again.",
        "auth/network-request-failed": "Network error. Check your internet connection and try again.",
      };
      setAuthError(messages[error.code] || `Could not sign in: ${error.message}`);
      setLoginLoading(false);
    }
  }

  async function logout() {
    setAuthError("");
    try {
      await signOut(auth);
    } catch (error) {
      setAuthError(`Could not sign out: ${error.message}`);
    }
  }

  if (authChecking) {
    return <main className="checking-screen"><span className="spinner" />Checking admin access...</main>;
  }

  if (firebaseConfigError) {
    return <main className="checking-screen"><StatusMessage>{firebaseConfigError}</StatusMessage></main>;
  }

  if (!admin) {
    return <Login onLogin={login} error={authError} loading={loginLoading} logoUrl={logoUrl} />;
  }

  return (
    <Dashboard
      admin={admin}
      onLogout={logout}
      logoUrl={logoUrl}
      onLogoChange={setLogoUrl}
    />
  );
}
