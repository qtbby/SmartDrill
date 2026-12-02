# Smart Drill Admin Website: Hands-on User Manual

This manual explains how an authorized administrator uses the Smart Drill
dashboard. It covers the current website screens and workflows; it is not an
emergency-response policy or a replacement for instructions from school
officials.

This is a hands-on guide: button names below are the labels shown in the
website. Follow the **Click** steps in order. Each step says what the control
is for and what should happen after you use it.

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

### What the header controls do

| Click this | It is for | What happens |
| --- | --- | --- |
| **Dashboard** | Return to report review and live response information. | The emergency overview page opens. |
| **Campuses** | Manage campus records, locations, and routes. | The campus management page opens. |
| The logo image | Change the organization logo. | The logo settings panel opens or closes. |
| **Settings** | Open account and campus shortcuts. | A small menu appears below the button. |
| **Manage campuses** in Settings | Open campus administration from the menu. | The campus management page opens and the menu closes. |
| **Log out** in Settings | End your admin session. | Firebase signs out and the login screen appears. |

## 3. Dashboard overview

The dashboard is organized into these sections:

1. **Emergency overview** and the **View campus** selector.
2. Summary cards for pending reports, active alerts, and likely-true reports.
3. Pending reports beside active alerts.
4. Live location shares by zone.
5. Reviewed SOS history.
6. The live incident map.
7. Campus evacuation-location list and emergency contacts.

The content updates from Firestore listeners while the page is open. A panel
with no records may be in a normal empty state; it does not automatically mean
the website is broken.

### First dashboard clicks

| Click or section | What it is for | What you should see |
| --- | --- | --- |
| **View campus** | Choose which campus data to review. | Report counts, history, live location shares, locations, and map change to the chosen campus. |
| **All campuses** in the selector | See the active campus network together. | The map fits the active campuses and the dashboard combines their records. |
| **Pending reports** | Find distress reports waiting for a decision. | A report list, or **All clear** when there are none. |
| **Active alerts** | Check currently published alerts. | Active alert cards, or **No active alerts** when none are active. |
| **People sharing location by zone** | See recent opt-in presence grouped by campus and zone. | Live zone counts, or **No fresh location shares** if no recent heartbeats are available. |
| **Reviewed SOS history** | See decisions already made. | Approved/rejected records for the selected campus, or an empty state. |
| **Live incident map** | See reports, alerts, locations, and aggregated presence on a map. | Map markers and a legend; pan and zoom controls are available. |
| **Emergency contacts** | Call or correct a hotline number. | Contact cards with phone links and **Edit number** buttons. |

### Choose the campus to view

Use **View campus** near the top of the dashboard:

- **All campuses** combines records and presence from active campuses. The map
  fits the active campus network.
- A named campus filters the reports, alerts, reviewed history, presence, and
  locations to that campus. The map centers on that campus.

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

### Read a report card

1. Find the report under **Pending reports**.
2. Read the emergency type and the reported time.
3. Check the coordinates and the different-user count before deciding.
4. If **Assign campus** is shown, open its dropdown and click the correct
   campus. This saves the campus assignment for that report.
5. Use the map to compare the report position with other visible data. Do not
   treat a nearby report or the **Likely TRUE** label as independent
   verification.

### Reject a report

1. Finish checking the report information and campus.
2. Click **Reject** on that report card. This marks the report as rejected;
   it does not create an alert.
3. Wait for the save to finish. The report leaves the pending queue and
   appears in **Reviewed SOS history** with a rejected status.

### Approve a report and publish an alert

1. Click **Approve & alert** on the report card. A review dialog opens.
2. Check the recent location shares grouped by zone, if available. The list
   updates as new shares arrive and may change as people move.
3. Read the **Alert evacuation instructions** text area. This is the text that
   will be included in the alert. Put each instruction on a separate line.
4. Use the live counts only as a response aid. They include users who shared
   their location within the last 10 minutes, not everyone on campus. Follow
   emergency procedures and coordinate assistance by radio.
