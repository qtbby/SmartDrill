# Smart Drill Admin Website User Manual

This manual explains how an authorized administrator uses the Smart Drill
dashboard. It covers the current website screens and workflows; it is not an
emergency-response policy or a replacement for instructions from school
officials.

## Documentation map

- [Project README](../README.md): architecture, source code, Firebase data
  contract, tests, and deployment.
- [Beginner deployment and Android guide](./BEGINNER_DEPLOYMENT_AND_ANDROID_GUIDE.md):
  Firebase setup, Android connection, release, and common technical problems.

## 1. Before using the website

You need:

- An administrator account created in Firebase Authentication using
  Email/Password sign-in.
- An administrator role document at `users/{your Firebase Auth UID}` with
  `role` set to the exact string `admin`.
- A working internet connection and access to the approved Smart Drill
  website.

Only a trusted project administrator can grant the admin role. If you can sign
in but the dashboard says your account is not an administrator, ask the
project owner to check your Auth UID and Firestore role document. Do not share
your password.

The website's operational data is shared through Firestore with the Android
app. The Android app must implement its own reads and writes; changing the
website does not automatically change the Android app.

## 2. Sign in and navigate

1. Open the approved website URL.
2. Enter your admin email and password, then choose **Sign in**.
3. Wait for the site to check the administrator role.
4. Use **Dashboard** to return to the incident dashboard and **Campuses** to
   manage campuses, evacuation locations, and route capacities.
5. The signed-in email appears in the header.
6. Open **Settings** for **Manage campuses** and **Log out**.

Click the organization logo in the dashboard header to open or close its
branding settings. The logo on the sign-in page is displayed but is not an
admin-settings button.

## 3. Dashboard overview

The dashboard is organized into these sections:

1. **Emergency overview** and the **View campus** selector.
2. Summary cards for pending reports, active alerts, and likely-true reports.
3. Pending reports beside active alerts.
4. Active evacuee density beside max-flow throughput.
5. Reviewed SOS history.
6. The live incident map.
7. Campus evacuation-location list and emergency contacts.

The content updates from Firestore listeners while the page is open. A panel
with no records may be in a normal empty state; it does not automatically mean
the website is broken.

### Choose the campus to view

Use **View campus** near the top of the dashboard:

- **All campuses** combines records and presence from active campuses. The map
  fits the active campus network.
- A named campus filters the reports, alerts, reviewed history, presence,
  locations, and flow summary to that campus. The map centers on that campus.

Reports without a campus ID may be assigned to the nearest active campus by
their coordinates. Older records that cannot be assigned automatically can
show an **Assign campus** selector. Choose the correct campus to save the
assignment.

### Summary cards

- **Pending reports** counts reports waiting for a decision.
- **Active alerts** counts alerts still marked active.
- **Likely true** counts reports that meet the configured corroboration
  threshold. The current defaults are five distinct reporters of the same
  emergency type within 500 metres and five minutes.

The confidence indicator is a review aid, not proof that an incident is true.
Multiple reports from one Firebase UID count as one reporter.

## 4. Review distress reports

Pending reports appear under **Pending reports**. A report card can show its
type, time, coordinates, corroboration count, and campus.

### Reject a report

1. Check the report information and campus assignment.
2. Choose **Reject**.
3. The report moves out of the pending queue and appears in **Reviewed SOS
   history** with a rejected status.
4. Rejection does not create an alert.

### Approve a report and publish an alert

1. Choose **Approve & alert** on the report.
2. Review the planning estimate and any warnings in the preview.
3. Edit the alert evacuation instructions in the text area. Put each
   instruction on its own line.
4. Choose **Auto-balance guidance** only when it is enabled and its route and
   presence data have been verified. This replaces the text with generated
   draft instructions; review and edit them before publishing.
5. Choose **Approve & publish alert** to approve the report and create an
   active alert together.

The preview displays current live estimates and can become outdated as people
move. If there are no fresh location shares or no complete route network, the
site cannot generate balanced guidance. You can still enter approved
instructions, but follow school and local emergency-service direction.

Approving changes the report status to `approved`, records the reviewing
administrator and time, and creates an active alert. The alert message is
generated by the website; the editable content in this workflow is the
instruction list.

## 5. Active alerts

Active alerts appear in the **Active alerts** panel and on the map.

- Review the emergency type, message, coordinates, and instructions.
- Choose **End alert** when authorized to end it. Ending changes the alert to
  inactive; it does not delete the report or review history.
- Ended alerts are no longer shown in the active-alert panel and are not
  readable by ordinary users through the active-alert query.

The current dashboard does not provide an edit workflow for an already
published alert. Review instructions carefully in the approval preview before
publishing.

## 6. Live map and evacuee density

### Map controls and symbols

- Drag the map to pan and use the plus/minus controls to zoom.
- Choose **Return to campus** to restore the current campus center or the
  all-campus view.
