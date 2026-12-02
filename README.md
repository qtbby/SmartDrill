# Smart Drill Admin Website

Smart Drill is a school emergency-response project. The admin website reviews
emergency reports, publishes approved alerts, and manages evacuation points and
areas. It uses React, Vite, Firebase Authentication, Cloud Firestore, Leaflet,
and OpenStreetMap.

The website talks directly to Firebase. It does not use a separate backend,
Cloud Functions, or paid map APIs.

## Documentation

- [Administrator user manual](./docs/USER_MANUAL.md) - click-by-click guide
  explaining what each major dashboard control does and what to expect after
  using it.
- [Beginner deployment and Android guide](./docs/BEGINNER_DEPLOYMENT_AND_ANDROID_GUIDE.md)
  - Firebase setup, Android coordination, testing, and deployment.
- This README - source code architecture, local development, data contracts,
  security rules, and release workflow.

## What the website does

- Signs administrators in with Firebase Email/Password Authentication.
- Checks the signed-in user's `users/{uid}` document for `role: "admin"`.
- Shows pending reports and active alerts with Firestore live updates.
- Shows admin-only, fresh location shares grouped by campus zone on the
  live-presence panel and map. Records older than 10 minutes are excluded.
- Updates the live presence view automatically as new location shares arrive;
  admins can use zone counts to coordinate assistance through their response
  procedures without configuring route capacities.
- Shows SOS reports as blinking red map markers and active alerts as green
  markers.
- Counts unique reporters of the same emergency type within the configured
  distance and time window. Reports reaching the threshold are marked
  **Likely TRUE**.
- Lets admins approve or reject reports. Approval uses a single Firestore
  batch to approve the report and create an active alert.
- Lets admins end alerts.
- Keeps a live review history of approved and rejected reports. Admins can
  download the history as CSV and permanently delete an individual reviewed
  report after two confirmations, including password reauthentication.
- Lets admins add, edit, retire, and delete evacuation points and areas.
  Retiring sets `active` to `false` while preserving the record.
- Shows emergency contact buttons and lets admins update phone numbers. Saved
  contacts are stored in Firestore for the website and Android app to read.
- Lets admins change the organization logo without Firebase Storage by
  optimizing it to a compact WebP data URL in the public branding document.
  The selected logo is also used as the browser-tab icon.
- Starts the map at the DNSC campus center and provides a **Return to campus**
  map control. Users can still pan and zoom.

Live presence represents only users who opt in and send a recent location
share; it is not a full attendance count and may be incomplete or delayed.
The website does not calculate route capacity or certify safe evacuation.

For a simpler, step-by-step explanation of deploying this website and
connecting it to the Android app, see
[`docs/BEGINNER_DEPLOYMENT_AND_ANDROID_GUIDE.md`](./docs/BEGINNER_DEPLOYMENT_AND_ANDROID_GUIDE.md).

## How the website is built

### Technology and runtime

| Area | Technology | Role |
| --- | --- | --- |
| UI | React 19 | Renders the sign-in screen, dashboard, campus management, forms, and dialogs. |
| Development/build | Vite 8 | Runs the local development server and creates the static production bundle in `dist/`. |
| Authentication | Firebase Authentication Web SDK | Signs administrators in with Email/Password. |
| Database | Cloud Firestore Web SDK | Stores reports, alerts, campuses, locations, routes, contacts, and branding; listeners provide live updates. |
| Maps | Leaflet and React Leaflet | Displays campus maps, reports, alerts, evacuation sites, and aggregated presence. |
| Map tiles | OpenStreetMap | Supplies map tiles without an API key; attribution is shown on the map. |
| Tests | Node.js test runner and Firebase Rules Unit Testing | Tests pure calculations and Firestore rules against the local emulator. |

The browser app connects directly to Firebase. There is no custom API server,
Cloud Functions layer, or Firebase Storage dependency in the logo workflow.
Firebase client configuration is not secret authorization: Firestore rules and
the admin role document enforce access.

### Main data and UI flow

1. `src/main.jsx` loads the stylesheet, Leaflet CSS, and `App.jsx`.
2. `src/firebase.js` reads the `VITE_FIREBASE_*` variables, initializes the
   Firebase app, Authentication, and Firestore, and reports missing config.
3. `App.jsx` listens to Authentication state. It reads `users/{uid}` and
   renders the dashboard only when that document has `role: "admin"`.
4. Dashboard listeners use Firestore `onSnapshot` for reports, alerts,
   campuses, evacuation locations, routes, contacts, active presence, and the
   branding document. Each listener is unsubscribed when its component is
   removed.
5. `CampusManagement.jsx` edits campuses and evacuation locations;
   `RouteManagement.jsx` edits route graph edges and their capacities.
6. `MapPanel.jsx` renders the Leaflet map. Campus selection filters dashboard
   data and recenters/fits the map.
7. Helpers in `src/` calculate report confidence, campus assignment, fresh
   presence aggregation, and optimized logo data. The standalone MaxFlow
   calculator remains tested but is not used by the current admin workflow.