5. Click **Approve & publish alert** only when you are ready to approve the
   report and create an active alert. Both changes are saved together.
6. Click **Cancel** if you are not ready. The report remains pending and no
   alert is published.

Live location counts can be incomplete or delayed. Report approval does not
depend on location shares or route-capacity settings.

Approving changes the report status to `approved`, records the reviewing
administrator and time, and creates an active alert. The alert message is
generated by the website; the editable content in this workflow is the
instruction list.

## 5. Active alerts

Active alerts appear in the **Active alerts** panel and on the map.

- Click or read an alert card to check its emergency type, message,
  coordinates, and instructions.
- Click **End alert** when authorized to end it. The alert becomes inactive
  and disappears from the active-alert panel; its source report and review
  history remain.
- Ended alerts are no longer shown in the active-alert panel and are not
  readable by ordinary users through the active-alert query.

The current dashboard does not provide an edit workflow for an already
published alert. Review instructions carefully in the approval preview before
publishing.

## 6. Live map and shared locations

### Map controls and symbols

- Drag the map to pan around the campus.
- Click **+** to zoom in or **-** to zoom out.
- Click **Return to campus** to restore the selected campus center, or refit
  all campuses when **All campuses** is selected.
- Read the legend to identify pending reports, active alerts, evacuation
  locations, and shared live locations.
- OpenStreetMap attribution is shown on the map and must remain visible.

The map uses the report, alert, location, and presence data currently allowed
by Firestore rules. A missing marker can mean that the record is filtered by
campus, inactive, stale, or unavailable; check the associated list and any
panel error message.

### People sharing location by zone

The live-presence panel groups recent heartbeats by campus and zone, sorts
zones by the number of people sharing, and shows a count. The map displays an
aggregated marker for each zone; the dashboard does not show a list of student
names or provide a location-history feature.

To check density, first use **View campus** to select the campus you want. Then
read the count beside **People sharing location by zone** and the zone rows
below it. Clicking a zone row is not a student profile; it identifies the
zone, campus, and number of recent shares.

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
- The user has opted in and the heartbeat is being refreshed.

Presence documents are private: each user may write only their own record and
only admins may read the precise records. The website ignores stale records.

These counts are for situational awareness, not a census or evacuation
instruction. They include only users who opted in and shared a recent
location. Confirm response actions with staff and established emergency
procedures; the website does not infer routes or route capacity.

## 8. Reviewed SOS history, export, and deletion

**Reviewed SOS history** lists reports that have been approved or rejected.
The campus selector also filters this history.

### Download a CSV

1. Select the desired campus or **All campuses**.
2. Click **Download CSV** in the history heading. It downloads the history
   currently visible on screen.
3. Choose a safe location on your device if the browser asks where to save it.

The export contains the history visible in the current campus view. It is a
local copy, not a Firestore backup.

### Permanently delete reviewed logs

Deletion cannot be undone. Export the history first if it may be needed later.

1. To remove one item, click **Delete log** on its row. To remove every
   reviewed item in the selected campus view, click **Delete all logs** in the
   section heading.
2. Read the browser confirmation prompt. Click **OK** to continue or **Cancel**
   to leave the data unchanged.
3. In the **SECOND CONFIRMATION** dialog, read which record(s) will be removed
   and enter the signed-in admin's password.
4. Click **Confirm permanent delete** or **Confirm delete all**. The site
   verifies the password and then deletes the selected record(s).
5. Click **Cancel** in the second dialog if you do not want to delete.

The linked ended alert is deleted with the report. An active linked alert must
be ended first. Deleting all logs applies only to the currently visible
campus-filtered history. Pending reports cannot be deleted from this history
screen.

## 9. Campus and evacuation-location administration

Open **Campuses** in the header, or choose **Settings → Manage campuses**.
This page has a network map, saved campus list, evacuation locations, and the
selected campus's route capacities.

### Add or edit a campus

1. Click **Add campus** in the upper-right of Campus management. The
   **CAMPUS DETAILS** form opens.
2. Click **Campus name** and type the name admins will use in campus
   selectors.
