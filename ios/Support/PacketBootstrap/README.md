# Optional phone bootstrap (private, not in Git)

This folder is bundled into the iPhone app as resources. In a fresh clone it holds only this note, so the app
starts empty and loads jobs after pairing with the Mac.

On the owner's Mac, `python3.13 personal/owner/packets/configure_mobile.py --bootstrap` writes `snapshot.json` and
`assets/*.pdf` here from the validated store. Those files contain real personal application data and are ignored by Git.
