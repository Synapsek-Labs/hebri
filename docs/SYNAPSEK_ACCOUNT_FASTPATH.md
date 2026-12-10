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

- Windows Electron/platform suite: 2,468 passed, 48 platform/optional skips.
- Broad renderer suite: 8,642 passed, one skipped, one obsolete onboarding-label
  assertion failed. Corrected the assertion to the explicit Auto activation label.
  Linux CI also exposed a tutorial test reading the route before asynchronous
  restoration completed; it now waits for the same required destination.
  The final focused renderer run passed all 87 tests across five files.
- Real managed-account denial exposed misleading API-key recovery. Chat, terminal
  and the desktop error card now direct users to their Synapsek account, plan and
  device approval. The desktop copy covers all ten supported locales. Regression
  tests cover both legacy API-key and OAuth error metadata; own-provider API-key
  recovery is preserved. Fifteen final Python recovery/login tests pass.
- TypeScript, changed-file lint, focused Ruff and production build pass. The full
  Linux renderer suite must pass again on the new review commit.
- Native Electron walkthroughs exercise provider setup after reload/restart,
  existing-provider preservation, keyboard focus and narrow windows. The actual
  local-to-remote-to-local gateway test passes two cycles without modifying the
  other gateway's or Bit's provider configuration. Its fixture now sets the
  canonical Hebri home and selects the intended gateway control explicitly.
- Native reliability checks pass concurrent chats, restart/resume, WebSocket
  disconnect/reconnect and interruption between two real file writes: the first
  write remains, the second never occurs, and no completion is falsely reported.
  Separate native approval/decline and session-compression/queued-prompt tests pass.
- The canonical per-file Python runner passed 45 of 46 selected files on Windows;
  the Linux launcher file then passed on local Ubuntu: 46 passed, two platform
  skips. It used an isolated home and the same committed launcher source, with
  native symlink, permission and XDG behavior. It is also included in the Ubuntu
  CI job. Tests are not disabled or changed to fake Linux on Windows.
- Companion backend: 183 tests across 17 files pass, covering authentication,
  device binding, SQL permissions, model policy, streaming/cancellation and
  database-backed budget settlement. Its current GitHub Verify run also passed.
- All four Hebri Node lockfile audits and the 270-package locked Python audit
  reported no known advisories on this check. This is not a guarantee against
  unknown vulnerabilities. The separate backend's previously reported transitive
  advisories still need their own dependency review.

### Bit-owned session tabs

The tab strip now uses each session's persisted workspace and exact owner key.
Selecting a Bit shows only its chats; normal Sessions remain separate. Other
Bits' tabs stay saved, and background replies keep running. Switching does not
increase the existing bounded warm-pane cache. Recent drafts remain available
when switching back. Clicking a roster entry still opens its canonical Bit Chat;
extra conversations are accessible from that Bit's own tabs.

New-tab routing, keyboard tab navigation, close-current, close-others and close-all
use the same visible workspace. Closing one Bit's tabs preserves the others.
Missing owner routes stop with a warning instead of silently creating a chat in
another profile. An empty Bit workspace offers a new-session button.

- Final affected renderer/store/plugin suite: 1,151 passed and one skipped across
  133 files, including same-name Bits on distinct connections, scope changes,
  tab shortcuts, close actions, ownership persistence and the empty main area.
- Native Windows Electron test passed with two disposable Bit profiles and real
  session storage: multiple chats per Bit, draft preservation, actual new-tab
  creation, a reply finishing while another Bit is selected, app restart and
  close-all isolation. Its model provider is a deterministic local test server;
  this is UI/routing evidence, not additional model-quality evidence.
- Renderer build, Electron bundle/staging, TypeScript and changed-file lint pass.
  The preceding b5dfb66 commit also passed every applicable PR build job on
  attempt two after the independently checked Node-header extraction failure.
  These tab changes still require their own exact-head CI and review.

### Real model qualification

Seven phases passed through the current Hebri agent, account controller and
inference bridge into the current backend handler and real OpenRouter models:
CSV/file work, a coding repair with four executed unit tests, KEEL save, recall,
forget, absence verification across separate processes, and LLM context compression
followed by recall. The compression fixture reduced its estimated assembled context
from 28,165 to 15,241 tokens and retained its required phrase. This single fixture
does not establish a general token-saving percentage or long-run memory accuracy.

There were 26 managed completions, restricted to `z-ai/glm-5.3-flash` and
`deepseek/deepseek-v4.1-flash-1017`. One configuration request and one full account
snapshot served the warm sequence; 14 model-list requests remained. All 26 usage
rows finalized, and the USD 0.003437 total from provider-cost settlement matched
the disposable ledger. The agent's local alias price estimate is not used for this
cost result. An additional denied-account run made no model completion or tool
call and displayed the corrected recovery instructions.

This used synthetic account/device responses and a disposable database with the
real payment migrations and an ordinary Plus fixture, without a developer grant.
It validates the managed inference and accounting path locally, not production
OAuth or Denise/Davide's live accounts. Model traffic was real; no customer data,
installed profiles, production flags or production balances changed.

Fewer round trips are proven, not equal latency to direct OpenRouter. Physical
sleep/wake and multi-hour soak remain unqualified by these shorter tests. The
optional local `get-windows` native module was unavailable, so `read_window_below`
is not qualified by this Lab build. Live paid-account replies, exact-head CI,
reviews, and signed Windows/macOS/Linux installation and upgrade checks remain
release gates. The historical customer HTTP400 incident is not resolved merely
by these local tests. No production deployment or public release is performed.
