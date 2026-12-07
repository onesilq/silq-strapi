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

## Verify the rollout

1. Check that `/_health` returns HTTP 204 and that existing entries and media load.
2. Sign in as a Super Admin, open an unpublished test Article and save two different draft versions. In **History**, compare the versions and try restoring the earlier draft.
3. Save another draft change through the existing MCP connection and verify that History shows the token owner's name.

History starts with writes made after rollout. A restore on a content type that goes live on save changes live content immediately.

## Optional opt-out

Set `REWIND_ENABLED=false` in the staging `.env`, then run `yarn build` and `pm2 restart silq-strapi` again. If the PM2 process has its own setting for this variable, use the same value there. Existing history stays in the database.
