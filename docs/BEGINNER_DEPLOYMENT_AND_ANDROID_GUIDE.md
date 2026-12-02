# Beginner Guide: Connect a Website and Android App to Firebase

This guide explains how to connect a website and a native Android app to the
same Firebase project. It uses a Vite-based website and a Gradle-based Android
project for examples. If your website uses a different framework or your
mobile app uses Flutter, React Native, or another tool, follow that tool's
Firebase setup instructions and adapt the examples.

```text
Website ─────┐
             ├── Firebase Authentication and Cloud Firestore
Android app ─┘
```

Each app has its own Firebase registration and configuration, but both should
use the same Firebase project ID if they need to share users and data. A
successful build only proves that the code compiled; test sign-in and database
access in each app as well.

## What you will set up

1. Select or create a Firebase project.
2. Enable the Firebase products your apps need.
3. Register a web app and an Android app in that project.
4. Configure the website to use the Firebase Web SDK.
5. Configure the Android build to use Firebase Authentication and Firestore.
6. Publish appropriate Firestore security rules.
7. Test both apps against the same project.
8. Optionally deploy the website to Firebase Hosting.

## Before you start

You will need:

- Permission to use the Firebase project. Ask its owner to grant the access
  needed for your role.
- The website source code and, for Android, the Android project source code.
- A Google account and access to <https://console.firebase.google.com/>.
- Node.js and npm if the website is a JavaScript/TypeScript project.
- Android Studio and the Android SDK if the app is a native Android project.
- A test account and a test device or emulator.

Keep the following values handy. Replace each placeholder in this guide with
the value for your own app:

| Placeholder | Where to find it |
| --- | --- |
| `YOUR_FIREBASE_PROJECT_ID` | Firebase Console → Project settings → General |
| `YOUR_ANDROID_APPLICATION_ID` | The Android app module's Gradle `applicationId` |
| `YOUR_WEB_APP_CONFIG` | Firebase Console → Project settings → Your apps → Web app |
| `YOUR_WEBSITE_FOLDER` | The folder containing the website's `package.json` |
| `YOUR_ANDROID_FOLDER` | The folder containing the Android project's Gradle wrapper |
| `YOUR_ANDROID_MODULE` | The Android application module, often named `app` |

Do not literally type placeholder text such as `YOUR_FIREBASE_PROJECT_ID` into
a command or configuration file. Substitute the actual value first.

## 1. Select or create the Firebase project

1. Sign in to <https://console.firebase.google.com/>.
2. Select the Firebase project that should be shared by the website and Android
   app.
3. Open **Project settings → General** and copy the **Project ID**. Use the
   Project ID, not only the display name, when checking configurations.
4. If you have permission to create a new project and no existing project
   should be used, select **Add project** and follow the setup screens.
5. Write down the Project ID. Do not create another project just because you
   cannot find an existing one; first verify the signed-in Google account and
   project access.

Creating a new project does not copy users, database documents, security rules,
or hosting configuration from another project.

## 2. Enable the Firebase products you need

Only enable products your app actually uses.

### Authentication

1. In Firebase Console, open **Build → Authentication** and select **Get
   started** if shown.
2. Open **Sign-in method**.
3. Enable the sign-in methods that the website and Android code are designed
   to use, such as Email/Password or Anonymous.
4. Do not assume that enabling a sign-in method implements it in the app. The
   app must also contain the corresponding sign-in code.
5. Create or invite test users using the process appropriate for the app.

### Cloud Firestore

1. Open **Build → Firestore Database** and select **Create database** if
   needed.
2. Select a database location carefully. Changing it later can require
   migration.
3. Choose a secure starting mode and publish rules written for your app before
   relying on the database.
4. Decide which collections and fields the website and Android app will share.
   Both apps must agree on collection names, document IDs, field names, data
   types, and user identity.

Firestore rules are the database access controls. Do not use public read/write
rules to get past a permissions error. A Firebase client configuration is not
a replacement for security rules.

