# Encrypted phone relay

`src/index.js` forwards opaque encrypted envelopes between a paired phone and
Mac through a Durable Object. Payload encryption and room derivation remain on
the clients. The relay observes room identifiers, role/presence, sizes and timing.

The base `wrangler.toml` also sets `REQUIRE_ACCESS = "true"`, so a deploy from the
wrong file refuses traffic (503) until gateway secrets exist; `npm run dev` and the
protocol test pass `--var REQUIRE_ACCESS:false` for local fixtures only. The personal
production configuration is `wrangler.personal.toml`, with worker name
`jobless-people-relay` and `REQUIRE_ACCESS = "true"`.

In that configuration, native relay requests—including the health page and
WebSocket upgrade—require both `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers.
Their expected values must be installed as **Worker secrets** named
`RELAY_ACCESS_ID` and `RELAY_ACCESS_SECRET`. Never put credentials in TOML,
source, logs or deployment command arguments. The existing private companion
`door` configuration and long pairing code carry these headers on the clients.

This is an **application-enforced gateway credential**, not a claim that a
Cloudflare Access policy was configured. Cloudflare Access can additionally be
used when configured separately. Both mechanisms are distinct from the
end-to-end pairing encryption. Missing/invalid configured gateway secrets return
503; absent/wrong request credentials return 401 before room lookup or upgrade.
Credential comparison uses fixed-length SHA-256 digests with no early mismatch
return. Credentials are not logged or returned in errors.

An absent `REQUIRE_ACCESS` (or explicit string `"false"`) leaves legacy behavior
for local compatibility; neither committed configuration does this. Unknown configured values fail closed. Production must
use the personal configuration and complete secret setup before availability is
claimed. Updating a gateway secret applies to new requests/handshakes; it does
not by itself disconnect WebSockets that were already authenticated.

Run `npm test` with the supported Node runtime. Tests use fictional local
credentials and temporary local Worker/Durable Object state. They do not read
account tokens, deploy a Worker or perform employer interactions.


## Personal laptop dashboard

The public `/web/` route serves only the static app shell from this repository’s
`web/` directory. Jobs and PDFs are not public. Pairing POST requires the same
gateway headers plus an exact same-origin request, then issues an HttpOnly,
Secure, SameSite=Strict, exact-room cookie. Browser WebSocket upgrades require
that cookie and exact origin. They reach a separate AES-GCM web room, leaving
the native phone connection and ChaChaPoly protocol unchanged. See
[web setup](../../web/README.md) and [implementation/limits](../../docs/pipeline/29-laptop-web-workspace.md).
