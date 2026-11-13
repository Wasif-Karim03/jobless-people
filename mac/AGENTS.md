# Jobless People: Mac

This companion runs application work requested by the iPhone app. General chat, personal-context copying and outreach export scheduling have been removed. Follow the parent AGENTS.md.

- `companion/companion.py`: pairing, encrypted link, application workers, review actions, documents and login setup.
- `companion/gate.py`: tool checks for application workers.
- `companion/mailcodes.py`: read-only verification-mail support.
- `relay/`: encrypted-message transport through a Cloudflare Worker.

Run `python3 -m unittest discover -s companion` with Python 3.11+ and Node on PATH. Tests use fictional stores and fake workers. Run `npm test` in `relay/` for transport changes. No real submissions or credential access for checks.

Application workers start fresh Claude Code processes with restricted tool commands and a separate configuration directory. Keep private-path checks and application epoch validation. The gate is command inspection, not OS isolation. Do not overstate its guarantees.
