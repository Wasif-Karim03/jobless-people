# Public website and pipeline cross-check

The owner requested a full pipeline cross-check and publication for use from another laptop. The existing personal Cloudflare Worker remains the deployment target:

https://your-relay.your-subdomain.workers.dev/web/

## Reproduced problems and repairs

A browser regression reproduced a pending request remaining after disconnect (one pending request instead of zero). Disconnect and reconnect now cancel all pending promises and timers immediately. Explicit disconnect clears the workspace before asynchronous logout finishes and records a local disconnected marker; an interrupted logout cannot silently reload an old remembered key.

Previously, an expired cookie could produce indefinite WebSocket reconnect attempts. The new same-origin, room-bound `/web/session-check` validates the existing HttpOnly cookie before opening a socket. It neither exposes candidate data nor extends session lifetime. Missing/expired cookies prompt private-code pairing. Cross-origin requests, invalid rooms and oversized bodies are rejected. Native phone authentication remains unchanged.

The browser now waits on the relay while the Mac is offline, synchronizes when the Mac appears, and becomes ready only after a valid encrypted snapshot. It continues to stop automatic reconnect when another browser replaces its connection.

## Verification

See [public-web-cross-check.json](public-web-cross-check.json) for recorded results and source hashes. Regression tests exercise fictional stores and credentials. Live public HTTPS QA paired through the existing private capability without printing or saving it, read ten finalized jobs, downloaded both document types, restored a remembered session, detected an expired cookie, re-paired and confirmed disconnect remained effective after reload. The 390px layout had no horizontal overflow. No owner tracking was changed and no employer actions or paid search were started for this audit.

The canonical store revalidated twenty source/PDF manifests and twenty reviewed PDF hashes, with ten ready packets, zero selected repairs and zero active runs. The latest real run remains completed. Full Jobs and Mac suites include discovery, document enforcement, recovery, controls and shared tracking tests; this is not a new live test of every external provider.

## Access and limits

On the running Mac, open http://127.0.0.1:8769, choose **Connect another laptop**, and copy the private connection code. Open the public address on the other laptop and paste it. Remember the browser only on a trusted device. This setup uses the same canonical tracker as the phone.

The Mac must remain online and logged in; FileVault still requires unlock after a cold restart. One active website browser is supported independently of the phone. Public HTTPS was tested through Cloudflare from this Mac, not from a separate physical laptop/network. Live postings and external providers can change; a clean audit cannot guarantee future searches or employment. Existing compiler/test resource warnings do not establish runtime failures; no claim that every warning was eliminated is made.

## Empty website follow-up

A fresh unpaired browser previously showed “0 jobs” and a normal empty-job message before loading any data. This was misleading. The website now shows **Jobs not loaded**, a prominent **Connect this browser** explanation/action and accurate unloaded history text. A replaced website connection offers **Reconnect here**. A new browser regression verifies the distinction and pairing action. The owner’s Mac still had ten ready jobs during this report; diagnosing an already-paired owner browser additionally requires its visible connection status.
