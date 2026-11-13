# Jobless People — Mac

The Mac application executor and encrypted relay. Setup is in `../README.md`.

The executor handles versioned `packet` requests plus compatibility `jobs-ask`, application `act`, `answers-ask`, `file`, and `sheet-ask`. It ignores general requests, conversations, personal context copies and fresh-copy requests. There is no Desktop-project execution route or general conversation worker. Applications run as fresh Claude Code pieces in the `jobs/` root, using its fixed scripts and separate Chrome profiles.

Commands: `pair`, `check`, `mail`, `access`, `install`, `uninstall`, or the default application worker. Use `--jobs <path>` to select the application store. State: `~/.jobless-people/`. LaunchAgent: `com.joblesspeople.companion`.

`install --dry-run` previews the login setup. The launcher is built into `companion/bin/MorrowCompanion`; that legacy executable name is internal. Grant Full Disk Access to this launcher only if verification/application work needs it. `access` checks access. No installation is performed merely by running tests.

Tests use temporary stores, fake Claude and synthetic forms. No personal data or credentials are copied into this product.

## Packet mobile bridge and service recovery

In configured `packets_only` mode, the companion accepts versioned `packet`
commands and delegates durable decisions to `jobs/scripts/packets/mobile.mjs`.
The old application Prepare/Confirm/Send lanes remain blocked. Public search,
writing/review and local packet export run through the separately supervised
`jobs/scripts/packets/runner.mjs --watch` process. The shared Desktop tracker is
supervised with `mobile.mjs serve --port 8769`; that server must bind loopback,
not an external network interface. The supervisor never kills an unrelated
process occupying the port.

The bridge sends coalesced revision-bearing packet snapshots, keeps UUID reply
correlation, rejects malformed operations and validates transferred PDF size,
SHA-256 and type. Arbitrary shell commands and Mac file paths are not accepted.
Local runner startup does not depend on relay availability: while phone pairing
or its relay address is missing, the service stays alive with a clear local log
and retries configuration. Internet failures reconnect with backoff.

The login service's PATH now includes the actual discovered Node runtime,
running Python location and user-local compiler bin directory. `RunAtLoad` and
`KeepAlive` restore the service after login/process failure. SIGTERM stops the
managed child process groups cleanly; restart reconciliation and singleton
execution belong to the durable runner. Neither relay delivery nor process
startup proves a packet command was accepted or a search succeeded.

A login LaunchAgent is **not pre-login/FileVault unlock**. No encryption,
automatic-login, SSH or boot security setting is changed by these additions.
Remote relay configuration, service installation, user-session credential
availability and physical restart acceptance must be completed separately.
The phone should show actual readiness/offline health rather than promise
unattended cold-start availability that has not been tested.


The laptop workspace shares these same packet records. Open http://127.0.0.1:8769
on this Mac, or use [private remote web access](../web/README.md) from another
laptop. Its browser bridge is supervised with the tracker and does not replace
the phone connection. Private browser keys remain under the companion home.