8. Firebase Hosting serves the static `dist/` output. The rewrite in
   `firebase.json` supports the single-page application.

### Source tree

```text
.
├── src/
│   ├── App.jsx                       # Auth, dashboard, review, alerts, contacts, branding
│   ├── CampusManagement.jsx          # Campus and evacuation-location administration
│   ├── RouteManagement.jsx           # Campus route and capacity administration
│   ├── MapPanel.jsx                  # Leaflet map and map overlays
│   ├── firebase.js                   # Firebase app/Auth/Firestore initialization
│   ├── config.js                     # Map defaults, confidence thresholds, contacts
│   ├── campusRouting.js              # Report-to-campus assignment helpers
│   ├── reportConfidence.js           # Proximity/time confidence helpers
│   ├── logoImage.js                  # Browser-side logo optimization for Firestore
│   ├── utils/
│   │   ├── activePresence.js         # Freshness filtering and zone aggregation
│   │   └── maxFlowCalculator.js      # Legacy, tested route-capacity calculator
│   ├── styles.css                    # Shared page, dashboard, map, and mobile styles
│   └── *.test.js                     # Unit tests for calculation helpers
├── tests/
│   └── firestore.rules.test.js       # Firestore security rules tests
├── docs/
│   ├── USER_MANUAL.md                # Admin operating instructions
│   └── BEGINNER_DEPLOYMENT_AND_ANDROID_GUIDE.md
├── firestore.rules                   # Firestore authorization and schema validation
├── firebase.json                     # Firestore, Hosting, and emulator configuration
├── .firebaserc                       # Firebase CLI project alias
├── .env.example                      # Blank local Firebase config template
└── package.json                      # Dependencies and scripts
```

### Important design and safety boundaries

- Admin privileges come from `users/{uid}.role == "admin"`; the website does
  not provide a way to promote accounts.
- Live student locations are read by admins only. The site counts only
  presence updated within the previous 10 minutes and displays campus/zone
  aggregates rather than a student list.
- The Android app must explicitly send `activePresence` heartbeats for live
  location shares to appear. The website does not collect device locations
  itself; counts include only users sharing a recent location.
- Alert instructions are entered by the admin and must follow
  school/emergency-staff direction. The website does not generate or certify
  evacuation instructions.
- Logo files are resized in the browser to WebP and stored in
  `appSettings/branding.logoUrl` in Firestore. This avoids Firebase Storage;
  the optimized image is limited to 250 KB.

## 1. Google account and Firebase project

1. Use a Google account that the project administrator controls. A new Gmail
   account is not required if an appropriate Google account already exists.
2. Open the Firebase Console at <https://console.firebase.google.com/> and sign
   in with that Google account.
3. Create or open the project. This workspace is configured for project ID
   **`smardrill-2b`**. The project ID must match in the website and Android app.
4. The project was intended to use Firebase's no-cost Spark plan. Avoid enabling
   paid services or upgrading the plan unless the team explicitly decides to.

## 2. Enable Firebase Authentication

In Firebase Console, open **Build → Authentication → Get started**:

1. Under **Sign-in method**, enable **Email/Password** for admin website login.
2. Enable **Anonymous** only if the Android app uses anonymous Firebase users
   to send reports. Firestore rules still require a signed-in Firebase user.
3. Under **Users**, create the administrator's account with the chosen email
   and password. Do not put the password in source code or this README.

### Give the account admin access

Authentication creates a UID for the admin. Copy that UID from the
Authentication users list, then open **Firestore Database → Data** and create
this document:

```text
Collection: users
Document ID: <the administrator's Firebase Auth UID>
```

Example fields:

```text
name: "Administrator"       (string)
email: "admin@example.com"  (string)
role: "admin"               (string)
```

Use the real administrator email for the document. The document ID must be the
Auth UID, not the email address. A user cannot promote their own account using
the website or normal client rules; assign the role through the Firebase
Console. The website checks this document each time an administrator signs in.

Regular user profiles should use `role: "user"`. Use a separate normal/anonymous
Android account for testing reports; the admin account is for the dashboard.

## 3. Create Firestore and publish its rules

In Firebase Console, open **Build → Firestore Database**, create the database,
and choose a location appropriate for the school. Select the production/locked
rules option if prompted. Then publish the contents of this workspace's
[`firestore.rules`](./firestore.rules) file using **Firestore Database → Rules**,
or deploy them with the Firebase CLI as described below.

The rules in `firestore.rules` cover:

- `users/{uid}`: a signed-in user can read their own document and create their
  own profile with the regular-user role. They cannot change their role.
- `reports/{reportId}`: admins can read and review reports. Signed-in users can
  create pending reports for themselves with an allowed emergency type and
  valid numeric coordinates. A best-effort five-minute limit uses
  `lastReportAt` when a profile already has that timestamp. Admins may
  permanently delete reviewed reports; pending reports cannot be deleted.
