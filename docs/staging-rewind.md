# Deploy Rewind to staging

The Rewind image records history for every application collection and single type, including future types. Strapi users, roles, plugin records and media file bytes sit outside that scope. Capture starts after deployment and covers create, edit, clone, publish, unpublish and discard-draft actions. Super Admins can view, compare and restore snapshots from an admin session. The existing `/mcp` URL, token and write permissions carry over.

Component values, including nested components and dynamic-zone blocks, are captured and restored through the entry that contains them. Component schema definitions live in Git.

## 1. Identify the running service and take a backup

On the staging host, locate the running Strapi service and note its current image and mounts. From the directory that manages the deployment, use its existing Compose files, service name or container launch command. Set `CONTAINER` to the running container name, then give its exact current image a local rollback tag.

```sh
docker ps --format '{{.Names}}\t{{.Image}}'
docker inspect --format 'Image={{.Config.Image}} ImageID={{.Image}} Mounts={{json .Mounts}}' "$CONTAINER"
docker image tag "$(docker inspect --format '{{.Image}}' "$CONTAINER")" silq-strapi:pre-rewind-rollback
```

Take a current database backup and back up the Media Library using the deployment's existing backup method. This project defaults to SQLite at `/app/.tmp/data.db` and local uploads at `/app/public/uploads` in Docker. Confirm the actual paths and mounts. If the data lives only in the container, stop Strapi, copy the data to persistent storage and mount it at the original paths when you start the replacement. Preserve file ownership so the Strapi process can write to both mounts. Keep the original environment and volumes so passwords, API tokens, documents and uploads carry over. If staging and production clients share this CMS, the restart affects both.

## 2. Get the Rewind image

After merge, look up the merge commit SHA and use the `<merge-sha>-rewind` tag from the **Build and Push to ECR** job. The standard SHA tag and `latest` both use the standard admin bundle. Set `IMAGE` to the published Rewind URI and pull it with the host's existing ECR login.

```sh
docker pull "$IMAGE"
```

If Actions cannot publish to ECR, build the same variant on the host from a checkout with access to the merged commit. Set `COMMIT` to that SHA first. Building from `git archive` passes only tracked files to Docker.

```sh
git fetch origin main
IMAGE="silq-strapi:${COMMIT}-rewind"
git archive "$COMMIT" | docker build --build-arg REWIND_ENABLED=true -t "$IMAGE" -
```

The Rewind image sets `REWIND_ENABLED=true` for the admin build and server. Check the existing service configuration for an override that sets it to `false`.

## 3. Replace the existing service and smoke-test it

Update the existing service's image to `$IMAGE`. Retain its volumes, environment, port and proxy configuration. For Compose, set `SERVICE` to the existing service name and run this from the existing deployment directory after editing the image reference.

```sh
docker compose up -d --no-deps --pull never "$SERVICE"
docker compose logs --tail 100 "$SERVICE"
```

If the host runs Strapi directly from a checkout, use Node 22 and run `yarn install --frozen-lockfile`. Set `REWIND_ENABLED=true` for `yarn build` and in the existing process manager's environment before restarting Strapi.

1. Check `/_health` through the existing URL. It should return HTTP 204. Confirm the expected content and media still load.
2. Sign in as a Super Admin, open an unpublished test Article and save a title change. Refresh **History** after the save. Compare the two versions and restore the earlier one to the draft. For content types that go live on save, restoring immediately replaces live values.
3. Use the existing MCP connection to make a draft edit on the same test Article. Verify that it appears in History with the token owner's name. Use `?status=draft` if testing via REST.

## Roll back

Reapply the saved `silq-strapi:pre-rewind-rollback` image and the previous environment with the same database and uploads. Only restore backups if recovering data is necessary, since that can overwrite writes made after the backup. To keep the new deployment version while disabling Rewind, use the standard image for the same merge SHA and remove any enabled override. Use the admin bundle and server from the same variant.
