# aplikasi-react

## Direct FCM push notifications

Set `FIREBASE_CREDENTIALS` to the absolute path of the Firebase service-account JSON on the Laravel server. Keep that key outside the repository and web root; never commit it or put it in the mobile app. `FIREBASE_PROJECT_ID` is optional and defaults to the project ID in that JSON.

Enable the Firebase Cloud Messaging API for the project and grant the service account permission to send FCM messages. Run `php artisan migrate --force` if the `fcm_token` migration has not yet been applied, and keep the Laravel queue worker running for queued push notifications.