3. Enter a latitude and longitude, or click **Pick center on map** and then
   click the campus center on the network map. The coordinate fields update
   from the point you picked.
4. Click **Add campus** to save. Click **Close** if you want to exit without
   saving.
5. To rename or reposition an existing campus, click its card in **Campuses**,
   then click **Rename / edit**. Change the name or coordinates and click
   **Save campus**.
6. To view that campus's incidents, click **View dashboard** on its card. The
   dashboard opens with that campus selected.

Campus records cannot be hard-deleted from the current interface. The map
center should be accurate because it is used for campus views and nearest
campus assignment.

### Add or edit an evacuation location

First click the intended campus card in **Campuses**. The heading under
**EVACUATION LOCATIONS** changes to that campus name. The **Add point** and
**Add area** buttons apply to the selected campus.

For a point:

1. Click **Add point**. The **Add evacuation point** form appears.
2. Click **Name** and enter a short recognizable label. Click the
   **Instructions or description** box and enter any useful details.
3. Enter **Latitude** and **Longitude**, or click **Pick point on map** and
   click the point on the map. The coordinate fields fill from the map click.
4. Leave **Available for evacuation** checked if the point is currently
   usable. Uncheck it to save the point as inactive.
5. Click **Add location**. A success message appears and the point is listed
   for that campus.
6. Click **Cancel** to close the form without saving.

For an area:

1. Click **Add area** and enter its name and optional description.
2. Click **Draw boundary on map**. It switches to **Finish drawing** to show
   that map-pick mode is on.
3. Click around the boundary on the map. Each map click adds one corner.
4. Check the point count beside the drawing controls. At least three points
   are required. Click **Undo point** to remove the most recent corner, or
   **Clear boundary** to remove all corners and start again.
5. Click **Finish drawing** to stop adding corners.
6. Check **Available for evacuation** if people can use the area, then click
   **Add location** to save it.

On a saved location card, click **Edit** to open the form with its current
values. Change the fields or geometry and click **Save changes**. Uncheck
**Available for evacuation** to mark a location inactive. Once the one-time
Firestore TTL policy is enabled, inactive locations are automatically removed
after 365 days; Firestore may take up to 24 hours after that time to complete
the deletion. Admins cannot manually delete a location. Checking **Available
for evacuation** again reactivates it and cancels the retention timer.

An **Unassigned existing locations** section may appear for older location
documents without a campus assignment. Choose **Assign here** only when the
selected campus is correct.

## 10. Organization logo

1. Click **Dashboard** in the header if you are on Campus management.
2. Click the logo image at the top-left of the dashboard. The **Organization
   logo** panel opens.
3. Click **Choose a new logo**, select a PNG, JPG/JPEG, WebP, or SVG file up
   to 5 MB, then click **Open** in the file picker.
4. Check the preview to confirm you selected the right image.
5. Click **Update logo**. The button shows the current step while the browser
   optimizes and saves the file. Wait for **Organization logo updated**.
6. Click **Restore default** if you want to go back to
   `/dreamss-logo.png`. Confirm the success message.
7. Click **Close** to close the panel. Click the logo image again to reopen it.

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

1. Scroll down to **Emergency contacts**.
2. Click the displayed phone number to start a call on a device that supports
   telephone links.
3. To change it, click **Edit number** on that contact card. The number field
   appears.
4. Click the number field, replace the text, then click **Save number**. The
   new number is saved to Firestore and shown after the form closes.
5. Click **Cancel** to leave the saved number unchanged.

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

### Live counts do not include everyone

The dashboard counts only people who opted in to location sharing and sent a
valid heartbeat within the last 10 minutes. It cannot count people who are not
sharing or infer their location; use established response procedures and
coordinate assistance directly.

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
- Live-presence counts may be incomplete or delayed and are not an attendance
  count or certified evacuation plan.
- Share live location only with user consent and only during the approved
  emergency workflow. Presence data is restricted to administrators and the
  dashboard does not provide historical tracking.
- Do not share passwords, private keys, or identifiable student information in
  screenshots or public documentation.