- The legend identifies pending reports, active alerts, evacuation locations,
  and active evacuee density.
- OpenStreetMap attribution is shown on the map and must remain visible.

The map uses the report, alert, location, and presence data currently allowed
by Firestore rules. A missing marker can mean that the record is filtered by
campus, inactive, stale, or unavailable; check the associated list and any
panel error message.

### Active evacuee density

The density panel groups fresh heartbeats by campus and zone and shows a count.
The map displays an aggregated marker for a zone; the dashboard does not show
a list of student names or provide a location-history feature.

Only records with a valid `lastSeen` timestamp from the previous 10 minutes
are counted. The Android app must send a heartbeat to `activePresence/{uid}`
while the student has explicitly enabled location sharing during an active
emergency. Sharing should stop when the user disables it or the emergency
mode ends.

**No fresh location shares is a data state, not automatically an error.** If
students are expected to appear, ask the Android developer to verify that:

- The Android app uses the same Firebase project.
- The signed-in user's own UID is the presence document ID and `uid` field.
- `campusId`, latitude, longitude, zone, and server `lastSeen` are valid.
- The zone name is consistent with the route graph.
- The user has opted in and the heartbeat is being refreshed.

Presence documents are private: each user may write only their own record and
only admins may read the precise records. The website ignores stale records.

## 7. Max-flow throughput and route setup

The throughput panel estimates how much current demand can pass through the
configured route network during the selected planning window.

- The default planning window is 10 minutes. Enter a value from 1 to 120
  minutes to change it.
- **Fresh evacuees** is the active presence count in the selected campus view.
- **Route throughput** is a route-capacity estimate for that time window.
- A warning about a bottleneck or unserved demand means the configured graph
  cannot route all estimated demand at the entered capacities.
- **Route setup needed** means no complete route configuration is available.
  Use **Configure routes** to open Campus management.

Do not treat the number as a guarantee of safe evacuation. It depends on
current location shares, correct zone names, route connections, and
field-verified capacity values. Evacuation-area occupancy is unknown and is
never inferred from map area or student enrollment.