- `alerts/{alertId}`: signed-in users can read active alerts; admins can read
  all alerts, create active alerts, end alerts, and delete alerts only after
  they are inactive.
- `campuses/{campusId}`: signed-in users can read campuses; admins can create
  and rename/update them. Campus documents cannot be hard-deleted.
- `evacuationLocations/{locationId}`: signed-in users can read locations;
  admins can add or edit them but cannot manually delete them. Inactive
  locations are automatically deleted after 365 days (typically within 24
  hours after expiration) when the Firestore TTL policy is enabled.
- `activePresence/{uid}`: a signed-in user can write only their own valid
  heartbeat; only admins can read presence documents.
- `campusRoutes/{routeId}`: only admins can read or manage route-capacity
  documents.
- `appSettings/branding`: public read for the logo; only admins can save a
  valid short URL or optimized WebP data URL.
- `emergencyContacts/{contactId}`: signed-in users can read hotline details;
  admins can update the known contact numbers. Deletion is disabled.

### Important report cooldown limitation

The five-minute check is best effort. A report can be sent without a profile or
before `lastReportAt` exists, so the rules alone cannot enforce a first-report
cooldown in those cases. The Android app should update the signed-in user's
`lastReportAt` using a server timestamp when it sends a report. The app should
not use the administrator account for ordinary reports.

## 4. Firebase web app configuration

In Firebase Console, open **Project settings → General → Your apps** and select
the Web app. If no Web app is registered, add one. Copy its Firebase web
configuration values into a local `.env` file.

In the project folder, create `.env` from the template only if `.env` does not
already exist. Do not overwrite a working `.env` file:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Open `.env` and fill in the values from the Firebase web app configuration:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

The `VITE_` prefix is required by Vite. `.env` is excluded by `.gitignore`;
never force-add it to Git or paste passwords/service-account private keys into
it. Firebase Web API keys and app IDs are client configuration and will be
present in the public website bundle, so Firestore security rules must protect
the data. The example file contains blank placeholders only.

The website does not require Firebase Storage or a billing-enabled Storage
bucket. Admin logo changes are resized to WebP and saved in
`appSettings/branding.logoUrl` in Firestore (maximum 250 KB optimized image).

## 5. Install and run the website locally

Install Node.js (use a current LTS version) and npm, then open a terminal in the
project folder:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

Useful commands:

```powershell
npm test       # Unit tests for report confidence, campus routing, and max flow
npm run build  # Create the production website in dist/
npm run preview
```

If the page reports missing Firebase settings, check that `.env` is in the
project root and restart the Vite development server after editing it.

## 6. Firestore data layout

The Android app and website must use the same Firebase project and field names.

### `users/{uid}`

```text
name: string
email: string
username: string                 (optional, if used by the Android app)
role: "user" | "admin"
createdAt: timestamp             (optional)
lastReportAt: timestamp | null   (optional; used for best-effort cooldown)
```

The Firestore document ID is the Firebase Authentication UID.

### `campuses/{campusId}`

```text
name: string
lat: number
lng: number
active: boolean
createdAt: timestamp
updatedAt: timestamp
updatedBy: string                # Admin UID
inactiveAt: timestamp            # Present only while inactive; cleared on reactivation
```

Campus IDs are used by reports, live presence, evacuation locations, and route
documents. The dashboard hides campuses marked inactive. The current campus
management UI creates and edits campuses but does not offer a delete action.

### `reports/{reportId}`

```text
userId: string                   # Firebase Auth UID of reporter
type: "flood" | "earthquake" | "storm" | "fire"
lat: number
lng: number
createdAt: timestamp
status: "pending" | "approved" | "rejected"
reviewedBy: string               # Added by admin review
reviewedAt: timestamp            # Added by admin review
campusId: string                 # Optional; set or resolved by campus routing
```

The initial report should be `pending`. Admin review fills `reviewedBy` and
`reviewedAt`. The website creates an alert only when a report is approved.
For reports without a campus ID, the website can resolve a nearest active
campus for reports created after campus routing was introduced; older
unassigned records can be manually assigned by an admin.

### `alerts/{alertId}`

```text
type: "flood" | "earthquake" | "storm" | "fire"
lat: number
lng: number
campusId: string                 # Optional
message: string
steps: string[]
createdAt: timestamp
approvedBy: string
active: boolean
sourceReportId: string
```

The website sets `active: true` when approving a report and changes only
`active` to `false` when an admin ends the alert.
There is no alert radius in the current contract. Android should not use
distance from an alert to decide whether to sound the alarm.

The website's **Reviewed SOS history** lists reports whose status is
`approved` or `rejected`, with the original report details and review
information. Admins can download the visible history as a CSV file to the
current device. A CSV export is not a cloud backup; keep the downloaded file
somewhere safe if it must be retained.

