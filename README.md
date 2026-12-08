# Dhun — Your Music, Your Dhun ID

A personal music app with a **Glassmorphism** UI and a Spotify-like experience.
Songs stream from YouTube **without ads**. There are no usernames and no
passwords — you log in with a **unique 10-digit code number**.

## How it works

- **Code login only.** Enter your 10-digit code on the keypad screen. Nothing
  else to remember, no "forgot password".
- **One code = one device.** Logging in on a second device automatically logs
  out the first one (the newest login always wins).
- **Admin account.** The admin code unlocks an **Admin Panel** inside the app
  (Profile → Admin Panel) where the owner can:
  - create new codes for people they want to add,
  - see which code is logged in on which device,
  - revoke a code, log out a device, or delete a code.
  - Creating or deleting a code additionally asks for the **admin password**
    (checked in the app in trial mode, and on the server once the backend is
    connected).
- **Restrict login to other devices.** A Profile toggle (ON by default).
  While ON and the account is logged in on a device, the same Dhun ID cannot
  be used to log in anywhere else — the other device is refused. Turning it
  OFF on the current device allows switching devices (the normal
  one-device-at-a-time rule then applies).
- **Settings & data stay saved.** Name, Data Saver and Restrict choices,
  liked songs, playlists, recently played, listening time and taste are kept
  per Dhun ID — on the device, and on the account itself once the backend is
  connected (synced to the `UserData` sheet tab), so they survive logout,
  re-login and a change of phone.
- **Library.** Liked songs, your own playlists, recently played — saved per code.
- **Player.** Full player with queue, related songs (autoplay), shuffle,
  repeat, seek and volume — plus phone lock-screen controls.

## Trial / demo mode (default)

Out of the box the app runs in demo mode — codes are stored on the device
itself so the complete flow can be tested instantly:

| Role  | Code       |
| ----- | ---------- |
| Admin | 9588293680 |
| User  | 9000000002 |

Demo Dhun IDs are visible in the source and stored per-device. Do not share
real access until the backend below is connected.

## Going real: connect the free backend (2 minutes)

1. Create a Google Sheet with a tab named `Codes` and the header row:
   `code | name | role | active | sessionId | device | createdAt | lastLogin`
2. Add your admin row, e.g. `9588293680 | Your Name | admin | TRUE | | | |`
3. In the sheet: **Extensions → Apps Script**, paste `backend/Code.gs`, Save.
4. **Deploy → New deployment → Web app** (Execute as: Me, Access: Anyone),
   copy the Web App URL.
5. In Dhun: **Profile → Backend Connection**, paste the URL, Save.

From then on, codes and the one-device rule are enforced by the server for
all devices. Hosting (this repo / GitHub Pages) and the backend are both free.

## Tech

- Plain HTML/CSS/JS — no build step. Hosted as a static site (GitHub Pages).
- Music search & streams via public [Piped](https://github.com/TeamPiped/Piped)
  instances with automatic failover (no API key).
- PWA: installable on Android and iOS ("Add to Home Screen").

*Personal project. Not affiliated with Spotify or YouTube.*