For route entry instructions, see [Configure route capacities](#configure-route-capacities).

## 8. Reviewed SOS history, export, and deletion

**Reviewed SOS history** lists reports that have been approved or rejected.
The campus selector also filters this history.

### Download a CSV

1. Select the desired campus or **All campuses**.
2. Choose **Download CSV**.
3. Save the downloaded file to an approved location.

The export contains the history visible in the current campus view. It is a
local copy, not a Firestore backup.

### Permanently delete reviewed logs

Deletion cannot be undone. Export the history first if it may be needed later.

1. Choose **Delete log** for one record or **Delete all logs** for the current
   campus view.
2. Confirm the browser confirmation prompt.
3. Enter the signed-in admin's password in the second confirmation dialog.
4. Choose the final delete button.

The linked ended alert is deleted with the report. An active linked alert must
be ended first. Deleting all logs applies only to the currently visible
campus-filtered history. Pending reports cannot be deleted from this history
screen.

## 9. Campus, evacuation-location, and route administration

Open **Campuses** in the header, or choose **Settings → Manage campuses**.
This page has a network map, saved campus list, evacuation locations, and the
selected campus's route capacities.

### Add or edit a campus

1. Choose **Add campus** to create a campus.
2. Enter its name and latitude/longitude, or choose **Pick center on map** and
   select its center on the map.
3. Choose the save button.
4. To rename or adjust an existing campus, choose it in the list and select
   **Rename / edit**. Save the updated values.
5. Choose **View dashboard** on a campus card to return to the dashboard with
   that campus selected.

Campus records cannot be hard-deleted from the current interface. The map
center should be accurate because it is used for campus views and nearest
campus assignment.

### Add, edit, or remove an evacuation location

Select the campus first. The locations section provides **Add point** and
**Add area**.

For a point:

1. Choose **Add point**.
2. Enter a name and optional instructions/description.
3. Enter latitude and longitude, or choose **Pick point on map** and click
   the intended position.
4. Leave **Available for evacuation** checked if the point is usable.
5. Choose **Add location**.

For an area:

1. Choose **Add area** and enter a name and optional description.
2. Choose **Draw boundary on map**, then click the map to add boundary points.
3. Add at least three points. Use **Undo point** to remove the last point or
   **Clear boundary** to start over.
4. Choose **Finish drawing** when done.
5. Confirm **Available for evacuation** is checked when appropriate, then
   choose **Add location**.

Use **Edit** to change the name, description, coordinates/boundary, or
availability. Uncheck **Available for evacuation** to retire a location while
keeping its record. **Delete** permanently removes the location after a
confirmation prompt; use deletion only when the record should be removed.

An **Unassigned existing locations** section may appear for older location
documents without a campus assignment. Choose **Assign here** only when the
selected campus is correct.

### Configure route capacities

Route configuration is per campus. Select the campus in the campus list, then
use **EVACUATION NETWORK**:

1. Enter a **Route or walkway name**.
2. Set **From zone or junction**. For a route beginning at an occupied zone,
   this must exactly match the Android presence `zone` value.
3. Choose the destination type:
   - **Junction / walkway node**: enter the next junction name. For a chain,
     its name must exactly match the next route's `From` value. Choose whether
     the edge has the same capacity in both directions.
   - **Evacuation location**: choose an active point or area belonging to the
     same campus. Add an active location first if the selector is empty.
4. Enter a field-verified **Capacity (people per minute)**.
5. Choose **Save route**.
6. Use **Edit** to revise an edge. Use **Delete** to remove an edge from the
   graph.

Add connected edges from each source zone through junctions to an evacuation
location. Correct spelling and consistent node names are essential. Do not
guess walkway capacity; confirm values with campus emergency staff.

## 10. Organization logo

1. In the dashboard header, click the organization logo.
2. Choose a PNG, JPG/JPEG, WebP, or SVG image no larger than 5 MB.
3. Review the preview and choose **Update logo**.
4. Wait for image optimization and Firestore save to finish. A success message
   appears when it is saved.
5. Choose **Restore default** to return to the bundled `/dreamss-logo.png`.

The image is converted in the browser to WebP and reduced to a maximum of
250 KB before it is stored in Firestore. The saved logo appears in the
dashboard header, sign-in screen, and browser-tab icon. The website does not
use Firebase Storage for this feature.

Some browsers cache tab icons. If the page logo changes but the tab still
shows the previous icon, hard-refresh the page (for example, **Ctrl+F5**) or
reopen it.

If saving is denied, verify that the latest Firestore rules are published and
that your Auth UID has the admin role. Do not make the branding document
publicly writable.

## 11. Emergency contacts

The **Emergency contacts** section is near the bottom of the dashboard.

- Select a phone number to call it on a device that supports telephone links.
- Choose **Edit number**, enter the updated phone number, then choose **Save
  number**.
- Choose **Cancel** to discard an unsaved change.

The website stores the updated number in Firestore. The display name and
contact category are not editable in this screen. Confirm all numbers with
the responsible school/local agency before relying on them.

## 12. Settings and sign out

Open **Settings** in the header:

- **Manage campuses** switches to the campus administration page.
- **Log out** signs out the current Firebase Authentication account.

Use **Log out** on shared computers. Closing a tab may not sign the account
out.

## 13. Common states and troubleshooting

### “This account does not have admin access”

Check that the UID used to sign in matches the Firestore document ID in
`users/{uid}` and that its `role` value is exactly `admin`.

### “Missing or insufficient permissions”

Confirm the site uses Firebase project `smardrill-2b`, the user is signed in,
and their role document is correct. The project owner must publish the
workspace's current Firestore rules. Hosting deployment and Firestore-rules
deployment are separate. Never loosen rules to allow public writes.

### “No fresh location shares”

This means there is no valid presence heartbeat from the past 10 minutes for
the selected campus view. The Android app may not yet be sending opted-in
heartbeats. Check the Android presence contract; the website cannot create
student heartbeats itself.

### “Route setup needed”

This is a setup message, not a database error. Add a campus route graph and
capacities in Campus management before expecting throughput or auto-balanced
guidance. The app deliberately does not invent routes or capacities.

### A route cannot be saved or auto-guidance is unavailable

Check that the selected campus has active evacuation locations, the source
zone matches presence data, each junction name matches the next edge, and the
capacity is a positive people-per-minute number. Auto-guidance also requires
fresh presence and a complete route to an active evacuation location.

### A point or area cannot be saved

Points require valid latitude and longitude. Areas require at least three
boundary points. Check the selected campus and confirm the current admin role
and Firestore rules.

### Logo or contact save is denied

Check the browser's displayed error, the Firebase project ID, the signed-in
admin role, and that current Firestore rules have been published. Logo changes
use Firestore and do not require Firebase Storage billing.

### The map has no tiles or appears blank

Check the internet connection and reload the page. OpenStreetMap tiles need
network access. Reports and locations may still be listed even when map tiles
cannot load.

## 14. Operational and privacy reminders

- Use the website as an administrative aid and follow school and local
  emergency procedures.
- Confirm reports and instructions using the school's incident-response
  process.
- Verify evacuation-location availability and route capacity with responsible
  officials.
- Max-flow results are estimates, not certified evacuation plans or
  occupancy/safety assessments.
- Share live location only with user consent and only during the approved
  emergency workflow. Presence data is restricted to administrators and the
  dashboard does not provide historical tracking.
- Do not share passwords, private keys, or identifiable student information in
  screenshots or public documentation.
