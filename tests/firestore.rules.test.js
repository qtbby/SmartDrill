import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

let testEnvironment;

before(async () => {
  const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
  const emulatorPort = process.env.FIRESTORE_EMULATOR_HOST?.split(":").at(-1);
  testEnvironment = await initializeTestEnvironment({
    projectId: "demo-smartdrill",
    firestore: {
      rules,
      host: "127.0.0.1",
      port: Number(process.env.FIRESTORE_EMULATOR_PORT || emulatorPort || 8090),
    },
  });
});

after(async () => {
  if (testEnvironment) await testEnvironment.cleanup();
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
});

async function seed(path, data) {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), data);
  });
}

function pendingReport(id, userId) {
  return {
    userId,
    type: "fire",
    lat: 7.31,
    lng: 125.67,
    createdAt: serverTimestamp(),
    status: "pending",
  };
}

test("users can create and read their own regular-user profile, but cannot change their role", async () => {
  const db = testEnvironment.authenticatedContext("student-1").firestore();
  const ownProfile = doc(db, "users", "student-1");

  await assertSucceeds(setDoc(ownProfile, { name: "Student", role: "user" }));
  await assertSucceeds(getDoc(ownProfile));
  await assertFails(updateDoc(ownProfile, { role: "admin" }));
  await assertFails(setDoc(doc(db, "users", "student-2"), { role: "user" }));
});

test("students can write only their own active presence while only admins can read it", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("campuses/north-campus", {
    name: "North Campus",
    lat: 7.31,
    lng: 125.67,
    active: true,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });
  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  const ownPresence = doc(studentDb, "activePresence", "student-1");
  const heartbeat = {
    uid: "student-1",
    campusId: "north-campus",
    lat: 7.31,
    lng: 125.67,
    zone: "Academic Building",
    lastSeen: serverTimestamp(),
  };

  await assertSucceeds(setDoc(ownPresence, heartbeat));
  await assertSucceeds(updateDoc(ownPresence, { ...heartbeat, zone: "Gymnasium" }));
  await assertFails(getDoc(ownPresence));
  await assertFails(setDoc(doc(studentDb, "activePresence", "student-2"), {
    ...heartbeat,
    uid: "student-2",
  }));
  await assertFails(setDoc(ownPresence, { ...heartbeat, uid: "student-2" }));
  await assertFails(setDoc(ownPresence, { ...heartbeat, campusId: "unknown-campus" }));

  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  await assertSucceeds(getDoc(doc(adminDb, "activePresence", "student-1")));
  await assertSucceeds(getDocs(collection(adminDb, "activePresence")));
});

test("only admins can configure valid route capacities for their campus", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("campuses/north-campus", {
    name: "North Campus",
    lat: 7.31,
    lng: 125.67,
    active: true,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });
  await seed("evacuationLocations/north-gate", {
    campusId: "north-campus",
    kind: "point",
    name: "North Gate",
    description: "",
    active: true,
    lat: 7.31,
    lng: 125.67,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });
  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  const route = {
    campusId: "north-campus",
    name: "Academic walkway",
    fromNode: "Academic Building",
    toNode: "Main Walkway",
    capacityPerMinute: 100,
    bidirectional: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  };
  await assertSucceeds(setDoc(doc(adminDb, "campusRoutes", "walkway"), route));
  await assertSucceeds(setDoc(doc(adminDb, "campusRoutes", "gate"), {
    ...route,
    name: "Walkway to gate",
    fromNode: "Main Walkway",
    toNode: "",
    evacuationLocationId: "north-gate",
    bidirectional: false,
  }));
  await assertFails(setDoc(doc(adminDb, "campusRoutes", "invalid-capacity"), {
    ...route,
    capacityPerMinute: 0,
  }));

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertFails(getDocs(collection(studentDb, "campusRoutes")));
  await assertFails(setDoc(doc(studentDb, "campusRoutes", "student-route"), route));
});