Deleting a reviewed report is permanent. The website first asks for a normal
confirmation, then asks the admin to re-enter the Firebase Email/Password
password to verify identity. The report and its linked inactive alert
documents are deleted together. An active linked alert must be ended first.
The security rules do not allow deletion of pending reports or active alerts.
Export a CSV before deletion if the audit details need to be kept.

### `evacuationLocations/{locationId}`

Shared contract for the website and Android app:

```text
campusId: string
kind: "point" | "area"
name: string
description: string
active: boolean
createdAt: timestamp
updatedAt: timestamp
updatedBy: string                # Admin UID
```

For `kind: "point"`, include numeric `lat` and `lng`, and do not include
`coordinates`.

For `kind: "area"`, include `coordinates` as a list of at least three maps:

```json
[
  { "lat": 7.31, "lng": 125.67 },
  { "lat": 7.32, "lng": 125.67 },
  { "lat": 7.32, "lng": 125.68 }
]
```

Do not store the area as a nested list or use GeoPoint objects for these
coordinates. The Android app should listen for changes and display only
locations with `active == true`. Points appear as markers and areas as
polygons. The website allows signed-in users to read locations and admins to
create or edit them. A location must have `inactiveAt` when `active` is false;
reactivating it clears that field. Existing inactive records without this field
are backfilled from `updatedAt` the next time they are saved or assigned.

Enable the one-time Firestore TTL policy separately from Firebase rules
deployment:

```powershell
gcloud firestore fields ttls update inactiveAt `
  --collection-group=evacuationLocations `
  --enable-ttl `
  --expiration-offset=365d `
  --project=smardrill-2b `
  --async
