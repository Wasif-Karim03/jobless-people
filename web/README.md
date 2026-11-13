# Jobless People for laptops

The same personal packet store and six tabs as the iPhone: Jobs, Applied,
Rejection, Interview, Acceptance and Withdrawn. Jobs contains finalized, fresh, independently
reviewed résumé/cover-letter pairs. Preparation stays in run progress. Outcomes
are recorded by the owner; the website never submits employer applications.

On the always-on Mac, open http://127.0.0.1:8769. The companion starts and
supervises this loopback dashboard after login. Existing Live Tracker shortcuts
also open it. The original Marcellus/Mona Sans fonts, paper texture, brush and
landscape artwork are reused from the iPhone assets, with a laptop master/detail
layout and a responsive narrow layout.

## Another laptop

1. On this Mac, choose **Connect another laptop** and copy the private connection
   code. The dialog also shows the public web address.
2. Open https://your-relay.your-subdomain.workers.dev/web/ on the other laptop.
3. Paste the code. Select **Remember this trusted browser** only on your own
   browser if you want it to reconnect after closing or reloading.

The connection code is a private capability. It is never placed in a URL or
committed. The code is available only through an exact same-origin POST on the
Mac's loopback server. The public URL serves the app shell; it does not publicly
serve the job store, documents or pairing code. Keep the Mac on and logged in;
FileVault cold-boot unlock limits from the mobile runbook still apply.

## Behavior

- Start one durable search, inspect live stages/worker events, pause, resume,
  cancel or retry unfinished work. Pending starts change the button immediately.
- Search/filter finalized packets by company, role or notes; newest dates first.
- Saved website/phone changes share the same Mac store. While open and online,
  both refresh within a few seconds; returning to the web tab/focus or recovering
  a network connection requests an immediate catch-up. The iPhone catches up on
  activation/reconnection. Unsaved drafts remain local until saved.
- Read and download verified named PDFs. Binary size, PDF signature, SHA-256 and
  asset identity are checked before showing a file. Browser PDF support determines
  inline rendering; an open-in-new-tab link and download are also provided.
- Record personal approval for the current document revision, notes and outcomes.
  A submitted application requires explicit confirmation. Historical applied PDF
  versions remain distinct from current readiness.
- Note drafts survive refreshes in sessionStorage. A concurrent phone edit causes
  an explicit version conflict; choose the saved record or rebase your draft.
- A remembered browser stores only a nonextractable Web Crypto key and room in
  IndexedDB. Pairing input is cleared. The gateway session is HttpOnly, Secure,
  SameSite=Strict, room-bound and expires after seven days. Disconnect deletes
  the browser key and cookie. One active web browser is supported; replacement
  stops the older browser's reconnect loop. The phone uses a different room and
  remains connected independently.

## Connection and deployment

`jobs/lib/packets/web-bridge.mjs` is supervised inside the local tracker process,
started with `mobile.mjs serve --port 8769 --web`. Missing remote config leaves
local-only operation available. The normal CLI/tests without `--web` never open
the production browser channel. Explicit personal setup calls `enableWeb()` on
this module: it creates `~/.jobless-people/web-connection.json` with mode0600,
using the existing private relay/door files; it does not rotate phone pairing.

Browser and Mac use Web Crypto HKDF-SHA256/AES-256-GCM with new versioned
key/room labels, random 96-bit nonces and sender-bound authenticated data. Native
phone ChaChaPoly remains unchanged. The relay forwards only opaque envelopes.
A fresh encrypted sync binds mutations to the current store epoch. Every write
uses the same durable packet request handler and version checks as the phone.
The Mac accepts only the fixed packet operation allowlist, never arbitrary
commands or filesystem paths. Replies remain bounded by the existing relay/PDF
limits. The relay still observes room identifiers, connection timing and sizes.

`mac/relay/src/web.js` adds same-origin browser pairing/session routes and static
assets to the existing personal Worker; native gateway headers and health routes
retain their prior enforcement. Browser sessions fail closed unless the protected
production gateway is configured. The shell uses external first-party scripts,
strict CSP, textContent rendering, no external fonts/scripts and no third-party
tracking. Local host/origin/rebinding checks remain in force.

Deploy from the personal isolated Cloudflare configuration using the existing
`wrangler.personal.toml`, whose WEB_ASSETS binding points to this directory. No
Sites registration or separate hosting account is needed for this existing Worker.
Native relay secrets remain Worker secrets, not TOML/static files.

## Checks and references

- `node jobs/tests/run.mjs --only packet-`
- `npm --prefix mac/relay test`
- `python3.13 -m unittest discover -s mac/companion`

Checks use fictional credentials/stores. Live QA reads real finalized packets and
PDFs without changing owner tracking or starting paid job-search runs.

Primary implementation references:
[Web Crypto](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API),
[CryptoKey](https://developer.mozilla.org/en-US/docs/Web/API/CryptoKey),
[ws client](https://github.com/websockets/ws/blob/master/doc/ws.md).
The ws dependency is pinned; assets are copied unchanged from this checkout's
`ios/JoblessPeople/Resources/Fonts` and `Assets.xcassets` source directories.

Browser connections preflight their room-bound session before opening the socket. Expired sessions request pairing again; an offline Mac waits on the relay. Disconnect clears requests and local workspace immediately, with bounded asynchronous logout.
