# Synapsek account and inference changes — 10 December 2026

Review candidates: [Hebri #95](https://github.com/Synapsek-Labs/hebri/pull/95)
and [backend #278](https://github.com/Synapsek-Labs/synapsek-labs/pull/278).
Both target main for protected qualification; neither is a published release.

Hebri keeps the agent loop, tools, KEEL memory and compaction locally. Synapsek
authenticates the account and approved device, enforces model eligibility,
reserves spend and settles actual provider usage. The managed provider key stays
on the server. This path does not add an Omnia system prompt or a second model
that rewrites the user's request.

## Desktop and CLI

- First-run **Sign in and use Synapsek Auto** expresses both choices. After the
  normal browser/device consent and an eligible account response, Hebri selects
  Auto for that same Bit. A late response cannot select a different Bit. Failure
  to save the model choice leaves a retry action; it does not repeat sign-in.
- General Billing sign-in still leaves the existing provider alone. Own API keys
  and local models remain independent choices.
- `hebri login` uses the existing Synapsek PKCE/secure-store controller and selects
  Auto only when the server reports access. Legacy foreign issuer, insecure TLS
  and provider overrides are rejected. `hebri auth synapsek status` and
  `hebri auth synapsek logout` remain available.
- Process titles, OpenRouter OAuth key labels and diagnostic user-agent labels
  identify Hebri. The legacy `debug share --nous` path stops before collection
  or upload. It no longer promises an unverified private viewer or retention.
- Python module names, compatible internal environment names, third-party
  provider choices and required licence notices are retained.

## Fewer requests, same authorization boundary

Previously every warm completion first fetched configuration and the full account
snapshot, then sent the completion. The new warm path sends the completion only.
It first checks the protected local identity and current refresh-token lineage
under the account lock. Startup, expiry, credential replacement or identity change
still trigger validation. Explicit Refresh account still fetches current status.

This is **not an authorization cache**. The server independently checks the user,
approved/non-revoked device, grant/plan, model policy and atomic usage reservation
on every completion. No retry repeats an ambiguously accepted paid generation.
Revocation remains possible while a generation is streaming.

The companion backend change removes a duplicate developer-grant RPC. Catalogue
reads are coalesced per transport/policy, retained for 60 seconds and bounded to
eight policy keys. Failures are not cached. No grant, balance or identity is cached.
Model messages, tools and reasoning controls retain their validated API payload;
durable usage settlement still precedes terminal success.

Personal policy remains the exact qualified GLM/DeepSeek Flash IDs. Qwen Flash
and free models are not enabled until qualified; GPT/Anthropic are not added to
Personal plans. Existing explicit developer grants remain a separate test feature.

## Local evidence and limits

- 70 focused desktop account/bridge/onboarding tests, including token replacement,
  owner pinning, server denial, concurrent sign-out, explicit activation and late
  account responses. TypeScript and desktop production build pass.
- Two native Electron tests pass using this built Lab and disposable profiles:
  empty-provider setup, keyboard/narrow layout, reload/restart, and an existing
  configured provider. Screenshots inspected locally.
- 46 Python CLI/account/support tests pass, with standalone account tests run in
  their own process as required for profile-state isolation; focused Ruff passes.
- Companion backend: 52 tests pass, including real loopback HTTP streaming and
  cancellation, database-backed budget/settlement, model filters and cache expiry.

This establishes fewer network round trips, not a measured percentage speedup or
equal latency to direct OpenRouter. Native tests use synthetic accounts/providers.
No customer credentials, installed profiles, production flags or balances changed.
Live paid-account reply verification and protected cross-platform release checks
remain required. The historical customer HTTP400 incident is not resolved merely
by this performance change.
