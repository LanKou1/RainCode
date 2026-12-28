# Mobile notifications

Get push alerts, Live Activities, and home-screen widgets on iOS and Android when agents finish, fail, or need your approval or input.

## Prerequisites

- Sign in to **T3 Connect** on both your phone and host machine (direct/Tailscale connections alone do not deliver background push notifications).
- Enable **Publish agent activity** in **Settings → Sharing & access** on the host.
- Enable **Device Notifications** in **Settings → Notifications** on mobile (Android requires Android 7.0+ and Google Play services).

## Your own iPhone build

An iPhone app you built and signed yourself, without T3 Connect, gets its alerts from the computer it is paired with. Alerts only; Live Activities and the widget still need T3 Connect.

1. In your Apple developer account, create a key with **Apple Push Notifications service (APNs)** turned on and download it. The account must be the one that signed the app.
2. On the computer, save `{"keyId": "...", "privateKey": "..."}` as `apns-auth-key.bin` in the `secrets` folder of the app's data folder. `privateKey` is the full text of the downloaded file.
3. On the phone, turn on **Settings → Notifications → Device Notifications**. A test alert arrives right away.

Alerts arrive while the computer is awake with the app running, and stop when you remove the phone's pairing.

## Live updates and widgets

- **Live progress**: Enable **Live Activity Updates** (iOS), **Agent Live Updates** (Android 16+, check **Live Update Settings** if missing), or **Ongoing Agent Activity** (older Android). Finished results stay visible for up to 15 minutes.
- **Silent live updates (Android 8+)**: Keep **Ongoing agent activity** on and disable **Agent alerts** in Android system notification settings.
- **iOS widget**: Add the **Agent Activity** widget to your Home Screen or Lock Screen (refreshes when you open T3; marks unfinished work stale after 10 minutes).

## Notes

- Ordinary alerts are muted while the mobile app is in the foreground, though viewing a thread on another device does not silence your phone.
- Force-stopping T3 Code in Android system Settings pauses push delivery until you reopen the app.
