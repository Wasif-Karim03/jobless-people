# Laptop web workspace

The owner requested the same mobile workflow (now six tabs, including Withdrawn) on any laptop, from
anywhere. Source and operational instructions are in [web README](../../web/README.md).
This is an extension of the existing local repository and personal Cloudflare
Worker, not a separate hosted Site or another copy of application data.

## Final behavior

The Mac's http://127.0.0.1:8769 dashboard now uses the original painted landscape,
paper, brush and bundled Marcellus/Mona Sans assets. It has a laptop sidebar,
date-grouped master list and selected-job detail with final PDF preview/download,
review caveats, version-bound owner approval, notes and manual outcome controls.
The same Jobs/Applied/Rejection/Interview/Acceptance rules as the phone apply.
Unfinished research or failed document review never appears as a completed Job.

The public app shell is https://your-relay.your-subdomain.workers.dev/web/.
The owner pairs a laptop by copying a private capability from the Mac dashboard's
same-origin-only “Connect another laptop” dialog. A remembered browser reconnects
on reload. No code, seed, gateway secret, cookie, runtime store or document cache
is committed or included in the address. The public shell contains no candidate
profile/packet data.

The new browser room is separate from the phone room. Mac/browser envelope
crypto uses HKDF-SHA256 and AES-256-GCM with explicit web-v1 domain separation,
96-bit random nonces and direction-bound authenticated data. The native phone's
ChaChaPoly protocol, room and private pairing are unchanged. Gateway login issues
an exact-room HMAC cookie (HttpOnly/Secure/SameSite=Strict/seven days). The public
shell cannot proxy the local API or serve files. The Worker forwards only opaque
encrypted packet envelopes; it still sees connection/room/timing/size metadata.

A dedicated bridge inside the supervised tracker process accepts only typed
packet operations after fresh encrypted synchronization, with store epochs and
existing durable command/revision checks. JSON files containing the seed are
mode0600 in the private companion home, never source. `--web` is explicit so
fixture servers cannot accidentally connect to the production browser room.
The normal companion supervises and reconnects the bridge after login. The same
FileVault cold-restart/unlock limits still apply. One active browser is supported;
replacing it stops the older browser's reconnect loop. The native phone remains
independent.

Progress includes actual worker/stage events and existing pause/resume/cancel/
retry controls. Starting changes the button immediately; active work opens the
run view. The web app never submits applications. It does not reinterpret a run
with zero final PDFs as a successful document run.

## Data and UX checks

All real job data/PDFs come from the canonical packet repository. The web client
checks asset identity, MIME, byte size, PDF signature and SHA-256 before showing
or downloading a file. Applied historical PDF versions remain separate from
current readiness/owner approval. Drafts live in sessionStorage, survive polls
and retain their original revision; concurrent changes from the phone require
explicit reconciliation. “Applied by me” requires a confirmation. Real owner
application statuses were not changed for testing.

Desktop shortcuts in `~/Desktop/Job Applications/` open the local or remote
workspace. Neither shortcut contains a private code. No new sign-in account is
required beyond the private pairing; sessions expire and must then be paired
again. Disconnect removes the browser key, cookie, displayed data and draft/cache
references. Remembered key material is a nonextractable CryptoKey in IndexedDB.

## Validation recorded November 12

- Jobs packet suites:106 passing before one additional browser-control test;
  final aggregate is in WORKLOG.md.
- Mac companion:126 passing; fixed supervisor argv test includes `--web`.
- Relay:15 passing, including real local protected-Worker/native-WebSocket
  integration, browser session expiry/tampering/cross-room/cross-origin checks,
  static shell routing and legacy phone behavior. Test Workerd inspector ports
  now use OS allocation to avoid parallel test collisions.
- Real local browser:seven finalized cards, a verified PDF frame, no script errors.
- Real public HTTPS browser:private pairing succeeded; tab counts7/0/0/0/0;
  both PDFs downloaded with named files and valid signatures (19,914-byte résumé,
  39,826-byte letter); remembered key reconnected after reload;390px layout had
  no horizontal overflow; disconnect cleared the displayed jobs.
- Visual inspection used full Chromium's real PDF viewer; headless-shell lacks
  that viewer. The app additionally offers open-in-new-tab and download.
- Gateway root still refuses anonymous requests; only the static shell is public.

An initial static-asset canonical redirect escaped `/web/` to the protected root;
fixed asset binding calls to request `/` directly, and added a real Worker
regression. Early PDF QA attempted a page-side fetch(blob) forbidden by the
intentional connect CSP; corrected QA to inspect actual downloads rather than
weakening production policy.

No separate-network physical laptop or cold-power-cycle test was performed.
Public HTTPS routing, real encrypted browser/Mac transfer and supervised startup
are verified independently. PDF previews depend on the browser's PDF support;
Downloads/open-in-new-tab remain available. No guarantee of hiring success,
universal employer upload behavior or complete search coverage is implied.


## Cross-client sync verification

Follow-up owner request: any saved update on phone or website should reflect on
the other. Both paths use the same canonical Mac SQLite store. Added an isolated
integration test using the actual Python phone bridge/Node CLI and laptop HTTP
API: website-applied status/note reaches the phone, phone-interview status/note
reaches the website, stale concurrent edits fail without overwriting, a website
offer change appears in the phone push snapshot, and a fresh phone sync retains
all saved state and original appliedAt. No production owner record was changed.

Added web visibility/focus/online catch-up listeners. A browser regression
disables interval polling, changes the fictional record through the phone-side
store, dispatches focus and verifies the updated Interview tab/note. Foreground
website polling and phone snapshot polling are approximately every three seconds;
background iPhone delivery is not promised, but activation/reconnection syncs.
Native note drafts/outbox and web draft revision conflicts remain intact. Final
packet suite109passed/0failed; unchanged Mac126/relay15 prior checks retained.