test("campus settings are publicly readable and only admins can update valid settings", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("appSettings/campus", {
    lat: 7.31,
    lng: 125.67,
    zoom: 17,
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });

  const publicDb = testEnvironment.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(publicDb, "appSettings", "campus")));

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertFails(setDoc(doc(studentDb, "appSettings", "campus"), {
    lat: 7.32,
    lng: 125.68,
    zoom: 17,
    updatedAt: serverTimestamp(),
    updatedBy: "student-1",
  }));

  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  await assertSucceeds(setDoc(doc(adminDb, "appSettings", "campus"), {
    lat: 7.32,
    lng: 125.68,
    zoom: 17,
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(setDoc(doc(adminDb, "appSettings", "campus"), {
    lat: 91,
    lng: 125.68,
    zoom: 17,
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
});

test("admins can save compact WebP branding data in Firestore without allowing oversized or non-image data", async () => {
  await seed("users/admin-1", { role: "admin" });
  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  const branding = doc(adminDb, "appSettings", "branding");

  await assertSucceeds(setDoc(branding, {
    logoUrl: "data:image/webp;base64,UklGRg==",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertSucceeds(setDoc(branding, {
    logoUrl: "https://example.test/logo.png",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(setDoc(branding, {
    logoUrl: "data:image/svg+xml;base64,PHN2Zz4=",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(setDoc(branding, {
    logoUrl: `data:image/webp;base64,${"A".repeat(350_001)}`,
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertFails(setDoc(doc(studentDb, "appSettings", "branding"), {
    logoUrl: "data:image/webp;base64,UklGRg==",
    updatedAt: serverTimestamp(),
    updatedBy: "student-1",
  }));
});

test("admins can create campuses and manage their evacuation locations", async () => {
  await seed("users/admin-1", { role: "admin" });
  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  const campus = doc(adminDb, "campuses", "north-campus");
  await assertSucceeds(setDoc(campus, {
    name: "North Campus",
    lat: 7.31,
    lng: 125.67,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertSucceeds(updateDoc(campus, {
    name: "North Campus Updated",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertSucceeds(getDoc(doc(studentDb, "campuses", "north-campus")));
  await assertFails(setDoc(doc(studentDb, "campuses", "south-campus"), {
    name: "South Campus",
    lat: 7.30,
    lng: 125.67,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "student-1",
  }));

  const location = doc(adminDb, "evacuationLocations", "north-assembly-point");
  await assertSucceeds(setDoc(location, {
    campusId: "north-campus",
    kind: "point",
    name: "Assembly Point",
    description: "",
    active: true,
    lat: 7.31,
    lng: 125.67,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(setDoc(doc(adminDb, "evacuationLocations", "unknown-campus-point"), {
    campusId: "missing-campus",
    kind: "point",
    name: "Invalid Point",
    description: "",
    active: true,
    lat: 7.31,
    lng: 125.67,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(deleteDoc(location));
});

test("admins can manually assign legacy reports to an active campus", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("campuses/north-campus", {
    name: "North Campus",
    lat: 7.31,
    lng: 125.67,
    active: true,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });
  await seed("reports/legacy-report", pendingReport("legacy-report", "student-1"));

  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  await assertSucceeds(updateDoc(doc(adminDb, "reports", "legacy-report"), { campusId: "north-campus" }));

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertFails(updateDoc(doc(studentDb, "reports", "legacy-report"), { campusId: "north-campus" }));
});

test("a signed-in user can report before creating a profile", async () => {
  const db = testEnvironment.authenticatedContext("student-1").firestore();

  await assertSucceeds(setDoc(doc(db, "reports", "report-1"), pendingReport("report-1", "student-1")));
});

test("a report is denied when the user's last report was less than five minutes ago", async () => {
  await seed("users/student-1", { role: "user", lastReportAt: Timestamp.now() });
  const db = testEnvironment.authenticatedContext("student-1").firestore();

  await assertFails(setDoc(doc(db, "reports", "report-1"), pendingReport("report-1", "student-1")));
});

test("users cannot move lastReportAt backwards", async () => {
  await seed("users/student-1", { role: "user", lastReportAt: Timestamp.now() });
  const db = testEnvironment.authenticatedContext("student-1").firestore();

  await assertFails(updateDoc(doc(db, "users", "student-1"), { lastReportAt: Timestamp.fromMillis(0) }));
});

test("users can update lastReportAt with a server timestamp", async () => {
  await seed("users/student-1", { role: "user", lastReportAt: null });
  const db = testEnvironment.authenticatedContext("student-1").firestore();

  await assertSucceeds(updateDoc(doc(db, "users", "student-1"), { lastReportAt: serverTimestamp() }));
});

test("user reports must have an allowed type, valid coordinates, pending status, and the reporter's uid", async () => {
  await seed("users/student-1", { role: "user", lastReportAt: null });
  const db = testEnvironment.authenticatedContext("student-1").firestore();
  const invalidReports = [
    { type: "other" },
    { lat: "7.31" },
    { lng: 181 },
    { status: "approved" },
    { userId: "student-2" },
  ];

  for (const [index, changes] of invalidReports.entries()) {
    const batch = writeBatch(db);
    batch.update(doc(db, "users", "student-1"), { lastReportAt: serverTimestamp() });
    batch.set(
      doc(db, "reports", `invalid-${index}`),
      { ...pendingReport(`invalid-${index}`, "student-1"), ...changes },
    );
    await assertFails(batch.commit());
  }
});

test("admins can review reports and create alerts", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("campuses/north-campus", {
    name: "North Campus",
    lat: 7.31,
    lng: 125.67,
    active: true,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });
  await seed("reports/report-1", pendingReport("report-1", "student-1"));
  const db = testEnvironment.authenticatedContext("admin-1").firestore();
  const batch = writeBatch(db);
  batch.update(doc(db, "reports", "report-1"), {
    status: "approved",
    reviewedBy: "admin-1",
    reviewedAt: serverTimestamp(),
    campusId: "north-campus",
  });
  batch.set(doc(db, "alerts", "alert-1"), {
    type: "fire",
    lat: 7.31,
    lng: 125.67,
    message: "Follow school staff instructions.",
    steps: ["Follow school staff instructions."],
    createdAt: serverTimestamp(),
    approvedBy: "admin-1",
    active: true,
    sourceReportId: "report-1",
    campusId: "north-campus",
  });

  await assertSucceeds(batch.commit());
  const alert = doc(db, "alerts", "alert-1");
  await assertSucceeds(updateDoc(alert, { active: false }));
  await assertSucceeds(deleteDoc(alert));

  await assertFails(setDoc(doc(db, "alerts", "alert-with-radius"), {
    type: "fire",
    lat: 7.31,
    lng: 125.67,
    radiusMeters: 500,
    message: "This old radius field is not part of the current alert contract.",
    steps: ["Follow school staff instructions."],
    createdAt: serverTimestamp(),
    approvedBy: "admin-1",
    active: true,
    sourceReportId: "report-1",
  }));
});

test("signed-in users can query active alerts but cannot read inactive alerts", async () => {
  await seed("users/student-1", { role: "user" });
  await seed("alerts/active-alert", { active: true, type: "fire" });
  await seed("alerts/ended-alert", { active: false, type: "flood" });
  const db = testEnvironment.authenticatedContext("student-1").firestore();

  const activeAlerts = await assertSucceeds(
    getDocs(query(collection(db, "alerts"), where("active", "==", true))),
  );
  assert.equal(activeAlerts.size, 1);
  await assertFails(getDoc(doc(db, "alerts", "ended-alert")));
  await assertFails(updateDoc(doc(db, "alerts", "active-alert"), { active: false }));
});

test("only admins can permanently delete reviewed reports, never pending reports", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("reports/reviewed-report", {
    ...pendingReport("reviewed-report", "student-1"),
    status: "rejected",
    reviewedBy: "admin-1",
    reviewedAt: Timestamp.now(),
  });
  await seed("reports/pending-report", pendingReport("pending-report", "student-1"));

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertFails(deleteDoc(doc(studentDb, "reports", "reviewed-report")));

  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  await assertFails(deleteDoc(doc(adminDb, "reports", "pending-report")));
  await assertSucceeds(deleteDoc(doc(adminDb, "reports", "reviewed-report")));
});

test("signed-in users can read evacuation locations, but only admins can add or edit them", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("evacuationLocations/north-gate", {
    kind: "point",
    name: "North Gate",
    description: "Assembly point",
    active: true,
    lat: 7.31,
    lng: 125.67,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertSucceeds(getDoc(doc(studentDb, "evacuationLocations", "north-gate")));
  await assertFails(setDoc(
    doc(studentDb, "evacuationLocations", "student-point"),
    {
      kind: "point",
      name: "Student Point",
      description: "",
      active: true,
      lat: 7.31,
      lng: 125.67,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: "student-1",
    },
  ));

  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  const point = doc(adminDb, "evacuationLocations", "south-gate");
  await assertSucceeds(setDoc(point, {
    kind: "point",
    name: "South Gate",
    description: "",
    active: true,
    lat: 7.32,
    lng: 125.68,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(updateDoc(point, {
    active: false,
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertSucceeds(updateDoc(point, {
    active: false,
    inactiveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(deleteDoc(point));

  await assertSucceeds(setDoc(point, {
    kind: "point",
    name: "South Gate",
    description: "",
    active: true,
    lat: 7.32,
    lng: 125.68,
    createdAt: Timestamp.now(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
});

test("admins can save areas with at least three boundary points", async () => {
  await seed("users/admin-1", { role: "admin" });
  const db = testEnvironment.authenticatedContext("admin-1").firestore();

  await assertSucceeds(setDoc(doc(db, "evacuationLocations/assembly-area"), {
    kind: "area",
    name: "Assembly Area",
    description: "Follow staff directions.",
    active: true,
    coordinates: [
      { lat: 7.31, lng: 125.67 },
      { lat: 7.32, lng: 125.67 },
      { lat: 7.32, lng: 125.68 },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));

  await assertFails(setDoc(doc(db, "evacuationLocations/invalid-area"), {
    kind: "area",
    name: "Invalid Area",
    description: "",
    active: true,
    coordinates: [{ lat: 7.31, lng: 125.67 }, { lat: 7.32, lng: 125.67 }],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
});

test("signed-in users can read contact numbers, but only admins can edit valid contacts", async () => {
  await seed("users/admin-1", { role: "admin" });
  await seed("emergencyContacts/police", {
    label: "Police",
    name: "Police Station",
    phone: "911",
    updatedAt: Timestamp.now(),
    updatedBy: "admin-1",
  });

  const studentDb = testEnvironment.authenticatedContext("student-1").firestore();
  await assertSucceeds(getDoc(doc(studentDb, "emergencyContacts", "police")));
  await assertFails(updateDoc(doc(studentDb, "emergencyContacts", "police"), { phone: "112" }));

  const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
  await assertSucceeds(setDoc(doc(adminDb, "emergencyContacts/fire"), {
    label: "Fire",
    name: "Fire Station",
    phone: "+63 123 456 7890",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertSucceeds(setDoc(doc(adminDb, "emergencyContacts/police"), {
    label: "Police",
    name: "Police Station",
    phone: "112",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(setDoc(doc(adminDb, "emergencyContacts/unknown"), {
    label: "Other",
    name: "Other Service",
    phone: "123",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
  await assertFails(setDoc(doc(adminDb, "emergencyContacts/medical"), {
    label: "Medical",
    name: "Medical Service",
    phone: "",
    updatedAt: serverTimestamp(),
    updatedBy: "admin-1",
  }));
});
