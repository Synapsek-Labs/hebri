# KEEL memory in Hebri

Hebri bundles Synapsek KEEL 0.6.1 from commit
`b6d5faff00470b264becedfb4c33c331c9f57d38`. No GitHub credentials,
separate service, model download or extra API key are needed for local recall.
The pinned source, license and file hashes are recorded in `UPSTREAM.json`.

## New and existing profiles

New installations and fresh Bits select `memory.provider: keelindex`.
An existing configuration retains its provider, including built-in-only memory.
Clones retain the source configuration. Installing this version does not import
or rewrite an existing profile's memories.

To opt an existing profile in, use **Advanced → Settings → Memory & Context**
and choose `keelindex`, or run:

```sh
hebri memory setup keelindex
```

Start a new session after changing providers. In-progress sessions keep their
original prompt and provider. Bundled code takes precedence over an older
user-installed plugin with the same name: profiles already using `keelindex`
will use this reviewed version on their next start.

## Import existing curated memory

Stop chats and gateways using the selected profile, then preview:

```sh
hebri keelindex migrate
```

Preview does not change memory or provider settings (normal CLI startup may
create identity/log metadata). It lists additions from the current `memories/MEMORY.md`
and `memories/USER.md`. It never replays historical journals, which can contain
deleted facts without a deletion record. Review its output, then explicitly apply:

```sh
hebri keelindex migrate --apply --writers-stopped
hebri keelindex status
```

Apply first creates and verifies a full ZIP backup under that profile's
`backups/keel-upgrade-<unique-id>.zip`. SQLite snapshots include committed WAL
changes. A failed backup stops import. Backups contain private profile data;
keep them private. Repeating the import does not duplicate the same facts.

For a named Bit, put `-p NAME` before the command, for example
`hebri -p research keelindex migrate`. Only that selected home is imported.
`--writers-stopped` acknowledges that you stopped its writers; it is not an
automatic process stop or an exclusive lock against other agents.

If an older KEEL installation has stale curated mirrors, first preview with
`--reconcile-curated`, then use the same option on apply. Reconciliation retires
only recognized mirrors absent from a currently present curated block. Direct
KEEL facts, absent files and ambiguous legacy journal imports require separate
review. Oversized entries must be split before import; the tool refuses the
whole plan instead of silently losing them.

Facts saved directly through `keel_index_memory` can be removed from recall with
its `forget` action, using the fact's `id` and current recall `seq` as `revision`.
Only a primary agent in the owning profile can do this; a stale revision is
rejected. This retains audit history and is not secure erasure. Mirrored built-in
facts must be removed through the built-in memory tool so both stores agree.

`hebri memory off` returns to built-in-only memory without deleting KEEL data.
Restore a migration backup only with profile writers stopped, using Hebri's
normal backup restore flow. Restore also restores the backed-up configuration;
select the intended provider afterwards.

## What stays local and what is recalled

Each profile has its own `keelindex/entries.sqlite3`. KEEL supplements the
built-in curated blocks with lexical/BM25 fact recall and bounded episode
recall. It is not a semantic search or a long-running job scheduler.
Committed built-in adds, replacements and removals are mirrored with exact
previous-entry provenance. Retired revisions remain audit history but are
excluded from recall; removal is not secure erasure. Child agents cannot write
through KEEL's primary-agent-only save operation.

Alias generation defaults off. Template aliases are local. Explicitly enabling
`plugins.keelindex.alias_mode: model` sends alias-generation input through the
selected profile's configured model provider. Likewise, facts retrieved for a
conversation are included in that conversation's model input; local storage
does not mean cloud inference receives no recalled information.

## Project continuity in Hebri

The Hebri integration now keeps a local `keelindex/continuity.sqlite3` alongside
the fact store. In private interactive chats using KEEL, completed turns save
bounded excerpts of the first request, latest request, assistant report and last
observed task-list response. The initial project request is retained beyond the
recent-session window. A new chat in the **same Bit and working folder** receives
up to 8 KiB of handover, even when its first message is just “continue”. It is
attached to that first user request, never rewritten into a cached system prompt.
No additional model call or automatic task execution is used to create it.

The existing `keel_index_memory` tool also supports `resume` and `checkpoint`.
`resume` returns the current `checkpoint_revision`; `checkpoint` takes that value
as `revision` (0 if no checkpoint exists), plus a `body` of at most 2048 UTF-8 bytes.
The agent should update goal, decisions, constraints, blockers, next steps and
artifact paths when they materially change. Concurrent stale writes are rejected;
the agent must read and reconcile the latest revision. Completed-turn excerpts
never replace an explicit checkpoint. Up to three recent sessions remain separate
reports so concurrent work is not presented as one verified outcome.

This is reference memory, **not proof of success or permission**. The agent must
verify current files/tests and follow the latest user request. Excerpts can omit
details; full transcripts remain in the normal session store and can be searched.
Interrupted turns do not become completed-work reports. A crash before the
background memory writer drains can leave the handover behind the transcript.
Secret patterns and registered vault values are redacted, but arbitrary sensitive
prose cannot be reliably recognized: do not put secrets in project notes.

Bit profiles and working folders are isolated. Renaming/moving a folder does not
silently merge memories. Shared messaging, scheduled jobs and delegated children
cannot access this private project handover. Existing non-KEEL providers remain
unchanged. Set `plugins.keelindex.continuity: false` in the selected profile's
configuration and start a new chat to disable automatic handovers; this does not
delete existing data. Profile backup/restore includes the database. As with fact
recall, retrieved handovers are sent to the chat's selected model provider.

Tests exercise 100 completed turns, 50 successive chats, restarts, profile/folder
isolation, concurrent edits, failed writes and the actual agent HTTP request path
against a scripted local endpoint. They prove lifecycle and transport behavior,
not real-model reasoning quality, universal recall, or token-cost savings.

## Provenance and maintenance

KEEL's code is distributed under the included **GNU AGPL v3** license; the
repository's MIT license does not replace that license. Corresponding source
is shipped here, including the maintenance tools. No runtime fetch from the
private upstream repository is needed.

Hebri patches `__init__.py` to index Unicode words and recall exact text,
including Japanese phrases inside unspaced sentences. Existing records use the
new tokenizer when the in-memory index is built. In `maintenance/keel_admin.py`,
Hebri permits explicitly selected hidden homes such as `.hebri` and `.hermes`.
Implicit multi-profile discovery still excludes hidden directories. `UPSTREAM.json`
records the upstream and bundled hashes for both patches. `cli.py` is Hebri's
profile-scoped wrapper, adding backup-before-apply and writer acknowledgment.
Hebri also adds `continuity.py` and provider hooks for bounded project handovers;
these changes retain KEEL's AGPL license and are identified in the same manifest.

The upstream lifecycle correction fixed stale correction/deletion recall,
target/provenance collisions, read-only previews, portable profile selection,
and unsafe journal replay. Hebri integration tests exercise the real provider
loader, committed memory hooks, restart/profile isolation, backup and import.
The CI matrix runs those tests natively on Windows, macOS and Linux.
