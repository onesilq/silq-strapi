# Deploy Rewind to staging

Rewind is enabled by default for every application collection and single type. Component values and dynamic-zone blocks are captured with the entry that contains them. Super Admins can view and restore snapshots. The existing MCP endpoint, tokens and write permissions carry over.

## Deploy with PM2

From the staging checkout, pull the merged code and use Node 22. Take a database backup before the first deploy, then run:

```sh
yarn install --frozen-lockfile
yarn build
pm2 restart silq-strapi
```

The install adds the Rewind dependency. The build includes the History panel, and Strapi creates the history table on startup. The existing database, uploads and PM2 service configuration carry over.

## Seed history for existing entries

After building the merged code, stop the staging process and take a database backup before running the backfill command.

```sh
pm2 stop silq-strapi
```

For SQLite, copy `.tmp/data.db` into the checkout's `.backup/` directory after a clean shutdown. Use the path configured by `DATABASE_FILENAME` if it differs, and give the copy a dated filename. If a `-wal` or `-journal` file is still present beside the database, use SQLite's `.backup` command to create a consistent copy. Git ignores the backup files in `.backup/`.

Use the same database settings as PM2 for the dry run, which reports how many baselines it would create.

```sh
yarn rewind:baseline
```

If the counts look right, apply the backfill. The shell restarts Strapi when the command exits.

```sh
(
  trap 'pm2 restart silq-strapi' EXIT
  yarn rewind:baseline --apply
)
```

If you stop after the dry run, run `pm2 restart silq-strapi`. The command records baselines directly in Rewind history and skips any entry locale that already has a snapshot. It captures the current draft for Draft & Publish types and the current entry for types that go live on save. If a run is interrupted, rerun it to fill the remaining gaps.

## Verify the rollout

1. Check that `/_health` returns HTTP 204 and that existing entries and media load.
2. Sign in as a Super Admin, open an unpublished test Article and save two different draft versions. In **History**, compare the versions and try restoring the earlier draft.
3. Save another draft change through the existing MCP connection and verify that History shows the token owner's name.

The backfill captures the state at the time it runs. A restore on a content type that goes live on save changes live content immediately.

## Optional opt-out

Set `REWIND_ENABLED=false` in the staging `.env`, then run `yarn build` and `pm2 restart silq-strapi` again. If the PM2 process has its own setting for this variable, use the same value there. Existing history stays in the database.
