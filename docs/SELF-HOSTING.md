# Self-hosting Scompose

Scompose is one Node.js server that serves the editor, the landing page and the API, and stores everything in a SQLite database plus a media folder. Pick one of three ways to run it:

| Way | Good for |
| --- | --- |
| [Docker Compose](#docker-compose) | Most servers. One container, data in a Docker volume |
| [Node.js directly](#nodejs-without-docker) | A server where you already run Node apps |
| [Cloudflare Workers](#cloudflare-workers) | No server of your own; needs the Workers Paid plan |

Whichever you choose: there is **no public sign-up**. The first admin is created on the first start, and admins create the other accounts under **Users**.

## Docker Compose

Requires Docker with the Compose plugin.

```bash
git clone https://github.com/jonasster/scompose.git
cd scompose
cp .env.example .env
docker compose pull      # the published image, ghcr.io/jonasster/scompose (amd64 and arm64)
docker compose up -d
docker compose ps        # wait for "healthy"
docker compose logs app  # shows the admin password if you left ADMIN_PASSWORD empty
```

To build the image from your checkout instead (for example with changes of your own), use `docker compose up -d --build`.

The app listens on http://127.0.0.1:3311. Settings are in `.env`:

| Setting | Meaning |
| --- | --- |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The first admin, created when the database is empty. An empty password gives a random one, printed once in the log. Change it in the app afterwards (click your name in the top bar) |
| `COOKIE_SECURE` | `true` once the site is served over HTTPS |
| `BRAND_FILE` | Your colours, see [brands/README.md](../brands/README.md) |
| `SOURCE_URL` | Link to your copy of the source code on the landing page. Empty hides the links |
| `BIND_ADDRESS`, `HOST_PORT` | Where the container is published. The default only allows connections from the same machine |
| `SCOMPOSE_VERSION` | Which published release to run, e.g. `0.1.0`. Empty means `latest`. (`SCOOB_VERSION` and `SCOMPOSER_VERSION`, from earlier names, still work.) See the [changelog](../CHANGELOG.md) |

### HTTPS

Put a reverse proxy in front and set `COOKIE_SECURE=true`. With [Caddy](https://caddyserver.com), which gets certificates by itself:

```
courses.example.org {
    reverse_proxy 127.0.0.1:3311
}
```

Allow large request bodies in your proxy: the editor uploads files of up to 95 MB in one request (bigger files go in parts). Exports are streamed, so turn off response buffering if your proxy has it (for nginx: `proxy_buffering off;` and `client_max_body_size 100m;`).

A tunnel (for example Cloudflare Tunnel) works too, and needs no open ports on your server.

### Update

Back up first (see below), then:

```bash
git pull                 # the compose file and docs
docker compose pull      # the new image (or: docker compose up -d --build, from source)
docker compose up -d
```

What changed in each release is in the [changelog](../CHANGELOG.md).

The site is unavailable for the few seconds the container restarts. Database changes are applied on start.

### Backups

Everything is in the `scompose-data` volume (in Docker: `scomposer_scomposer-data`, the name it got under the first name): `scorm-builder.sqlite` and the `media/` folder. Back up while the app runs with SQLite's own backup, then copy the media:

```bash
docker compose exec app node -e "new (require('better-sqlite3'))('data-live/scorm-builder.sqlite').backup('data-live/backup.sqlite').then(()=>console.log('ok'))"
docker compose cp app:/app/apps/server/data-live/backup.sqlite ./backup.sqlite
docker compose cp app:/app/apps/server/data-live/media ./media-backup
```

To restore: stop the container, put the database (renamed to `scorm-builder.sqlite`) and `media/` back into the volume, delete any `-wal` and `-shm` files, and start it again.

To keep the data in a folder on the host instead of a volume, replace the volume line in `docker-compose.yml` with a bind mount such as `./data:/app/apps/server/data-live`, and create the folder first as a user with uid 1000 (the container runs as that user).

## Node.js without Docker

Requires Node 22 or later and pnpm 10 (`corepack enable`).

```bash
git clone <repository-url> scompose
cd scompose
pnpm install
cp apps/server/.env.example apps/server/.env   # edit it: see the comments in the file
pnpm build
pnpm start
```

The server listens on `HOST` and `PORT` from `apps/server/.env` (default 127.0.0.1:3001) and stores its data in `DATA_DIR` (default `apps/server/data`). Run it under a process manager such as systemd, and put a reverse proxy with HTTPS in front as above.

## Cloudflare Workers

The same server runs as a Cloudflare Worker, with the database in D1 and media in R2. Cloudflare's free plan allows too little CPU time per request for sign-in and export, so this needs the Workers Paid plan.

1. Create the D1 database and the R2 bucket named in `apps/server/wrangler.jsonc` (or change the names there), and add your domain under `routes`.
2. Set the admin account as secrets: `pnpm --filter @scompose/server exec wrangler secret put ADMIN_EMAIL`, and the same for `ADMIN_PASSWORD`.
3. Optional: `SOURCE_URL` and `BRAND` (your brand file as one line of JSON) under `vars`.
4. `pnpm deploy:cf`

Try it locally first with `pnpm dev:cf`.

## Limits

- **Uploads:** up to 2 GB per file. Files over 90 MB are sent in 50 MB parts, which also keeps them under Cloudflare's 100 MB request limit.
- **Sign-in throttling:** 10 failed attempts for one email, or 30 from one address, block sign-in for 15 minutes.
- **One editor at a time:** an edit lock stops two people from overwriting each other's work. Others follow along read-only.
