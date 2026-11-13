> Historical application-workflow reference. The active packet-native phone, shared store, durable runner and deployed relay are documented in [chapter28](28-mobile-packet-implementation.md). Legacy Prepare/Send is blocked; this chapter’s earlier current-state statements do not supersede that workflow.

# Phone, protocol and encrypted relay

## Original design and application-only shell

[JoblessPeopleApp](../../ios/JoblessPeople/JoblessPeopleApp.swift) creates a SwiftData container containing `JobsRecord` and `JobSheet`, then the application-only `ComputerLink` and original `JobsModel`. The root shows `JobsScreen`, overlays `JobsPages`, pairing/application settings and `YourAnswersPage`. It activates transport while foregrounded and uses the original look clock/sun tables for the artwork.

Original design support is retained: Marcellus/Mona Sans files unchanged, custom text styles, width/390 scale, paint/paper assets, brush controls, section frames and custom page transitions. The broader Today/Morrow/More product navigation was replaced with application settings access; no system TabView/Form/List redesign should return. See `ios/AGENTS.md`.

The four tabs are filters over the shared derived list, not four separate stores. New can fold account/no-account groups and bulk Prepare ticked jobs. In progress separates working and needs-you. Ready separates To check and Ready to send, supports sequential next-job review and new-rule fixes. Applied shows the recorded sent application. Search combines matching jobs across tabs.

## Views and interactions

| Segment | Original implementation |
|---|---|
| Lists, tabs, virtualization | `JobsScreen`, `JobsPager`, `JobsListLayout`, `JobsSection`, `JobsTabs`, `JobRow` |
| Navigation / fold stacks | `JobsPages`, `JobsFoldPage`, `JobPageFrame`, `JobPagePin` |
| New / working / asks / review / sent | `NewJobPage`, `WorkingPage`, `AskPage`, `AnswerAskPage`, `ApplicationPage`, `AppliedPage` |
| Answer review | `AnswerRow`, `QuestionPage`, `AnswerRow`/`RememberTick`/`OptionList`/`NoteField` |
| Evidence / documents | `WhyItFits`, `ReportView`/`ReportText`, `PostingText`, `JobFilesPage`, `JobFilePage`, `WhatItDidPage` |
| Global answers | `YourAnswersPage`, `YourAnswers` model |

List windows draw only relevant vertical ranges and preserve per-tab scroll positions. Row/page/paint transitions and haptics are custom rather than system navigation decoration. Page overlays must account for keyboard, focus, back/swipe and Reduce Motion; preserving fonts alone would not preserve this interface.

## State, optimism and durability

`JobsModel` owns the cached list/sheets, global answers, live lines, outbox, typed/draft/ask answers, ticks/folds, seen counts and pending/taken actions. `jobs` projects optimistic action state over the server list, preventing an offline tap from appearing to do nothing. `taken` bridges the gap between a successful `done` and a newer list. Epoch reset clears number-keyed state, downloads and queued actions.

`queue` stamps the current epoch and a UUID action ID, appends to outbox, calls `keep`, and attempts transport if online. SwiftData caches deck/sheets; `UserDefaults` keeps JSON of the phone state. `keep` uses best-effort encoding/defaults writes and `save` logs SwiftData errors. Do not describe these as a transactional durable commit spanning every phone model and network send.

The model asks for sheets only when the list advertises a hash different from the cached one; it tracks hashes already asked for. A refreshed sheet can clear edits that it now contains. Documents must be named by the current list/sheets before `open` asks the Mac; `JobFiles` hashes the relative path into a cache filename, limits stored size and clears on reset.

## Current transport adapter

[ComputerLink](../../ios/JoblessPeople/ComputerLink.swift) is the smaller application-only adapter introduced with restoration. It accepts HTTPS relay configuration and a valid pairing code, keeps the code in `KeyStore`, builds WSS room URLs, opens an ephemeral URLSession WebSocket and decrypts only application payloads.

It asks for list/answers on connect, tracks peer presence, requires a received epoch-bearing list before posting acts, and resends pending acts matching that epoch after receiving a list. The model takes the list before the pending callback is read, so an epoch change clears the old outbox first. The Mac still validates the epoch before action effects.

