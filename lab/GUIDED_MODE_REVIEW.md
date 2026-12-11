# Guided walkthrough integration — 30 November 2026

Adapted from msickofit360's Guided Mode prototype in
[synapsek-internal #6](https://github.com/Synapsek-Labs/synapsek-internal/pull/6),
pinned at `8f3d99fcda6860a0e2038d842d1020ac55e24cb5` (feature commit
`0712cd3ec2479c4716361fb5ceaeb0b38c9bb51b`). The materialized source tree was
verified as `5f9f4842759c6e38cd43cdb01e826093fc4f69db` before reviewing its guide code.

## Included in the current desktop candidate

An explicit **Guide me** entry opens six local walkthroughs: writing a message,
skills, app connections, plugins, artifacts and the Synapsek account. The guides
use the existing tour engine. They highlight visible controls, support keyboard
navigation, pause/resume, Back, Skip and Finish, and preserve an existing draft.
Progress and the enable preference are scoped to the device connection and Bit;
local Bit rename/deletion migrates/removes their stored state.

Instructions are authored text, escaped before entering the tour popover. The
walkthrough does not send prompts, grant access, install plugins, select a model,
submit a payment or operate the highlighted controls. Opening a settings page can
perform that page's ordinary status reads. Guided Mode does not activate a service:
connector availability and consent still apply. The first version's guides are in
English, disclosed in the guide menu.

## Section questions in Guide Me

Open **Guide me** on a page, or **Ask about this step** during a walkthrough.
Ask “What can I do here?” or follow up about a named control. Built-in answers
work offline and use zero model tokens. Questions and unfinished drafts stay in
memory for the current Bit, connection and section. A paused walkthrough can
resume at the same step.

If the built-in guide cannot answer, **Ask configured model once** sends the
question and the built-in section reference to the configured provider. A
follow-up can include the previous model exchange in that section, as disclosed
in the dialog. Each lookup requires a separate choice and can use model tokens.
The help request only returns text and has no access to tools or live settings.

## Deliberately excluded from this port

The complete prototype is a separate Lab application, not a drop-in production
patch. It changes app/protocol identity, requires a special launcher, disables
production updating/publication, disables user-installed desktop JavaScript
plugins, and replaces screens that have since changed in the main Lab PR.
Those changes were not copied. Its broader BitBot/Help Centre, extra walkthroughs,
core write policy and credential policy changes remain separate review work.
Existing Simple/Advanced controls, provider choices, plugin behavior, signing,
canonical updater configuration and account usage presentation are preserved.

## Validation and limits

- Reconstructed prototype: 40 focused guide, help and tour tests passed.
- Integrated candidate: 125 tour/account/storage regression tests passed; a
  further 17 profile-scope and walkthrough checks passed, including A → B → A.
- Renderer, Electron and e2e TypeScript checks passed; production build passed.
- Actual Windows Electron Lab: all six walkthroughs completed in Simple mode,
  preserving an unsent draft with zero model requests. Keyboard pause/resume and
  popover bounds passed in a 640-pixel Advanced window. Screenshots inspected.
- Native tests use a real isolated backend and scripted model endpoint, without
  production credentials. They do not qualify paid account authentication,
  connector authorization, macOS/Linux GUI behavior or signed installers.

The first integrated build exposed a missing export of the existing narrow-pane
reveal helper; this was fixed before the successful build/native runs. The first
restricted native launch could not connect to localhost debugging; the authorized
local run passed without changing test assertions. Normal CI, recorded review and
protected release qualification are still required for the final combined head.

## CI storage compatibility correction

Run 46367919981 exposed one failure in the new guide-progress migration test
(8,627 other renderer tests passed). Node 26's test Storage adapter exposes values
through `length`/`key()` rather than enumerable object properties. The original
`Object.keys(localStorage)` enumeration therefore missed saved guide progress.
The same failure was reproduced locally with that adapter before changing code.
The implementation now snapshots keys using the standard Storage API. Both the
browser implementation and adapter retain the original rename, deletion,
remote-Bit isolation and destination-preservation assertions. No CI checks or
assertions were disabled.
