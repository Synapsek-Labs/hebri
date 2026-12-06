---
name: unbroker
description: Retired in Hebri; local history recovery only. Not an automated data-removal service.
---

# Unbroker retirement in Hebri

Unbroker automation is retired. Hebri no longer bundles the BADBOOL-derived broker
records, downloads that dataset, or loads a previously downloaded copy. Those data
were offered under CC BY-NC-SA 4.0; the code's MIT licence did not relicense the data.
No replacement broker dataset or commercial-use entitlement is implied.

Existing users' request histories, dossiers and encryption keys are not deleted.
For local history recovery, run `python scripts/pdd.py status SUBJECT` or
`python scripts/pdd.py report SUBJECT` from this directory. Keep the same profile
and encryption keys. Do not upload these private records to a public issue.

New searches, downloads, scans, request generation and sending are disabled in the
CLI. The skill is excluded from Hebri's installed-skill loader and official catalog,
including live-repository fallback. Old cache files are ignored, not erased.
Copies manually run outside Hebri are not controlled by this retirement.

Historical authorship and licence notices for the retained recovery code remain
in place. This directory is a compatibility/recovery component, not an installable
automated data-removal service.
