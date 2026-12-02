# 🚨 Smart Drill: Comprehensive Android Architecture & Implementation Guide

This document provides an exhaustive, highly detailed technical breakdown of how the **Smart Drill** Android mobile emergency drill and disaster response application was designed, structured, built, and integrated with Firebase and the companion Admin Web Portal.

---
8
## 📑 Table of Contents
1. [Executive Summary & Core Objectives](#1-executive-summary--core-objectives)
2. [Complete Technology Stack](#2-complete-technology-stack)
3. [Visual Design & Branding System](#3-visual-design--branding-system)
4. [Deep Architectural Breakdown](#4-deep-architectural-breakdown)
   - [MainActivity.kt — Lifecycle, Navigation & Alert Sync](#mainactivitykt)
   - [AppShell.kt — Theme Engine & Persistent Header/Nav](#appshellkt)
   - [HomeScreen.kt — Citizen Dashboard & Live Inspector](#homescreenkt)
   - [MapScreen.kt — Multi-Campus Mapping & Evacuation Overlays](#mapscreenkt)
   - [EmergencyActionScreen.kt — SOS Flow & Hotline Shortcuts](#emergencyactionscreenkt)
   - [EmergencyNotifier.kt — Tones, Fingerprinting & Push Notifications](#emergencynotifierkt)
5. [Modular Graph & Max-Flow Routing Engine](#5-modular-graph--max-flow-routing-engine)
   - [CampusGraph.kt & Graph.java](#campusgraphkt--graphjava)
   - [RouteFinder.java (Dijkstra)](#routefinderjava)
   - [MaxFlowAlgorithm.java (Edmonds-Karp)](#maxflowalgorithmjava)
   - [Modular Utility Classes](#modular-utility-classes)
6. [Firebase Firestore Integration & Security Contract](#6-firebase-firestore-integration--security-contract)
   - [Collections & Document Schema Breakdown](#collections--document-schema-breakdown)
   - [End-to-End Real-Time Data Flows](#end-to-end-real-time-data-flows)
7. [Setup, Build, and Testing Commands](#7-setup-build-and-testing-commands)
8. [Troubleshooting & Best Practices](#8-troubleshooting--best-practices)

---

## 1. Executive Summary & Core Objectives

**Smart Drill** is a native Android emergency response application engineered for campus safety (built with reference to DNSC campus coordinates: `7.313721, 125.670175`). The system provides students and staff with real-time disaster alerts, evacuation mapping, and anti-spam protection, communicating directly with a central Admin Web Portal via Firebase.

### 🎯 Key Design Principles
* **Zero-Friction Emergency Access:** Students do not need to fill out login or registration forms during a crisis. The app uses background **Anonymous Authentication** to grant immediate access to dashboards and SOS reporting.
* **Admin-Approved Alarm Security:** Phone alarms, custom vibrations, and push notifications are **never triggered on unverified reports**. Alarm sounds trigger strictly when an administrator approves a report on the admin web portal, creating an active alert (`active == true`) in Firestore.
* **Anti-Spam & Accountability:** Enforces a 5-minute per-user report cooldown (`lastReportAt`) and attaches a unique persistent **Sender ID** (`Sender-#XXXX`) and **Device Fingerprint** (e.g. `Samsung Galaxy S23 (Android 14)`) to every submission.
* **Multi-Campus Support:** Displays active campuses dynamically and allows users to switch between campus sites.
* **Crowd Density & Max-Flow Integration:** Continuously broadcasts active student presence (`activePresence/{uid}`) to Firestore, enabling the admin web portal to run Max-Flow algorithm load-balancing and prevent pedestrian bottlenecks.

---

## 2. Complete Technology Stack

| Layer | Component / Library | Purpose |
| :--- | :--- | :--- |
| **Language** | Kotlin & Java (Hybrid) | Modern Kotlin for UI/Compose; Java for graph algorithms |
| **UI Framework** | Jetpack Compose (Material 3) | Declarative UI rendering and state management |
| **SDK Version** | Android SDK 37 (Min SDK 24) | Modern Android compatibility (Target 37 / Min 24) |
| **Mapping Engine** | osmdroid (`org.osmdroid:osmdroid-android`) | Offline-capable OpenStreetMap rendering for Android |
| **Backend & Database** | Cloud Firestore (`libs.firebase.firestore`) | Real-time database bridge connecting mobile app & web portal |
| **Authentication** | Firebase Auth (`libs.firebase.auth`) | Anonymous student sessions & Admin authentication |
| **Audio & Vibration** | `ToneGenerator`, `RingtoneManager`, `Vibrator` | System alarm tones and custom vibration sequences |
| **Build System** | Gradle Kotlin DSL (`build.gradle.kts`) | Dependency management and build tasks |

---

## 3. Visual Design & Branding System

Smart Drill uses a custom **Green-Led Safety Palette** designed for maximum legibility during high-stress emergency situations:

```text
Deep Background : #092619 (Rich Dark Forest Green)
Surface Cards   : #123829 (Deep Emerald Slate)
Primary Green   : #2F8F5B (Vibrant Emerald Action Green)
Blue Accent     : #2568A8 (Command Blue)
Orange Accent   : #F59E0B (Selective Emergency Highlight)
```

### 🖼️ Logo & Assets
* **Official Branding File:** `app/src/main/res/drawable/app_logo.webp` (Orange & White Shield with Pulse Line).
* **Launcher Icons:** Configured in `mipmap-hdpi`, `mipmap-mdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi`, and `mipmap-xxxhdpi` as `ic_launcher.webp` and `ic_launcher_round.webp`.
* **In-App Header:** Rendered dynamically in `HomeHeader` (`AppShell.kt`) alongside the title `SmartDrill`.

---

## 4. Deep Architectural Breakdown

### `MainActivity.kt`
* **Role:** Central entry point, navigation coordinator, permission launcher, and Firestore alert listener.
* **Key Mechanisms:**
  1. **Background Anonymous Sign-In:** On launch, checks `FirebaseAuth.getInstance().currentUser`. If `null`, executes `auth.signInAnonymously()`, initializing user profile in `users/{uid}` with `role: "user"`.
  2. **Active Alert Snapshot Listener:** Maintains a real-time snapshot listener on `alerts` filtered by `.whereEqualTo("active", true)`:
     ```kotlin
     val listener = db.collection("alerts")
         .whereEqualTo("active", true)
         .addSnapshotListener { snapshot, error -> ... }
     ```
     When `activeDoc != null`, extracts `type`, `message`, `steps`, `approvedBy`, `lat`, and `lng`, setting `activeDisaster` and triggering `EmergencyNotifier.showEmergencyAlert(...)`.
  3. **Alarm Deduplication:** Tracks `lastActiveAlertId`. The alarm sound and notification are triggered **only once** per new alert ID, preventing audio loops on snapshot refreshes.
  4. **Notification Permissions:** Automatically requests `Manifest.permission.POST_NOTIFICATIONS` on Android 13+ (API 33+).

### `AppShell.kt`
* **Role:** Layout scaffold, gradient container, color theme engine, top header, and persistent bottom bar.
* **Key Components:**
  * `enum class AppTheme`: Defines color palettes (`GREEN_LED`, `DARK_SLATE`, `MIDNIGHT_NAVY`, `EMERALD_DEFENSE`, `CRIMSON_COMMAND`).
  * `ScreenGradient`: Applies vertical background gradient based on active theme.
  * `HomeHeader`: Renders official app logo image, system title, security status badge (`🟢 SECURE`), and dropdown theme selector menu.
  * `AppBottomBar`: Persistent bottom navigation bar with options for `HOME`, `MAP`, and `SOS`.

### `HomeScreen.kt`
* **Role:** Citizen dashboard displaying active security status or disaster situation cards.
* **Key Components:**
  * `StatusCard`: Renders `"ALL CAMPUS ZONES SECURE"` with a green pulse dot when no disaster is active, or transforms into an emergency banner displaying disaster type, safety instructions, and command details when an alert is active.
  * `MapCard Preview`: Provides an embedded map snippet directly on the home dashboard.

### `MapScreen.kt`
* **Role:** Full-screen interactive map interface using `osmdroid`.
* **Key Functions:**
  1. **Multi-Campus Dropdown Selector:** Listens to `campuses` collection (`active != false`), allowing users to switch between campus sites. Map center animates to the selected campus coordinates (`lat`, `lng`).
  2. **Live Evacuation Locations Rendering:** Listens to `evacuationLocations` (`active == true`), filtering by `selectedCampusId` (supporting legacy documents where `campusId == null` without crashing).
     * **Points (`kind == "point"`):** Rendered as green circular map markers.
     * **Areas (`kind == "area"`):** Rendered as translucent green polygons using the `coordinates` array (`[{lat, lng}]`).
  3. **Route & Safety Guidance Overlay:** Displays safest path polyline from user's snapped GPS position to the nearest evacuation area, including distance in meters and direction.
  4. **Active Presence Heartbeat (`activePresence/{uid}`):** Automatically writes user's live coordinates and nearest campus zone name to `activePresence/{uid}` in Firestore, providing real-time evacuee density data for the admin website's Max-Flow algorithm.

### `EmergencyActionScreen.kt`
* **Role:** SOS emergency reporting center.
* **Key Functions:**
  1. **Disaster Selection Tiles:** `FLOOD`, `EARTHQUAKE`, `STORM`, and `FIRE`.
  2. **SOS Submission Dialog & WriteBatch:**
     * Checks location permissions and reads device GPS coordinates (`lat`, `lng`).
     * Verifies user is not an administrator (`role != "admin"`).
     * Enforces 5-minute cooldown based on `lastReportAt` timestamp.
     * Performs atomic `WriteBatch` to create a document in `reports/{reportId}` (`status: "pending"`) and update `users/{uid}.lastReportAt`.
     * Shows toast `"Report submitted. Waiting for admin approval."` with **zero alarm noise**.
  3. **Editable Emergency Contacts:** Reads hotline numbers in real time from `emergencyContacts` collection (`police`, `fire`, `medical`, `power`, `coast-guard`, `mayors-office`) with built-in fallbacks. Clicking a hotline opens Android's native dialer (`ACTION_DIAL`).

### `EmergencyNotifier.kt`
* **Role:** System notification and alarm audio utility.
* **Key Functions:**
  * `createChannel`: Sets up `smart_drill_emergency_channel` with `IMPORTANCE_HIGH`, `vibrationPattern = longArrayOf(0, 500, 200, 500, 200, 500)`, and alarm sound URI.
  * `showEmergencyAlert`: Plays alarm tone via `ToneGenerator(STREAM_ALARM)` and displays a high-priority system notification with sender ID, location info, device model, and safety steps.
  * `getSenderId`: Generates and persists a unique ID (e.g. `Sender-#4892`) in `SharedPreferences`.
  * `getDeviceInfo`: Captures device manufacturer, model, and OS version (`Build.MANUFACTURER`, `Build.MODEL`, `Build.VERSION.RELEASE`).

---

## 5. Modular Graph & Max-Flow Routing Engine

The routing engine is located in `com.example.smartdrill.routing` and uses a modular, student-friendly design:

```text
app/src/main/java/com/example/smartdrill/routing/
├── CampusGraph.kt            # Campus nodes, edges, snapping GPS coords
├── Graph.java                # Adjacency list graph with hazard penalties
├── RouteFinder.java          # Dijkstra's shortest/safest path algorithm
├── MaxFlow.java              # Edmonds-Karp algorithm with self-check verification (Author: Gementiza)
├── MaxFlowAlgorithm.java     # Edmonds-Karp Max-Flow capacity algorithm
├── DistanceCalculator.java   # Haversine formula distance in meters
├── TimeEstimator.java        # Walking speed to time converter (1.4 m/s)
├── RouteCostFunction.java    # Cost evaluator with hazard penalties
├── MaxFlowCapacityChecker.java# Walkway throughput capacity checker
└── CampusPathfinder.java     # Master routing coordinator
```

### Algorithm Breakdown
1. **Distance Calculator (`DistanceCalculator.java`):** Computes physical distance in meters between two lat/lng points using the Haversine formula:
   $$\text{distance} = 2R \cdot \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta\text{lat}}{2}\right) + \cos(\text{lat}_1)\cos(\text{lat}_2)\sin^2\left(\frac{\Delta\text{lng}}{2}\right)}\right)$$
2. **Time Estimator (`TimeEstimator.java`):** Converts distance in meters into walking time using standard emergency speed ($1.4\text{ m/s}$).
3. **Route Cost Function (`RouteCostFunction.java`):** Evaluates path costs by combining physical distance with active road hazard penalties ($\text{Cost} = \text{Distance} + \text{HazardPenalty}$).
4. **Max-Flow Edmonds-Karp Engine (`MaxFlow.java` - Author: Gementiza):** Implements Edmonds-Karp BFS capacity augmentation tracking (`AugmentingStep`), residual capacity updates, and automated self-check validation (`verifyFlow()`) to ensure capacity constraints and flow conservation are strictly respected.
5. **Route Finder (`RouteFinder.java`):** Executes Dijkstra's algorithm to find the lowest-cost path from a student's snapped GPS position to the nearest safe evacuation destination.

---

## 6. Firebase Firestore Integration & Security Contract

Both the Android app and Admin Website share Firebase project **`smardrill-2b`**.

```
📱 Android App                            🔥 Firestore (smardrill-2b)                     💻 Admin Web Portal
   │                                                 │                                                │
   ├─── Submit Pending Report ──────────────────────►│ reports/{reportId} ───────────────────────────►│ (Review Queue)
   │    (lat, lng, status: "pending")                │                                                │
   │                                                 │                                                │
   │                                                 │◄── Approve Report & Create Active Alert ────────┤
   │◄── Sync Active Alert ───────────────────────────│ alerts/{alertId} (active: true)                │
   │    (Triggers Alarm & Dashboard)                 │                                                │
   │                                                 │                                                │
   ├─── Heartbeat Presence Update ──────────────────►│ activePresence/{uid} ─────────────────────────►│ (Max-Flow Heatmap)
   │    (campusId, lat, lng, zone)                   │                                                │
   │                                                 │                                                │
   │◄── Sync Evacuation Points & Polygons ───────────│ evacuationLocations/{id} ◄──────────────────────┤ (Manage Locations)
```

### Collections & Document Schemas

#### 1. `users/{uid}`
* `uid`: string (Firebase Auth UID)
* `role`: `"user"` | `"admin"`
* `createdAt`: timestamp
* `lastReportAt`: timestamp

#### 2. `reports/{reportId}`
* `userId`: string
* `type`: `"flood"` | `"earthquake"` | `"storm"` | `"fire"`
* `lat`: number (actual device GPS latitude)
* `lng`: number (actual device GPS longitude)
* `createdAt`: serverTimestamp
* `status`: `"pending"`

#### 3. `alerts/{alertId}`
* `active`: boolean (`true` for active alert)
* `type`: string
* `lat`: number
* `lng`: number
* `message`: string
* `steps`: array of strings
* `campusId`: string
* `sourceReportId`: string
* `createdAt`: timestamp
* `approvedBy`: string

#### 4. `evacuationLocations/{locationId}`
* `campusId`: string
* `kind`: `"point"` | `"area"`
* `name`: string
* `description`: string
* `active`: boolean
* `lat`: number (for point)
* `lng`: number (for point)
* `coordinates`: array of `{lat, lng}` (for area, minimum 3 coordinates)

#### 5. `campuses/{campusId}`
* `name`: string
* `lat`: number
* `lng`: number
* `active`: boolean

#### 6. `emergencyContacts/{contactId}`
* `label`: string
* `phone`: string
* Document IDs: `police`, `fire`, `medical`, `power`, `coast-guard`, `mayors-office`.

#### 7. `activePresence/{uid}`
* `uid`: string
* `campusId`: string
* `lat`: number
* `lng`: number
* `zone`: string (nearest campus graph node name)
* `lastSeen`: serverTimestamp

---

## 7. Setup, Build, and Testing Commands

### 🛠️ Prerequisites
* Android Studio Ladybug or newer
* JDK 17
* Android SDK 37 (Min SDK 24)

### 📥 Firebase Configuration Setup
Ensure `google-services.json` from project `smardrill-2b` is placed in:
1. `app/google-services.json`
2. Root project directory `/google-services.json`

### 💻 Command Line Instructions (PowerShell / Terminal)

#### Clean & Assemble Debug APK
```bash
./gradlew clean app:assembleDebug
```
*Output APK Location:* `app/build/outputs/apk/debug/app-debug.apk`

#### Run Unit Tests
```bash
./gradlew app:testDebugUnitTest
```
*Executes unit tests in `CampusGraphTest`, `EvacuationCapacityTest`, and `EvacuationFilteringTest`.*

---

## 8. Troubleshooting & Best Practices

1. **Alarm Fails to Trigger:**
   * Verify Android notification permissions are granted (`POST_NOTIFICATIONS`).
   * Ensure `alerts` document in Firestore has `active: true` (boolean) and matches `.whereEqualTo("active", true)`.
2. **Location Missing on SOS:**
   * Ensure device GPS / Location Services are enabled. SOS reporting uses actual device coordinates and will block submission if location permission is denied.
3. **5-Minute Spam Cooldown:**
   * If testing multiple reports from the same user account, wait 5 minutes or update `lastReportAt` in Firestore Console (`users/{uid}`).
4. **Git Safety:**
   * Never commit keystores, passwords, or service account keys. Modify files exclusively using built-in replace tools.

---

*Documentation Version 2.0 — Smart Drill Android Engineering Team*