## 3. Register both apps in the same project

### Register the website

1. In Firebase Console, open **Project settings → General → Your apps**.
2. If a Web app is not listed, choose **Add app**, select the Web icon (`</>`),
   enter a label, and register it.
3. Open the Web app's SDK configuration and copy the configuration values.
   This website uses `apiKey`, `authDomain`, `projectId`,
   `messagingSenderId`, and `appId`.
4. Confirm the `projectId` matches `YOUR_FIREBASE_PROJECT_ID`.

### Register the Android app

1. Open the Android project in Android Studio.
2. Find the Android app module's Gradle file, usually
   `app/build.gradle` or `app/build.gradle.kts`.
3. Copy the exact `applicationId`. Do not guess it from the folder name or
   app label.
4. In Firebase Console, open **Project settings → General → Your apps**.
5. If the Android app is not listed, select **Add app → Android** and enter
   the exact `applicationId`.
6. Download the generated `google-services.json`.
7. Put the file in the Android application module, usually
   `YOUR_ANDROID_MODULE/google-services.json`. Do not place duplicate copies
   in different folders unless the project setup explicitly requires them.

The website's Web app registration and the Android registration are separate,
even though they belong to the same Firebase project.

## 4. Connect the website

These steps use Vite as an example. Other frameworks may use different
environment-variable names or configuration files. Follow the conventions in
your website project.

### Add the web configuration

