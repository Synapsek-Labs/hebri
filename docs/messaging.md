# Messaging with Hebri

Open **Settings → Messaging** in Hebri and select the Bit you want the bot to use. Messaging connects that Bit to an external chat service. It does not create a Synapsek subscription or connect an accounting or social-publishing integration.

## Telegram

1. Open the verified [@BotFather](https://t.me/BotFather) in Telegram. Use `/newbot` and follow Telegram's prompts.
2. Copy the bot token into **Bot token** in Hebri. Treat it as a password: do not send it in a chat, screenshot or support report.
3. Add your numeric Telegram user ID to **Allowed Telegram user IDs**. Review every person you allow; a permitted sender can ask the agent to use its tools.
4. Save the settings, enable Telegram and start/restart the messaging gateway when prompted. Open your new bot in Telegram and send a harmless test question.
5. Confirm that the reply comes from the expected Bit. Test an unapproved sender too: it must not receive an agent answer. A pairing request is not approval; approve only people you recognize.

The default installation uses your bot directly. **Hebri does not currently provide a managed Telegram QR-creation service.** The former website URL was not such a service and returned 404. Ordinary installations therefore offer BotFather setup instead of a broken QR button.

For installations whose operator explicitly configures the existing `TELEGRAM_ONBOARDING_URL` integration, QR setup requires a trusted HTTPS pairing service. This is not a service included with a Synapsek plan. The external manager handles the bot credential; it is not a local-only flow. Review that operator before continuing. Telegram documents this trust relationship in its [managed-bot guide](https://core.telegram.org/bots/features#managed-bots). A pairing is bound to its originating Bit, and the displayed QR must open Telegram's managed-bot creation page.

## Other messaging options

The catalog describes adapters, not a certification that every service has been connected and tested on your machine. Provider approval, permissions, compatible dependencies and sometimes a separately operated bridge are required. Use the vendor setup link displayed by Hebri, keep access narrow, and qualify each connection before relying on it.

| Connection | What you supply / operate |
| --- | --- |
| Discord | Your Discord application and bot token; appropriate intents and allowed users/roles. Do not grant Administrator merely for setup. |
| Slack | Your workspace app, bot token and app-level token for [Socket Mode](https://docs.slack.dev/apis/events-api/using-socket-mode/); approved member access. |
| Telegram | Your BotFather bot token and allowed numeric user IDs. |
| Mattermost, Matrix | Your server/account and configured access policy; qualify encryption and room permissions separately. |
| Signal | A separately operated signal-cli bridge and linked account. |
| WhatsApp | The bundled linked-device bridge; review its QR and session access. This differs from Meta's Cloud API. |
| WhatsApp Cloud | Your Meta business application, verified webhook and Cloud API credentials. |
| Email | A dedicated IMAP/SMTP mailbox and provider-supported authentication. Avoid giving a bot access to a personal inbox unnecessarily. |
| SMS | Your Twilio account, number and secured callback configuration. |
| Home Assistant | Your Home Assistant endpoint and token; review which home actions are exposed. |
| DingTalk, Feishu/Lark, Google Chat, Teams | A provider-owned app/bot, organizational consent and the required event/webhook configuration. |
| WeCom, WeCom callback, Weixin, QQ, Yuanbao | Provider-specific application or linking flow. Some inherited provider handoffs still use vendor-defined `source=hermes` parameters; these are not Synapsek-managed onboarding and need separate qualification. |
| BlueBubbles, Photon | Your supported iMessage bridge/service; it can access messages entrusted to it. |
| IRC, LINE, ntfy, SimpleX, Raft | The service/account or daemon documented by its adapter. Public topics and rooms must not be used for credentials or sign-in codes. |
| API server, webhook, Microsoft Graph webhook | Explicitly configured authenticated ingress. Do not expose a local endpoint publicly without its required authentication and signature checks. |
| Relay | A separately configured relay endpoint and credentials. The optional inherited Nous provisioning path is not a Synapsek-managed relay. |
| A2A, Buzz | Agent-to-agent or relay integrations with their own peer identities and access policy. These are not ordinary consumer chat accounts; qualify them separately. |

## Accounts, credentials and privacy

The messaging service transports messages; the Bit's selected model connection performs inference. Selecting Synapsek, your own provider or a local model is a separate choice. `/login` directs ordinary Hebri users to **Settings → Billing → Synapsek account**; it does not silently promote an unrelated Nous identity. Explicitly selected Nous configurations retain their existing provider-specific flow. Relay provisioning likewise requires relay/identity-provider configuration, or an explicitly selected Nous provider before using Nous credentials.

Manual bot settings are stored in the selected Hebri profile's `.env`/configuration. Secret fields are masked in the settings response, but these files are not a promise of encrypted-at-rest storage: protect the OS account and backups. A remote Hebri gateway stores configuration on that gateway's host. Messages necessarily reach the selected messaging service and, when used, the selected model provider.

Do not enable allow-all access as a workaround. Keep group permissions and the approval of powerful tools narrow. Disconnecting or disabling an adapter does not necessarily revoke the credential at its provider; revoke it there if access must end or a token has leaked.

Some internal names (`hermes_cli`, legacy environment variables, protocol identifiers) remain for compatibility. They do not by themselves establish a connection to Hermes or Nous. Upstream MIT attribution and other third-party license notices remain intact.

## Troubleshooting and qualification

“Configured” means settings exist; “running” means the local gateway reports running. Neither proves a successful end-to-end provider exchange. Test connect, a harmless reply, unauthorized-sender rejection, restart, disconnect and reconnect for every service you enable. Confirm the intended Bit and model, and check that token values never appear in logs or replies.

For Telegram's former QR 404, use the BotFather route above; do not redirect it to an unrelated upstream account service. Report reproducible issues at [Synapsek-Labs/hebri](https://github.com/Synapsek-Labs/hebri/issues), without credentials or private message contents.
