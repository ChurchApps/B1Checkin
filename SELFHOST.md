# Run a local check-in kiosk

B1Checkin can run as a static web kiosk on your network. Provide an existing ChurchApps API with Membership and Attendance on the same base URL, your media host, and the B1App site for the church. A self-host build targets **one B1App site** for guest registration. Only enable QR guest registration for that church. Each address must be reachable from the tablet.

## Build and serve

Use Node 22.18+ and the Yarn version pinned by the project. From this directory run

```sh
yarn install --immutable
export EXPO_PUBLIC_API_ROOT=https://api.yourchurch.example
export EXPO_PUBLIC_CONTENT_ROOT=https://media.yourchurch.example
export EXPO_PUBLIC_APP_ROOT=https://members.yourchurch.example
./scripts/selfhost.sh
PORT=8096 node scripts/serve-selfhost.mjs
```

To display your church’s own privacy policy, export its plain text as `EXPO_PUBLIC_PRIVACY_NOTICE` before building. The default notice explains kiosk storage. Browser guest registration uses a QR code for a guest’s phone, because B1App restricts embedded pages. The native kiosk can open the form directly.

For a separate output directory, use `./scripts/selfhost.sh --output-dir /path/to/kiosk` and set `DIST_DIR=/path/to/kiosk` when launching the server. Serve only a dedicated export directory.

The build embeds these public addresses. Supply no keys or credentials. HTTP is accepted only on loopback for testing. Rebuild and restart after changing any address. The build isolates Metro's cache so the previous kiosk's endpoints cannot carry over. Self-host mode skips application Sentry initialization, Firebase event reporting and Expo update checks. Keep the kiosk on its own trusted web origin.

Point an HTTPS reverse proxy at `127.0.0.1:8096`. Configure your API to accept the kiosk origin. For example, a Caddy site can use

```
kiosk.yourchurch.example {
  reverse_proxy 127.0.0.1:8096
}
```

Use local DNS, trusted certificates and LAN-hosted dependencies if the kiosk must continue during an internet outage. Sign in, choose a service and verify that the login and attendance requests reach the local server. The browser cannot drive the Android printer module. For native builds provide the same variables plus `EXPO_PUBLIC_STAGE=selfhost` during packaging. Configure your own native signing, Firebase services and Expo updates before distributing a native build. Test labels with the actual printer.

## During an API outage

Keep the signed-in tablet open. In **Manned station mode**, open **Arrival list**. Save the last four phone digits for each family. Keep children with their guardians. Entries are waiting requests only. The kiosk cannot authorize check-in, print a pickup code or authorize checkout while disconnected. An interrupted submission may already have reached the server. Check attendance before trying again.

When a list is pending the kiosk probes the public settings endpoint every 30 seconds. Once connected, use **Look up** for each entry, verify the household and existing attendance, then use ordinary check-in. Remove the entry after confirmation. The kiosk never blindly replays a write. Matching digits can belong to different families.

If the station restarts, reconnect and sign in on the same device with the original staff account. Select the church. In staffed mode, **Resume waiting list** next to a service shows the pending count. Choose that service and open the list to see phone suffixes and expiration times. A reload requires online authentication. The kiosk does not keep household names, contact records or pickup permissions for offline use.

Complete the waiting list before signing out. Explicit logout removes that account’s waiting lists for every church on this API and resets the station to self-service. Switching to self-service hides the list. Keep a staffed station under staff supervision and lock its settings with a PIN.

Entries are local to this device, API, staff account, church and service. The kiosk purges entries over two hours old the next time it reads or changes the list. It holds up to 50 entries across services. Browser data uses AES-GCM with a non-exportable IndexedDB key. Native data uses Expo SecureStore. Storage failures leave the family unconfirmed. Keep a paper fallback ready. A signed-in staffed station is required to reopen a list after restart. No directory, child notes or pickup permissions are copied into the list.

## Local browser tests

Build with loopback endpoints targeting a disposable seeded SQLite fixture. Start the server above and run

```sh
API_BASE=http://127.0.0.1:19886 BASE_URL=http://127.0.0.1:8096 yarn test:e2e
```

Set the build's API root and the test API base to the same address. The test suite changes demo data. Its health check rejects ordinary self-host instances.
