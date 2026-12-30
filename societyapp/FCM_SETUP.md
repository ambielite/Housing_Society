# Subhanivas Firebase Cloud Messaging setup

The app accepts Firebase client settings through build-time defines, so Firebase API keys and app IDs do not need to be committed to this repository. It registers Firebase Installation IDs (FIDs) with the backend. Create Android and iOS apps in the same Firebase project and configure APNs for the iOS app in Firebase Console.

## Backend

Set one protected backend environment variable from the Firebase service-account JSON downloaded for the project:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: the JSON document as a string, or
- `FIREBASE_SERVICE_ACCOUNT_BASE64`: the base64-encoded JSON document.

Never commit this service-account credential. Apply the database migration with the existing `npm run db:migrate` command. The server then registers mobile FIDs, creates one push-delivery record per notification/device pair, and delivers queued notifications through FCM HTTP v1 using the `fid` target field.

## Android and iOS build defines

Provide these non-secret Firebase app settings when building the Flutter app:

- `FIREBASE_PROJECT_ID`
- `FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_ANDROID_API_KEY`
- `FIREBASE_ANDROID_APP_ID`
- `FIREBASE_IOS_API_KEY`
- `FIREBASE_IOS_APP_ID`
- `FIREBASE_IOS_BUNDLE_ID` (must match the existing iOS bundle identifier)

Example Android build command (replace values with this project’s Firebase settings):

```powershell
flutter build appbundle --release `
  --dart-define=API_BASE_URL=https://your-api-host/api/v1 `
  --dart-define=FIREBASE_PROJECT_ID=your-project-id `
  --dart-define=FIREBASE_MESSAGING_SENDER_ID=your-sender-id `
  --dart-define=FIREBASE_ANDROID_API_KEY=your-android-api-key `
  --dart-define=FIREBASE_ANDROID_APP_ID=your-android-app-id
```

For iOS, include the same project/sender values plus the iOS API key, iOS app ID, and existing bundle ID. Enable Push Notifications for the iOS app and upload an APNs authentication key or certificate to Firebase Console. Device users must allow notifications; the app requests permission after login.

Without these Firebase app defines or backend service-account credentials, the existing in-app notifications and SSE continue to work, but FCM delivery is inactive.