```

The policy takes effect after Google Cloud finishes enabling it. TTL deletion
is asynchronous and typically completes within 24 hours after expiration.

### `activePresence/{uid}`

The Android app may write one heartbeat while a signed-in user has explicitly
enabled location sharing during an active emergency:

```text
uid: string                      # Must match the Firebase Auth UID and doc ID
campusId: string                 # Active campus ID
lat: number
lng: number
zone: string                     # Must match a configured route source node
lastSeen: server timestamp
```

The app must stop sending heartbeats when sharing is disabled or the emergency
mode ends. Firestore rules allow each signed-in device to write only its own
presence document; only admins can read or list these precise locations.
Students cannot read one another's presence. The admin website filters out
records older than 10 minutes and aggregates the remaining coordinates by
campus and zone. Stale documents may remain in Firestore but are not displayed
or counted. This is a live view, not a location-history feature.

### `campusRoutes/{routeId}` (legacy)

Existing route-capacity documents are retained in Firestore but are no longer
read or managed by the admin website. The current dashboard uses live location
shares by zone instead. Older documents may have this shape:

```text
campusId: string
name: string
fromNode: string                 # Use the exact presence `zone` for source nodes
toNode: string                   # Next junction; empty for an evacuation-location edge
evacuationLocationId: string     # Optional active location ID, same campus
capacityPerMinute: number
bidirectional: boolean           # Applies only to a junction-to-junction edge
createdAt: timestamp
updatedAt: timestamp
updatedBy: string                # Admin UID
```

### `emergencyContacts/{contactId}`

The website's Emergency contacts panel starts with default contacts from
`src/config.js`. When an admin edits a number, the website saves it to
Firestore. Saved values override the defaults and remain after refresh.

The document ID is one of these fixed values:

```text
police
fire
medical
power
coast-guard
mayors-office
```

Each saved document has:

```text
label: string
name: string
phone: string
updatedAt: timestamp
updatedBy: string                # Admin UID
```

All signed-in users can read contacts; only admins can create or update the
known contact documents. Deletes are disabled. The Android app can use the
same collection to show the current numbers, but it must implement its own
Firestore listener/read and call buttons. A website change alone does not
update the Android app's code.

### `appSettings/{settingId}`

The website reads the public branding record:

```text
Document ID: branding
logoUrl: string                  # Short legacy URL or WebP data URL
updatedAt: timestamp
updatedBy: string                # Admin UID
```

The website's logo editor accepts PNG, JPEG, WebP, or SVG files up to 5 MB,
converts them in the browser to WebP, and limits the optimized image to 250 KB.
The same saved image is shown in the page header, login page, and browser-tab
favicon. `appSettings/campus` is allowed by the rules for map settings, but
the current dashboard uses the `campuses` collection and does not expose a
separate settings editor for that document.

## 7. Map and confidence settings

Edit [`src/config.js`](./src/config.js) to change:

- `campusMap.center`: `[latitude, longitude]`. Current DNSC center:
  `[7.313721, 125.670175]`.
- `campusMap.zoom`: current initial and return-to-campus zoom is `17`.
- `reportConfidence.minDifferentUsers`: distinct reporter threshold, currently
  `5`.
- `reportConfidence.nearbyMeters`: distance threshold, currently `500`.
- `reportConfidence.timeWindowMinutes`: time threshold, currently `5`.
- `emergencyContacts`: the default contact labels, names, and phone numbers
  shown when no saved Firestore value exists. Admin-edited numbers are saved in
  Firestore and override these defaults.

The **Likely TRUE** count includes distinct `userId` values for the same
emergency type within both the configured time window and distance. Multiple
reports from one UID count once.

The map uses Leaflet and OpenStreetMap tiles without an API key. Keep the
OpenStreetMap attribution visible.

## 8. Test Firestore rules with the emulator

The emulator uses port `8090`, as configured in `firebase.json`. To run the
security-rules test suite:

```powershell
firebase emulators:exec --only firestore --project demo-smartdrill "npm run test:rules"
```

`npm run test:rules` is the underlying rules test command; it expects the
Firestore emulator at port `8090`. Use the emulator wrapper above for a
repeatable local run.

The `demo-smartdrill` project ID is a local emulator-only ID; this command does
not deploy rules to the live Firebase project. Tests cover profile roles, report validation and cooldown behavior, report
review and deletion, alert access, presence privacy, route validation,
branding validation, campus settings, evacuation-location access, and contact
settings.

Run both test groups and build before deployment:

```powershell
npm test
firebase emulators:exec --only firestore --project demo-smartdrill "npm run test:rules"
npm run build
```

## 9. Deploy Firestore rules and host the website

The repository's [`.firebaserc`](./.firebaserc) points the default Firebase
project at `smardrill-2b`. Deployment requires the project owner or an
authorized collaborator to sign in with Firebase CLI in a browser.

Install Firebase CLI if needed and sign in:

```powershell
npm install -g firebase-tools
firebase login
firebase projects:list
```

Deploy Firestore rules:

```powershell
firebase deploy --only firestore:rules --project smardrill-2b
```

Build and deploy the website to Firebase Hosting:

```powershell
npm run deploy
```

That script runs `npm run build` and then `firebase deploy --only hosting`.
Alternatively, run those two commands separately. Firebase Hosting serves the
production files from `dist/`; the rewrite in `firebase.json` supports the
React app's route fallback.

**Deployment status:** Firestore rules and a website version were successfully
deployed to project `smardrill-2b` on December 2, 2026. The current workspace
has since received dashboard layout changes; those latest UI changes have not
been deployed yet. The Hosting URL is <https://smardrill-2b.web.app>. Verify
the current production rules and retest the hosted website after any future
release.

## 10. Android app coordination

The Android app is a separate project. Its Firebase configuration must point to
the same Firebase project, `smardrill-2b`. For the campus map, use
`7.313721, 125.670175`; do not use that fixed point as the SOS location. SOS
reports must continue using the device's actual location.

The Android app should consume active `evacuationLocations` as described above.
Administrators create and edit those documents on the website; Android users
only read them. Preserve the existing report and alert field names so the
website and app remain compatible. If real-time density is enabled in Android,
implement explicit user-controlled sharing and write the `activePresence`
heartbeat contract above using the device's actual location and Firebase Auth
UID. Heartbeats should run only during an active emergency and stop when
sharing/emergency mode ends. The Android app does not read other users' presence. The website groups recent
opt-in presence by campus and zone for administrators; alert instructions
should follow the campus emergency-response process.

## 11. Future-you: complete setup and release walkthrough

Use this section as a checklist if setting up on a new computer, restoring the
project later, or preparing a release. Do the steps in order. Do not skip the
Firebase project ID check: a typo can connect the website to a different or
nonexistent project.

### Before starting

- [ ] Get access to the Google account that owns or administers the Firebase
  project. Turn on two-step verification for that account.
- [ ] Confirm you can open the Firebase Console and see project
  **`smardrill-2b`**.
- [ ] Install Git, Node.js (current LTS), and npm if they are not already
  installed.
- [ ] Open this project folder in VS Code and open **Terminal → New Terminal**.
- [ ] Never ask someone to send their password or service-account private key
  through chat. Each contributor should sign in to their own authorized
  account.

If the project needs a dedicated Google account and none exists, create one at
<https://accounts.google.com/> using **Create account** and follow Google's
verification steps. Add a recovery method, turn on two-step verification, and
store the credentials in the team's approved password manager. Do not write
them into this project or share them in a code repository.

### A. Confirm the Firebase project

1. In the Firebase Console, click the project selector and choose
   **`smardrill-2b`**.
2. Open **Project settings** and confirm the project ID is exactly
   `smardrill-2b` (spelling matters). Do not use `smartdrill-2b` or a display
   name in place of the ID.
3. If you are not the project owner, ask the owner to invite your Google
   account from **Project settings → Users and permissions**. Give each
   teammate only the Firebase access needed for their work. GitHub access
   alone does not grant Firebase Console access.
4. Confirm the project is still on the Spark plan if the team requires a
   no-cost setup. Do not enable billing or paid services just to make a setup
   error go away.
5. If this is a newly recreated project rather than the original, pause before
   continuing: it will have different Auth users and Firestore data. The old
   data does not move just because the project has the same display name.

### B. Confirm Authentication and administrator access

1. In the Firebase Console, open **Build → Authentication**.
2. Open **Sign-in method** and confirm **Email/Password** is enabled for the
   website administrator.
3. Confirm **Anonymous** is enabled only if the Android app uses anonymous
   sign-in. Anonymous users still have a Firebase UID and count as signed in
   for these rules.
4. Open **Users**. Create the intended admin email if it does not exist. Use a
   password managed by the admin; do not save it in this repository.
5. Copy the admin's Firebase Auth **UID**. This is the long identifier shown in
   the Authentication users table; it is not the email.
6. Open **Firestore Database → Data** and open the `users` collection.
   - If the admin document exists, open the document whose ID exactly matches
     the Auth UID and check that `role` is the string `admin`.
   - If it does not exist, select **Start collection** or **Add document**,
     use collection ID `users`, set the document ID to the Auth UID, and add at
     least `role` with string value `admin`. Add `name` and `email` as strings
     if desired.
7. Sign in to the website with the admin's email and password. If login says
   the account is not an admin, check the UID and role document before
   resetting the password.

The admin role is deliberately not settable from the website. Use the Firebase
Console to grant or remove it. Only trusted project administrators should have
permission to make this change.

### C. Confirm Firestore and publish the correct rules

1. In the Firebase Console, open **Build → Firestore Database**. Confirm that
   the database exists in the project `smardrill-2b`.
2. If creating Firestore for the first time, choose the production/locked
   security mode and select the database location carefully. Choose a region
   suitable for the school's users; moving an existing database later may
   require a migration.
3. Open **Rules**. The production rules must include the current match blocks
   for `users`, `reports`, `alerts`, `evacuationLocations`,
   `emergencyContacts`, `campuses`, `activePresence`, `campusRoutes`, and
   `appSettings`.
4. To publish from this computer, make sure the local
   [`firestore.rules`](./firestore.rules) file is the version you intend to
   use, sign in with Firebase CLI (see section 9), then run:

   ```powershell
   firebase deploy --only firestore:rules --project smardrill-2b
   ```

5. Wait for the CLI to report successful deployment. In Firebase Console, open
   **Firestore Database → Rules** and confirm the published rules are the
   expected version and show as published.
6. Do not paste a partial rules fragment over the complete file. Do not add a
   permissive `allow read, write: if true` rule to "fix" permission errors.
   That would expose the database.

Publishing rules and deploying website files are separate actions. Deploying
Hosting does not publish new Firestore rules.

### D. Connect the web app to Firebase

1. In Firebase Console, open **Project settings → General → Your apps**.
2. Select the registered Web app. If no Web app is listed, use **Add app**,
   choose the Web icon, give it a recognizable name such as `Smart Drill Admin`,
   and register it. Firebase Hosting setup/hosting initialization is a
   different step.
3. Find the Firebase SDK configuration. Map the values into the local
   `.env` file using the exact names below:

   | Firebase config property | Local variable |
   | --- | --- |
   | `apiKey` | `VITE_FIREBASE_API_KEY` |
   | `authDomain` | `VITE_FIREBASE_AUTH_DOMAIN` |
   | `projectId` | `VITE_FIREBASE_PROJECT_ID` |
   | `messagingSenderId` | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
   | `appId` | `VITE_FIREBASE_APP_ID` |

4. If this is a new checkout and `.env` does not exist, create it from the
   template:

   ```powershell
   Copy-Item .env.example .env
   ```

5. Open `.env` in VS Code and paste only the matching web app configuration
   values. Do not paste the admin password or a service-account JSON file.
6. Make sure `VITE_FIREBASE_PROJECT_ID` is `smardrill-2b`. Save `.env`.
7. Restart the Vite server after changing `.env`; Vite reads these values when
   it starts. For production, rebuild after any `.env` change.
8. Before sharing or committing, check that `.env` is ignored:

   ```powershell
   git check-ignore -v .env
   ```

   If this folder is not a Git repository yet, run this check after `git init`
   (see the optional GitHub section). It should print a matching `.gitignore`
   rule. If it does not, stop before staging files and fix `.gitignore`.

### E. Run and check the website locally

1. Install the project dependencies:

   ```powershell
   npm install
   ```

2. Start the development server:

   ```powershell
   npm run dev
   ```

3. Open the URL Vite prints in the terminal, normally
   `http://localhost:5173`.
