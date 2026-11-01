# Hebri

<p align="center">
  <strong>Desktop AI workspaces for people and agents, by Synapsek Labs.</strong>
</p>

<p align="center">
  <a href="https://github.com/Synapsek-Labs/hebri/releases">Downloads</a> ·
  <a href="https://github.com/Synapsek-Labs/hebri/issues">Issues</a> ·
  <a href="https://synapseklabs.org">Synapsek Labs</a>
</p>

Hebri combines a native desktop agent, a separate human Team workspace, managed bots, messaging gateways, browser and computer tools, memory, skills, and remote workspaces. Humans own Team messages and board state; bots can receive a bounded read-only snapshot so their work follows the team without impersonating a teammate or mutating human state.

New installations include local **KEEL memory**, with a separate store for each
profile or Bit. Existing users can opt in and preview a backed-up import of their
curated memories. See the [KEEL setup and migration guide](plugins/memory/keelindex/README.md).

## Install

New to Hebri? Start with the illustrated [setup guide](docs/user-guide/README.md) ([Italiano](docs/user-guide/README.it.md)): connect a model, try your first task, use the browser and pair another computer.

Download the package for your platform from [GitHub Releases](https://github.com/Synapsek-Labs/hebri/releases):

- Windows: `.exe` installer for the normal guided setup, or `.msi` for managed and enterprise deployment.
- Omarchy and other Arch-based Linux: use the AppImage, or install the CLI from source and run `hebri desktop`.
- Debian/Ubuntu: `.deb` or AppImage.
- Fedora/RHEL: `.rpm` or AppImage.
- macOS: `.dmg` or `.zip`, with separate Apple Silicon and Intel builds when published.

Pull-request and branch artifacts are unsigned test builds. Tagged production
releases fail closed unless Synapsek Labs' Windows signing certificate and Apple
Developer ID/notarization credentials are configured; published releases also
include SHA-256 checksums.

### Source install

```bash
git clone https://github.com/Synapsek-Labs/hebri.git
cd hebri
./scripts/install.sh
hebri
```

Windows PowerShell:

```powershell
git clone https://github.com/Synapsek-Labs/hebri.git
Set-Location hebri
.\scripts\install.ps1
hebri
```

The legacy `hermes` command and `HERMES_*` environment variables are retained as compatibility interfaces for existing automations and upstream plugins. New user-facing instructions should use `hebri`.

## Desktop

Launch the desktop app from the installed application menu or run:

```bash
hebri desktop
```

Desktop supports:

- local, remote, SSH, and future Hebri Cloud gateway modes;
- sessions, projects, worktrees, terminals, artifacts, web previews, and computer-use permissions;
- a human Team workspace that remains separate from bot/agent conversations;
- Windows, Linux, Omarchy, and macOS release packages;
- GitHub Release update checks through the official `Synapsek-Labs/hebri` repository.

See [the desktop guide](apps/desktop/README.md) for architecture, development, packaging, and troubleshooting.

## Synapsek accounts and billing

Hebri is designed to use Synapsek accounts as the identity authority and Synapsek's server-side Stripe integration as the billing authority. Native account sign-in is not considered production-ready until the portal exposes and verifies a public-client PKCE/device authorization contract, token refresh and revocation, issuer/JWKS discovery, and a server-owned entitlement endpoint.

The implementation and rollout checklist is in [Synapsek account and billing integration](docs/SYNAPSEK_ACCOUNT_AND_BILLING_INTEGRATION.md). Do not embed Supabase service keys, Stripe secret keys, or webhook secrets in the desktop app.

## Development

```bash
npm install
npm --workspace apps/desktop run typecheck
npm --workspace apps/desktop run lint
npm --workspace apps/desktop run test:desktop:all
```

The Python test entry point is:

```bash
scripts/run_tests.sh
```

## Security

- Report vulnerabilities privately to the Synapsek Labs maintainers before opening a public issue.
- Keep secrets in the operating-system keychain or server-side secret stores; never commit them.
- Treat gateway URLs, OAuth issuers, update feeds, and release artifacts as trust boundaries.
- Diagnostics stay local by default in Hebri. Review redacted output before sharing it.
- Production releases require passing CI, clean dependency/security scans, staged identity and billing tests, and signed/notarized packages when signing is enabled.

## License and attribution

Hebri remains MIT licensed. It is derived from the original MIT-licensed [Hermes Agent](https://github.com/NousResearch/hermes-agent). Required copyright and upstream attribution are preserved in [LICENSE](LICENSE) and [NOTICE](NOTICE); those legal references are intentionally not rebranded.
