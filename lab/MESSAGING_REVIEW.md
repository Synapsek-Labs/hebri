# Hebri messaging review — 30 November 2026

Base: PR #84 head `6919828c7cc1d62fd3503412112a23d340568a2e`. Scope: the attached Telegram QR 404 report, the 33-entry messaging catalog, setup surfaces and inherited account/relay handoffs. This is a review candidate, not a public release or certification of every vendor.

## Confirmed findings and changes

1. **The default Telegram QR endpoint is not a service.** Both Desktop/dashboard and terminal clients used `https://synapseklabs.org/v1/telegram/pairings`. A read-only request returned HTTP 404 with HTML. The marketing hostname cannot replace the missing pairing backend. Both clients now default to no service; Desktop, dashboard and both terminal setup paths offer BotFather setup. An existing explicit HTTPS integration remains supported.
2. **Managed QR is an external credential-handling flow.** Prior copy claimed credentials stayed only in the installation. Telegram's manager can retrieve/manage the created bot credential. All Desktop translations and dashboard copy now disclose the external service; it is not labelled recommended. URL validation is shared, redirects remain disabled, malformed JSON cannot escape as a decoder error, and the QR comes from the validated Telegram managed-bot link rather than an independent service-supplied payload.
3. **QR pairing had no profile ownership.** Start, status, apply and cancel now bind a pending pairing to the resolved profile home. Another Bit cannot consume or delete it. A changed service URL cannot receive the previous service's poll token. The CLI also pins the polling origin and escapes pairing IDs.
4. **Manual Desktop Save could implicitly enable a connection.** Reproduced in actual Electron Lab: saving the first token made the toggle enabled through the inherited configured-means-enabled fallback. Save now sends the existing toggle state explicitly. The web dashboard's separately labelled “Save & enable” remains explicit, as does managed QR's “Save and restart”.
5. **Generic messaging `/login` entered the inherited Nous flow.** That flow already had its own guest-state prerequisites; this was not proof that every new Hebri installation contacted Nous. The generic command now checks the selected provider before reading/promoting a Nous identity. Ordinary users get Hebri/Synapsek settings guidance. Explicit Nous provider choices retain their path.
6. **An explicitly configured relay could fall back to Nous identity.** Without relay-specific credentials or an identity provider, provisioning used the Nous token resolver. This fallback now additionally requires the explicitly selected Nous provider. Relay is not enabled by default. Its media user agent now identifies Hebri and the canonical repository.
7. **Help branding was incomplete.** Catalog descriptions now name Hebri. Nonexistent Synapsek messaging-documentation URLs and the old GitHub owner have been replaced with the canonical repository guide. Compatibility imports/environment names and upstream license/security references remain; those strings alone are not network connections. Legacy generated Telegram usernames use `hebri_`; managed-link generation has no implicit Hermes manager bot.

## Validation

- **34 Python tests passed** (messaging suite plus provider-endpoint isolation). Real imports, real route handlers and temporary profile writers; vendor HTTP and gateway restart are substituted. Includes default no-network QR, unsafe configuration refusal, 404/HTML/non-object JSON, no redirect, Telegram-only QR, profile A → B → A, forbidden cross-profile apply/cancel, poll-origin changes, redaction, invalid-key rejection without partial deletion, terminal manual fallback, relay/provider selection and HTTP authentication.
- Default sender-denial and explicit user grants passed for Telegram, Discord, Slack, Signal, WhatsApp, Matrix and email at the shared gateway authorization boundary. This is not equivalent to live transport qualification of seven providers.
- **19 UI tests passed**, including both absent/false QR capability and saving credentials while preserving enabled/disabled state.
- Desktop TypeScript, changed-production-file ESLint, web TypeScript, desktop build and the compatibility-pointer check passed.
- **Actual Windows Electron Lab passed** against the real isolated Python backend: navigated Settings → Messaging → Telegram, displayed manual fallback, saved a synthetic token/allowlist, verified the actual file and masked field, preserved Disabled, and rendered at 1280/640 window widths without document overflow. Zero model requests. No real bot, installed profile or production credential was used.
- PR #84's existing quality/security/unsigned platform checks passed at `6919828`; that evidence does not substitute for CI/review of this additional candidate.

Evidence directory: `E:\Dev\synapsek\.tmp\hebri-messaging-evidence-20261130`. Tests live in `tests/hermes_cli/test_hebri_messaging_setup.py`, Desktop messaging/link tests and `apps/desktop/e2e/lab-messaging-setup.spec.ts`.

## Dependency currency and remaining qualification

Public PyPI release/advisory metadata was checked on 30 November 2026 for seven principal libraries:

| Library | Repository pin | Latest returned by PyPI |
| --- | --- | --- |
| python-telegram-bot | 22.8 | 22.8 |
| discord.py | 2.7.1 | 2.7.1 |
| slack-bolt | 1.30.0 | 1.30.0 |
| slack-sdk | 3.44.1 | 3.48.0 |
| aiohttp | 3.14.4 | 3.14.5 |
| websockets | 15.0.1 | 17.4 |
| mautrix | 0.21.1 | 0.21.2 |

PyPI returned no listed vulnerabilities for those seven pinned versions. This is **not** a full transitive dependency audit or a guarantee that no vulnerability exists. No dependency pins/locks were changed in this targeted fix. The newer SDKs, especially the websockets major upgrade, require their own adapter compatibility and release qualification.

WeCom and QQ still contain vendor-owned onboarding URLs with `source=hermes`. These are vendor protocol/registration parameters, not upstream Hermes hostnames; inventing `source=hebri` would not establish a working integration. They remain explicitly unqualified until their provider registration/attribution can be verified. The upstream Telegram security-advisory and Home Assistant issue references are retained as historical references.

All 33 entries were inventoried; no live connect/read/reply/disconnect/reconnect campaign was run across them. Generic “configured” status is not proof of a working provider connection. Manual `.env` storage is not encrypted-at-rest storage. A production Synapsek managed-bot QR service was not created. Signed Windows/macOS/Linux release qualification, real vendor accounts, group/webhook edge cases and provider approvals remain separate gates. Do not market this as “100% safe” or “all messaging integrations fully qualified”.

References: [Telegram BotFather and managed bots](https://core.telegram.org/bots/features), [managed-bot ownership/manager capabilities](https://core.telegram.org/api/bots/managed-bots), [Slack Socket Mode](https://docs.slack.dev/apis/events-api/using-socket-mode/), [PyPI JSON API](https://docs.pypi.org/api/json/).