4. Check the login page. Sign in with the admin account from step B.
5. Confirm the dashboard shows live sections for pending reports, active
   alerts, the map, evacuation locations, and emergency contacts.
6. An empty report list is normal before the Android app sends pending reports.
   It does not by itself mean the web app is broken.
7. Confirm the map starts near the configured campus center. Pan or zoom away,
   then press **Return to campus** to verify the reset.
8. In the evacuation editor, test creating a disposable point and area only if
   you are authorized to write to the connected database. Use an obviously
   marked test name, then set it inactive or delete it only through an
   approved admin process. Deleting a location is permanent; see the
   [administrator user manual](./docs/USER_MANUAL.md).
9. Sign out and confirm that a non-admin account cannot stay in the dashboard.

### F. Test the code and Firestore rules

Run the unit tests for confidence counting, campus assignment, presence
freshness, and the standalone legacy MaxFlow calculator:

```powershell
npm test
```

Run the Firestore security rules against the local emulator:

```powershell
firebase emulators:exec --only firestore --project demo-smartdrill "npm run test:rules"
```

The emulator command starts a local Firestore instance, runs tests, and stops
the emulator. It uses `demo-smartdrill`, not `smardrill-2b`, so it does not
change the production database. Do not replace the emulator project ID with
the production ID for routine tests.

