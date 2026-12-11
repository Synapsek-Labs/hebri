# Hermes v1 adoption review for Hebri

Reviewed 10 December 2026. This is a targeted source comparison and a tested
hardening change, not certification of either product or a completed v1 migration.

## Reproducible baselines

- Hebri public 0.17.35: `dfb34249fedf916c8b33b56736171c236232a4b1`.
- Hermes stable v1.0.0: `2e0157dd930767521e3f9ed1a7f61a7b59a0576d`,
  published 8 December 2026. The later canary is not the stable baseline.
- Previous upstream review: v0.23.6 at
  `a6d60eda2aa6d0bf59189a79647ca8e35600a141`.
- The two upstream tags differ in 7,044 files, with 615,312 insertions and
  131,130 deletions. These are upstream snapshot statistics, not a count of
  missing Hebri features or a reason to merge the whole tree.

The official [v1 release](https://github.com/NousResearch/hermes-agent/releases/tag/v1.0.0)
includes changes from earlier patch releases. It explicitly records waived Python
E2E and Windows package acceptance checks. Its release label does not replace
Hebri's own signing, installation, upgrade and security gates.

## Findings and disposition

| Area | Source comparison | Hebri action |
| --- | --- | --- |
| First installation | Upstream stages Python, dependencies and prebuilt interfaces in desktop payloads. Hebri's desktop still prepares its backend through bootstrap. | Highest-value packaging project: build the base runtime in CI and install a verified payload; qualify offline first launch and upgrades before changing distribution. |
| Platform coverage | Upstream packaged Windows requires Windows 11 22H2+, macOS is Apple Silicon on macOS 13+, and Linux has additional distribution/glibc constraints. | Preserve Hebri's declared platforms, including Intel macOS. Do not substitute these packages or copy their support claims. |
| Package management | Upstream uses `pm/lock.json`, a tool store and pnpm; Hebri has npm/uv locks and its own bootstrap/update pipeline. | Treat migration as a separate build-system change, with SBOM, native-module and rollback checks. No installer-script swap. |
| Provider onboarding | Upstream simplifies setup and offers a free provider path. Hebri has Synapsek/own-provider onboarding and an independently reproduced overlapping-modal bug addressed by #93. | Finish that fix first. Retain explicit provider choice, existing local configuration and real paid-account enforcement. Do not import Nous signup or free inference defaults. |
| Credential file guards | Hebri guarded the active home and root but omitted sibling profile homes. Upstream contains a scoped fix. | Ported and regression-tested in this branch; see below. |
| Unattended publishing | Upstream `approval/detection/remote_vcs.py` adds context-aware checks for remote repository mutations. Hebri already has unattended denial and dangerous-command detection, but not that equivalent module. | Review/adapt the complete lineage/parser/gate path in a separate change. Test wrappers, aliases, API writes, allowed feature branches, explicit authorization and child turns. A command regex alone is insufficient. |
| MCP reliability | Hebri already has SDK compatibility, OAuth recovery, retry/backoff and consent handling in `tools/mcp_tool_transport.py` and related modules. Upstream reorganizes these under `tools/mcp/` and expands management. | Preserve existing controls; compare specific failure cases before porting the reorganization. Test actual subprocess/HTTP reconnect, revocation and cancellation. |
| Long tasks and subagents | Hebri has persisted async-delegation records and recovery handling. Upstream `agent/subagents/auto_resume.py` adds optional bounded resumption with parent cancellation and deadlines. | Candidate improvement, not a claim that Hebri lacks all recovery. Require idempotency, task ownership, spending caps and stop/restart tests before enabling automatic replay. |
| Restart behavior | Hebri already has explicit restart drain, after-turn and shutdown grace settings in `gateway/restart.py`. | Compare missed/duplicate work and cancellation semantics; do not advertise graceful restart as wholly absent. Never replay a side effect merely because its reply was lost. |
| Context and cost | Hebri already has cache TTL selection, compression, KEEL continuity and stable prompt-prefix requirements. Upstream's cache lifecycle adds paid warming requests with economic checks. | Do not enable warming for Synapsek Auto by default. Benchmark the same approved model/route and charge every auxiliary request against the same budget; local models do not gain provider-cache savings. No new savings percentage established here. |
| Desktop and remote devices | Upstream redesigns navigation and introduces additional remote-to-local device execution. Hebri has its own Simple/Advanced UI and device boundaries. | Evaluate navigation locally; keep remote execution opt-in, permission-scoped and secret-filtered. Do not replace the desktop wholesale or enable an OS background service silently. |
| Plugins and licences | Upstream still has an optional Unbroker tree; its general MIT notice is not a licence for every dataset, plugin, asset or model. | Retain Hebri's Unbroker retirement, Synapsek branding, upstream attribution and KEEL AGPL notices. Review each new dependency and downloadable payload independently. |

Installation evidence: [pinned upstream installation documentation](https://github.com/NousResearch/hermes-agent/blob/2e0157dd930767521e3f9ed1a7f61a7b59a0576d/website/docs/getting-started/installation.md),
`scripts/bundles/payload.py`, `scripts/bundles/native.py`, and `package.json` at that
commit. These were inspected; upstream installers were not executed against an
installed user profile. Core package assembly is distinct from optional first-use
downloads such as Chromium and provider/network access.

## Implemented hardening

Adapted upstream commit
[`3b6473ea63312e45892535f2c3890d2483c17ac1`](https://github.com/NousResearch/hermes-agent/commit/3b6473ea63312e45892535f2c3890d2483c17ac1)
with its author and cherry-pick attribution retained. The read and write guards
now include every named profile beneath the root. Compatibility adaptations keep
Hebri's existing path resolution and actual Bitwarden cache locations; they do
not import unrelated newer sandbox or credential-store code.

Before the change, the upstream regression failed because another profile's
synthetic `auth.json` was allowed. After the change it is denied. Additional
tests call the real file tools, switch A → B → A through the actual home resolver,
verify denied writes preserve original bytes, exercise a fresh home with no
profiles, and confirm ordinary project files remain usable. No installed profile
or real credential was used.

This is defense in depth, not OS isolation: the terminal tool runs as the same
user. Existing writable control-file policy remains unchanged. The change does
not grant permissions or change provider routing, billing, KEEL or compression.

## Qualification and rollout order

Local validation: 47 tests passed across eight files using the canonical per-file
runner and an isolated environment installed with `uv sync --frozen --extra dev
--no-install-project`. This includes a real MCP stdio server exchange, credential
read/write guards, KEEL continuity, long-context recovery, delegation failure
policy and MCP consent. Ruff and `git diff --check` also passed. An initial run
in the older QA environment passed 46 tests but could not load its absent MCP
SDK; the complete locked environment resolved that test dependency, and all 47
passed. These are local Windows results, not signed package or live paid-model
qualification.

1. Finish the current paid-access incident and onboarding review (#93 and backend
   #277); a funded subscription and approved device are not proof of a successful
   paid reply. This audit does not resolve that incident.
2. Review this narrowly scoped credential fix through the normal CI/review gates.
3. Prototype a Hebri-branded packaged runtime locally. Required cases: a clean
   machine without development tools, offline base startup, explicit provider
   setup, an existing installation, interrupted update/rollback, locked files,
   non-ASCII paths and preservation of local/remote profiles and KEEL stores.
4. Take lifecycle/approval improvements separately, with real long-running task
   and restart tests. Integrate UI changes only after their backend paths work.
5. Qualify Windows/macOS/Linux artifacts, signatures, feeds and upgrade from the
   current public version. Publish only after all applicable gates pass.

The initial root npm audit reported zero findings, but the complete CI audit
correctly stopped on Photon sidecar dependencies. This branch also includes the
same security patch as #93: `css-what` 8.1.0 and `protobufjs` 8.8.0. Photon now
declares Node 20.19+ to match the parser's synchronous ESM requirement; Hebri's
managed Windows Node is 22. Three real dependency checks pass (Cheerio selectors,
protobuf round-trip/truncation rejection and Spectrum SDK import), as does the
existing mixed-attachment patch. The exact four-lock `npm run audit:all` gate
then reported zero findings for the workspace, WhatsApp, Photon and Nix locks.

The separate backend #277 audit stopped on ExcelJS's `unzipper`. Its override
was patched to 0.12.4; 41 document/account tests and TypeScript passed, and its
high-severity gate passed. One moderate `glob` 7.2.3 advisory beneath archiver
remains; forcing its major-14 replacement would require a separate compatibility
change. This is recorded rather than waived or reported as a clean audit.

These results are time-specific and do not audit every Python/Rust/optional-plugin graph,
native binary, downloaded model or licence. No claim that all dependencies are
latest or that either product is completely secure is made.