This adapter is **not** the entire upstream ComputerLink: it does not implement general requests/copies/conversations, and some upstream recovery/notification hooks are not wired. In particular `JobsModel.onConnect/unanswered` is assigned but the adapter does not invoke `onConnect`. Its expiry cleanup, `onlyHere` bookkeeping and asked-sheet reset cannot be assumed to run on reconnect. List receipt is not correlated with a fresh request, so old queued lists can precede the latest current one; Mac-side epoch checks remain essential.

The transport catches/retries connection failures with exponential backoff capped at 30 s and sends pings about every 25 s. It does not currently use relay `error/sent/synced` to drive a full receipt/timeout state machine. A malformed decrypted payload can interrupt the receive loop before ACK. These are concrete follow-up areas, not claims that foreground localhost tests have proven recovery across every outage.

## Wire message families

`RelayMessage` deliberately decodes only application data.

| Direction | Payload | Meaning |
|---|---|---|
| Phone → Mac | `jobs-ask` | Request derived list |
| Phone → Mac | `sheet-ask {id, nums}` | Request application sheets |
| Phone → Mac | `answers-ask {id}` | Request saved answers |
| Phone → Mac | `file {id,path}` | Download allowlisted document |
| Phone → Mac | `act {id,sent,kind,epoch,nums,...}` | Durable application command |
| Mac → phone | `jobs {at,epoch,jobs,rule?,error?}` | Projection including work/ask states |
| Mac → phone | `sheet` | Recorded answers, provenance, hash, notes/steps |
| Mac → phone | `answers` | Shared saved answers/rules |
| Mac → phone | `done {id,ok,why?,at?}` | Action accepted/refused, not employer submission receipt |
| Mac → phone | `job-line` | Live worker progress |
| Mac → phone | `file-back` | Bytes/error associated with a file request |

Application envelope IDs and relay message IDs are related but not identical. JSON date parsing supports ISO timestamps with/without fractional seconds. Numeric epoch/name validation is separate from encryption authentication.

## Cryptographic and relay layers

Pairing shares 15 secret bytes encoded in a human-readable code, optionally with Access door credentials. HKDF-SHA256 with distinct fixed info strings derives the 32-byte encryption key and independent 32-byte room ID. Messages use ChaCha20-Poly1305 with sender role as authenticated associated data; nonce+ciphertext+tag are base64 in the relay envelope. The Swift implementation uses CryptoKit; Python includes compatible standard-library implementation and cross-language vectors in tests. Role binding rejects reflecting a phone-authenticated ciphertext as a computer message.

WSS protects transport; payload encryption limits what the relay sees. Relay still sees room IDs, roles, presence, timing, envelope IDs and ciphertext sizes. The Worker code does not itself enforce Cloudflare Access policy; Access is deployment configuration. A room identifier is not sufficient application authorization if the pairing secret is compromised.

[Relay Worker](../../mac/relay/src/index.js) routes `/v1/rooms/<64-hex>?role=phone|computer` to a SQLite-backed Durable Object. It permits one live socket per role and replaces the old one. `send` upserts by destination role+ID; the recipient ACK deletes it. Queue rows persist for retry and expire after seven days; per-role queue is capped at 500. Reusing an ID intentionally replaces unsent data (e.g. latest list), so ID choice is part of semantics.

Size limits are on encoded strings: base64 payload at most 1,048,576 characters, whole frame 1,024 more. That gives less than 1 MiB plaintext after encoding/encryption/JSON overhead. Phone file cache permits 20 MB, while Mac transport/file limits are much smaller. A large document can fail before reaching cache; never infer usable transfer size from cache capacity.

## Current product limits

The real phone build is installed. That proves signing/install/launch, not a working deployed relay or real employer submission. Current shell is foreground-oriented, has a manual relay/code pairing page and saved answers; it does not wire all upstream background notifications/ready-time settings/disconnect flows. A product decision is needed before adding any of those back. No unrelated companion features should return as a shortcut to restore one missing Jobs capability.