Build the production files:

```powershell
npm run build
```

Continue only if tests and build finish successfully. A Vite warning about a
large JavaScript bundle is not the same as a failed build; review it separately
if optimizing performance later.

### G. Connect and test the Android app

The Android app is maintained separately. Before testing:

1. In Android Studio, find the app's Android package/application ID in the
   Gradle configuration. Do not guess it.
2. In Firebase Console, open **Project settings → General → Your apps**. If
   the Android app is not registered, use **Add app → Android**, enter the
   exact package/application ID, and follow the console steps.
3. Download the generated `google-services.json` and follow Android Studio's
   Firebase setup instructions to place it in the Android app module. It must
   come from `smardrill-2b`; do not reuse a file from another Firebase project.
   The exact module path depends on the Android project structure.
4. Ask the Android developer/Gemini to confirm the app uses Firebase project
   `smardrill-2b`, not a test project or the old misspelled project ID.
5. Keep the report schema and alert schema in section 6 unchanged unless both
   app and website are updated together.
6. Use a regular or anonymous Android user for a test SOS, not the admin
   account.
7. Send a test report from a device/emulator where location permission is
   granted. The report must use the device's actual latitude/longitude, be
   `pending`, and have the correct `userId`.
8. Confirm the pending report appears on the website and its red marker is near
   the actual report location.
9. Approve a test report only when safe to create a real active alert. Confirm
   the report changes to `approved`, an active alert appears, and the alert is
   visible to the Android app. End the test alert when finished.
10. Test a rejection separately if safe; rejected reports should not create an
   alert.
11. For evacuation sync, create or edit an authorized test location on the
   website and confirm the Android app receives the active point/polygon. Set
   it inactive and confirm the Android app stops displaying it.

The Android app must not treat the fixed campus center as the SOS location.
The campus center is for initial map position and return-to-campus behavior
only.

### H. Deploy a release

First deploy rules if they changed:

```powershell
firebase deploy --only firestore:rules --project smardrill-2b
```

Then build and deploy Hosting:

```powershell
npm run deploy
```

`npm run deploy` builds `dist/` and deploys **Hosting only**. It does not deploy
Firestore rules. If the Firebase CLI asks to log in, follow its browser sign-in
flow with an account that has access to `smardrill-2b`. If it reports the wrong
project, stop and check `.firebaserc` and the explicit project ID before
deploying.

After deployment:

1. Copy the Hosting URL printed by Firebase CLI.
2. Open it in a private/incognito browser window to avoid a stale local session.
3. Sign in and verify the admin check succeeds.
4. Verify the map, live listeners, report approval, alert ending, and location
   editor against the production project only when it is safe to do so.
5. Check browser developer tools and Firebase Console for permission or
   configuration errors.
6. Save the deployed URL somewhere the team can find it. Never put passwords
   in this README.

If the first Hosting setup is incomplete, use the Firebase CLI's Hosting
initialization flow for the existing project. Keep the public directory set to
`dist` and configure the app as a single-page application so the rewrite in
`firebase.json` is retained. Review any proposed file changes before accepting
them.

### I. Optional: share the project through a private GitHub repository

This workspace did not have a Git repository configured at the time this guide
was written. If the team later chooses GitHub collaboration:

1. Create a **Private** repository in GitHub. Do not upload `.env` or
   service-account keys.
2. In the local project terminal, initialize Git if needed and inspect status:

   ```powershell
   git init
   git status --short
   ```

3. Confirm `.env` is ignored before staging:

   ```powershell
   git check-ignore -v .env
   ```

4. Stage project files, then inspect exactly what would be committed:

   ```powershell
   git add .
   git diff --cached --name-only
   ```

   Stop if `.env`, private keys, passwords, or other local secrets appear in the
   staged list. Unstage the secret before committing; do not push it.
5. Create the first commit and add the private GitHub repository URL as `origin`
   using the setup steps GitHub displays. Push the chosen branch.
6. In GitHub repository **Settings → Collaborators** (wording may change),
   invite the friend using their GitHub account. Give only the access needed
   for their contribution.
7. Each contributor copies `.env.example` to their own untracked `.env` and
   gets Firebase access/configuration through an authorized project owner.
   Private GitHub does not make secrets safe to commit; every collaborator with
   repository access can read committed files.

## 12. Troubleshooting guide

### “Missing or insufficient permissions”