1. In the website project folder, check for `.env.example`.
2. If it exists and `.env` does not, create `.env` from the example.

   **Windows PowerShell:**

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   ```

   **macOS/Linux terminal:**

   ```sh
   test -f .env || cp .env.example .env
   ```

3. Open `.env` in your editor and fill in the values copied from the Web app
   configuration. A Vite project might use:

   ```dotenv
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   ```

4. Confirm that `VITE_FIREBASE_PROJECT_ID` is the project ID you wrote down.
5. Save the file. Restart the development server after changing environment
   variables.

Do not place passwords, service-account private keys, or other server
credentials in a browser app's environment file. Web app configuration is
client-side configuration; access must be protected by Authentication and
Firestore security rules. Keep local `.env` files out of public repositories.

### Install and run the website

Open a terminal in the website folder. To check the current folder:

```powershell
Get-Location
```

For a JavaScript/TypeScript project using npm, install dependencies and start
the development server:

```sh
npm install
npm run dev
```

The exact run command depends on the project. If `npm run dev` is unavailable,
run `npm run` to list the scripts in `package.json`, then use the documented
development script.

Open the local URL printed by the command. Test sign-in and a database action
that your app implements. Check the browser console and Firebase Console for
errors. An empty database or missing screen can be normal if the app does not
yet create or display those records.

Before deploying, run the checks provided by the project. Common examples are:

```sh
npm test
npm run build
```

Some projects do not define one or both scripts. Use the commands listed in
that project's `package.json`.

### Initialize Firebase in a Vite website

If the website does not already initialize Firebase, install the Firebase Web
SDK in the website folder if it is not already listed in `package.json`:

```sh
npm install firebase
```

For a Vite project, a basic initialization module can look like this. Adapt
the file path and framework-specific environment variable syntax to your app:

```js
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
```

The admin website does not need Firebase Storage for logo changes. It converts
the selected image to a compact WebP and stores the branding value in
Firestore; do not enable paid Storage billing just for the website logo.

Do not create a second Firebase app instance if the project already has a
shared initialization module.

## 5. Set up Firebase Authentication and administrator access

The exact user roles depend on the app. If the website is an administrator
dashboard:

1. Create an administrator account using the sign-in method the website
   supports.
2. Find the account's Firebase Authentication UID in the Authentication
   users list.
3. If the app uses a Firestore role document, create or update the profile
   document at the path and with the fields expected by the app. A common
   pattern is `users/{uid}` with a `role` field, but your app may use another
   design.
4. Make sure only a trusted administrator can assign administrator roles.
   Never let ordinary users set their own role through an unprotected client
   write.
5. Use a separate test account for ordinary-user behavior.

Creating an Authentication user alone does not grant administrator access.
The website and its Firestore rules must agree on how administrator privileges
are assigned and checked.

## 6. Publish Firestore security rules

Use the rules written for your application. They should allow the required
operations for signed-in users and trusted administrators, and deny everything
else. Do not copy rules from an unrelated app.

If the project already has a Firebase CLI configuration and a `firestore.rules`
file, open a terminal in the project folder and check the Firebase CLI:

```sh
firebase --version
```

If it is not installed and Node.js/npm are available, install it:

```sh
npm install -g firebase-tools
```

Then sign in, confirm you have access to the project, and publish the rules:

```sh
firebase login
firebase projects:list
firebase deploy --only firestore:rules --project YOUR_FIREBASE_PROJECT_ID
```

Replace `YOUR_FIREBASE_PROJECT_ID` with the actual Project ID. Continue only
if the listed project is the intended one and deployment reports success.
Publishing rules is separate from deploying a website.

If the project does not have a rules file or CLI configuration, pause and ask
the project owner or developer what rules and deployment workflow should be
used. Do not initialize a new Firebase configuration over an existing one
without reviewing its current files.

## 7. Configure and build the Android app

This section is for a native Android project built with Gradle. Flutter,
React Native, Unity, and other mobile frameworks have different Firebase
setup steps.

### Add Android Firebase libraries

First inspect the Android app module's Gradle files and dependencies. If the
Google Services plugin, Firebase Authentication, and Firestore are already
configured, do not add them a second time.

For a standard Android project, Android Studio's Firebase Assistant may help:

1. Choose **Tools → Firebase** in Android Studio. Menu names can vary by
   Android Studio version.
2. In the Assistant, choose Authentication and the sign-in method used by the
   app, then choose **Connect to Firebase**.
3. Select the existing Firebase project and choose the action to add Firebase
   Authentication to the Android app.
4. Choose Cloud Firestore in the Assistant and add its SDK to the app.
5. Review the Gradle changes and wait for sync to finish.

The Assistant adds build configuration; it does not necessarily create the
app's sign-in screen, Firestore queries, or business features.

If you must configure Gradle manually, follow the current official Android
setup instructions at <https://firebase.google.com/docs/android/setup>:

1. Declare the current `com.google.gms.google-services` plugin version in the
   top-level Gradle configuration and apply the plugin in the Android app
   module. Follow the Gradle syntax already used by the project.
2. In the app module's dependencies, add the current Firebase BoM and the
   libraries the app needs. For Authentication and Firestore, the dependency
   entries are:

   ```kotlin
   implementation(platform("com.google.firebase:firebase-bom:<current-bom-version>"))
   implementation("com.google.firebase:firebase-auth")
   implementation("com.google.firebase:firebase-firestore")
   ```

   Replace the placeholder with the current BoM version from the official
   instructions. If the project uses Groovy Gradle files or a version catalog,
   use its existing syntax. Do not add a separate version to each Firebase
   library managed by the BoM.
3. Choose **File → Sync Project with Gradle Files** and resolve sync errors
   before building.

### Run Android terminal checks

Run Gradle commands from the Android project root, which contains the Gradle
wrapper. Do not run these commands from the website folder.

In Android Studio, open **View → Tool Windows → Terminal**. To use a separate
terminal, change to your Android project folder first.

**Windows PowerShell:**

```powershell
Set-Location "C:\path\to\your\AndroidProject"
Get-Location
Test-Path .\gradlew.bat
```

**macOS/Linux:**

```sh
cd "/path/to/your/AndroidProject"
pwd
test -f ./gradlew
```

Replace the example path with the actual Android project folder. The wrapper
check should succeed. If the wrapper is missing, use Android Studio's Gradle
controls or ask the Android developer how this project is built; do not
download or generate a wrapper as a guess.

List Gradle modules to find the app module name:

**Windows PowerShell:**

```powershell
.\gradlew.bat projects
```

**macOS/Linux:**

```sh
./gradlew projects
```

The Android application module is often named `app`. Confirm that
`google-services.json` is in that module. For an `app` module:

**Windows PowerShell:**

```powershell
Test-Path .\app\google-services.json
(Get-Content .\app\google-services.json -Raw | ConvertFrom-Json).project_info.project_id
```

**macOS/Linux (requires Node.js):**

```sh
node -p "require('./app/google-services.json').project_info.project_id"
```

The project ID output must match the one used by the website. Do not print or
share the entire JSON file. If the module has another name, replace `app` in
the paths.

Build the debug version. Replace `app` if your module has another name:

**Windows PowerShell:**

```powershell
.\gradlew.bat :app:assembleDebug
```

**macOS/Linux:**

```sh
./gradlew :app:assembleDebug
```

Wait for `BUILD SUCCESSFUL`. This verifies compilation, not Firebase
connectivity.

To install the debug build on a connected emulator or test phone:

**Windows PowerShell:**

```powershell
.\gradlew.bat :app:installDebug
```

**macOS/Linux:**

```sh
./gradlew :app:installDebug
```

Alternatively, start an emulator in Android Studio's Device Manager and use
the green **Run** triangle.

### Use Firebase in Android code

The app's code must initialize and call the Firebase SDKs. In a Kotlin app,
the service instances commonly look like:

```kotlin
val auth = com.google.firebase.auth.FirebaseAuth.getInstance()
val db = com.google.firebase.firestore.FirebaseFirestore.getInstance()
```

Use the appropriate imports and existing dependency-injection or app
architecture patterns. The app must sign in before making Firestore requests
that require authentication. It must also implement the actual reads and
writes needed by its screens; adding dependencies does not implement these
features automatically.

## 8. Agree on data and access rules

Before either app sends data, document a shared data contract. For each
collection or table, agree on:

- Collection and document names.
- Required and optional fields.
- Field data types, such as string, number, boolean, list, map, or timestamp.
- Which app creates, reads, updates, or deletes each record.
- How a signed-in user is identified. For Firebase Authentication, this is
  usually the user's UID.
- Which operations require an administrator role.

Implement corresponding Firestore rules and make both apps follow the same
contract. For example, if one app writes a numeric coordinate but the other
expects text, the apps may connect to the same database yet still fail to
exchange usable data.

Do not assume that Firebase automatically synchronizes a screen. Each app
needs code that reads the required documents or listens for changes.

## 9. Deploy the website (optional)

Firebase Hosting is one option for a static or single-page website. The
website must have a valid Firebase Hosting configuration before deployment.
If the project already has `firebase.json`, inspect it before changing it.

1. Open the website folder in a terminal.
2. Check that the local environment file contains the correct web app
   configuration.
3. Build the production website using its documented build command. For many
   npm projects:

   ```sh
   npm run build
   ```

4. Sign in to Firebase CLI if you have not already:

   ```sh
   firebase login
   firebase projects:list
   ```

5. Confirm the intended Firebase project ID. Deploy Hosting:

   ```sh
   firebase deploy --only hosting --project YOUR_FIREBASE_PROJECT_ID
   ```

   Replace the placeholder with the actual Project ID. The Hosting public
   directory in `firebase.json` must match the website build output. For a
   single-page app, preserve the routing rewrite required by the framework.
6. Open the Hosting URL printed by Firebase CLI and test sign-in and the
   website's Firebase features.

Hosting deployment does not necessarily deploy Firestore rules. Deploy rules
separately using the command in Part 6. After hosting the site, check Firebase
Authentication's **Authorized domains** and add the website's domain if
required and approved by the project owner.

## 10. Test both apps end to end

Use test accounts and harmless test data. Do not use real personal or
emergency information for a connection test.

1. Confirm the Project ID in Firebase Console.
2. Confirm the website's configuration uses that Project ID.
3. Confirm the Android `google-services.json` uses the same Project ID.
4. Run the website locally or open its approved Hosting URL. Sign in with a
   test account and check the expected screen.
5. Run the Android app on an emulator or test device and sign in using the
   method implemented by that app.
6. Perform a harmless test write from one app to the agreed Firestore
   collection.
7. Confirm the document appears in Firestore Console and that the other app
   can read or display it, if that feature is implemented.
8. Test an update only if the app supports it and the rules permit it.
9. Check Firestore rules and the app logs if a request is denied.
10. Remove or mark test data according to the project's data policy.

A successful website build, Android build, or Firebase Console registration
alone does not prove that the two apps can exchange data.

## Common problems

### The website says Firebase configuration is missing

- Confirm `.env` is in the website root, not in the Android project.
- Check that variable names match the website's code and build tool. Vite
  client variables commonly start with `VITE_`.
- Restart the local development server after changing `.env`.
- Do not paste the whole configuration into a public issue or chat.

### Android says `google-services.json` is missing or mismatched

- Confirm the file came from the correct Firebase project.
- Confirm it is in the Android application module, usually `app/`.
- Compare its `project_info.project_id` with the website's Project ID.
- Confirm the Firebase Android registration uses the exact Gradle
  `applicationId`.
- Sync Gradle after changing the file.

### Sign-in fails

- Confirm the sign-in provider is enabled in Firebase Authentication.
- Confirm the app uses the same provider and project that you enabled.
- For a hosted website, check the domain under Authentication's
  **Authorized domains**.
- Check the exact error in the app or browser console. Do not share passwords
  or private credentials in screenshots.

### Firestore returns “Missing or insufficient permissions”

- Confirm the user is signed in to the expected Firebase project.
- Check that the security rules allow this user to perform this operation on
  this document.
- If the app uses roles, confirm the signed-in UID and role data match the
  rules' expectations.
- Do not make the database public to hide the error.

### The apps show different or empty data

- Compare the Project IDs, not the Firebase display names.
- Confirm both apps use the same collection, document IDs, field names, and
  data types.
- Confirm the app includes code to read or listen for the data.
- Check Firestore Console for the document and check app logs for query or
  permission errors.

### The Android Gradle command is not recognized or the wrapper is missing

- Make sure the terminal is in the Android project root.
- Use `.\gradlew.bat` on Windows or `./gradlew` on macOS/Linux.
- Confirm the Android project includes its Gradle wrapper. If it does not,
  ask the Android developer how the project is built rather than downloading a
  random wrapper.

### `npm` or `firebase` is not recognized

- Install Node.js LTS and reopen the terminal.
- Check Node.js and npm with `node --version` and `npm --version`.
- If Firebase CLI is missing, install it with `npm install -g firebase-tools`
  and reopen the terminal.

## Security checklist

- [ ] Both apps use the intended Firebase Project ID.
- [ ] The web app and Android app are registered separately in that project.
- [ ] The Android application ID exactly matches its Firebase registration.
- [ ] Authentication providers match the sign-in flows implemented in code.
- [ ] Firestore rules restrict access according to the app's requirements.
- [ ] Administrator privileges can only be assigned by trusted processes.
- [ ] No service-account private keys or passwords are included in client code.
- [ ] Website and Android users can perform only the database actions they
      need.
- [ ] Test data is clearly identified and handled according to the project's
      data policy.

For the official, up-to-date setup details, use the Firebase documentation:

- Android: <https://firebase.google.com/docs/android/setup>
- Web: <https://firebase.google.com/docs/web/setup>
- Authentication: <https://firebase.google.com/docs/auth>
- Cloud Firestore: <https://firebase.google.com/docs/firestore>
- Firebase CLI: <https://firebase.google.com/docs/cli>
- Firebase Hosting: <https://firebase.google.com/docs/hosting>