Check these in order:

1. The signed-in user is authenticated.
2. The Firebase web app's `projectId` is `smardrill-2b`.
3. For the admin dashboard, the signed-in Auth UID has a matching
   `users/{uid}` document whose `role` is exactly the string `admin`.
4. For evacuation locations, the production Firestore rules include the
   `evacuationLocations` match block and have actually been published.
5. For Android alert reads, the app queries alerts with `active == true`.
6. Do not solve this by opening all reads and writes to the public.

### “This account does not have admin access”

The account may be valid but missing its admin profile:

1. In Authentication, copy the UID for the account used to sign in.
2. In Firestore, open `users` and find the document with exactly that UID.
3. Check `role` is a string with value `admin` (not `Admin`, `true`, or the
   email address).
4. Refresh the website and sign in again.

### “Project not found or deleted”

This usually means the project ID is misspelled or the Google account cannot
access that project. The configured ID is `smardrill-2b`. Check the Firebase
Console project selector, `.firebaserc`, and `VITE_FIREBASE_PROJECT_ID`. Do not
create a second project just to make a typo disappear.

### Login rejects the email or password

- Confirm Email/Password is enabled in Authentication.
- Confirm the account exists under Authentication → Users.
- Use the exact email and current password.
- If necessary, use Firebase Console to reset the account password.
- If the page says the account is not an admin, follow the previous UID/role
  check; changing the password will not grant the admin role.

### The dashboard is empty

No pending reports or active alerts is a valid state. If Android should have
sent data, check:

- The Android app and website use the same project ID.
- A report document exists in `reports` and has `status: "pending"`.
- `type`, `userId`, `lat`, and `lng` have the expected values and types.
- The app is authenticated and Firebase rules allow the operation.
- The alert has `active: true`; ended alerts are intentionally not shown as
  active.

### The evacuation editor cannot load or save

- Confirm the admin is still signed in.
- Confirm `users/{adminUid}.role` is `admin`.
- Confirm the latest local rules were deployed or published in the correct
  Firebase project.
- A point needs numeric `lat` and `lng`.
- An area needs at least three boundary points. The UI stores a list of maps,
  each containing numeric `lat` and `lng`.
- Saving requires `updatedAt` to be a server timestamp and `updatedBy` to be
  the signed-in admin UID; the website sets these fields.
- Check the browser console for the complete Firestore error, but do not paste
  passwords or private credentials into bug reports.

### The website map is centered at an old point

- Check `campusMap.center` in `src/config.js`; the current value is
  `[7.313721, 125.670175]`.
- Reload the local development page after saving code changes.
- For Hosting, run `npm run build` and `npm run deploy` again.
- The Android app has its own map implementation. Updating this website does
  not automatically update Android; update the Android app separately.

### `.env` changes do not appear

Vite reads `.env` when it starts or builds. Stop and restart `npm run dev`
after a local change. For Hosting, rebuild and redeploy. Confirm the variables
start with `VITE_` and are in the project root.

### Firebase CLI login or deploy fails

- Run `firebase login` and complete the browser prompt.
- Run `firebase projects:list` and confirm the signed-in account can see
  `smardrill-2b`.
- Pass `--project smardrill-2b` when deploying rules.
- Hosting deployment uses the default project in `.firebaserc`; inspect it
  before running `npm run deploy`.
- Ask the project owner to grant the Firebase CLI account the appropriate
  project access if it cannot see the project.

## 13. Current state and release notes

- The web application is implemented in this workspace and targets Firebase
  project `smardrill-2b`.
- The website supports report review, alerts, campus and evacuation-location
  administration, emergency contacts, branding, and admin-only live-presence
  aggregation by campus and zone. Route-capacity setup is not part of the
  current admin workflow; any existing `campusRoutes` documents are retained.
- Firestore rules and an earlier website build were deployed on December 2,
  2026. The subsequent dashboard layout refinements in this workspace have not
  yet been published to Hosting.
- The Android application is a separate project. Its presence heartbeat,
  location, and alert behavior must be implemented and tested there; changes to
  this website do not update Android code.
- Live-presence counts include only recent, opt-in location shares and may not
  include everyone on campus. Confirm actions using official emergency
  procedures and emergency contacts.
- Latest local verification: 8 unit tests passed, 18 Firestore rules tests
  passed against the emulator, and the production build succeeded. Passing
  local tests does not certify evacuation plans or guarantee deployment state.

## Safety and project notes

- Do not commit `.env`, passwords, or Firebase service-account private keys.
- Firebase Web config is client-side configuration, not a way to authorize
  admin actions. The Firestore rules and the admin role document control
  access.
- Do not grant the admin role from client-side code.
- Do not test normal SOS reports using the administrator account.
- Emergency contacts and evacuation instructions should be checked with the
  school/local authorities before real-world use. This is a school project,
  not a substitute for official emergency guidance.
- Do not treat live-presence counts or map markers as a complete attendance
  count or a certified evacuation plan.
