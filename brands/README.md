# Brand files

A brand file gives a server your organisation's colours. They are used in two places:

- the **Campus** course style offers them as accent colours, and new courses start with the default one;
- an admin can **lock** courses to them (Users → Brand), so authors can only pick these colours and the approved font pairs, and only the Campus style.

Without a brand file the server uses a neutral palette (navy, indigo, slate and a few others).

## Use your own

1. Copy [example.json](example.json) to a new file here, for example `brands/my-org.json`, and change it.
2. Point the server at it:
   - Docker: `BRAND_FILE=brands/my-org.json` in `.env`, then `docker compose up -d --build` (the file is built into the image).
   - Node: `BRAND_FILE=brands/my-org.json` in `apps/server/.env`. Relative paths start at the repository root.
   - Cloudflare Workers: put the file's contents, as one line of JSON, in the `BRAND` var in `apps/server/wrangler.jsonc`.
3. Restart the server. If the file has a mistake, the server stops at startup and says what is wrong.

## Format

```json
{
  "name": "Example University",
  "defaultAccent": "#1d3c78",
  "colors": [
    { "hex": "#1d3c78", "group": "primary", "name": { "da": "Universitetsblå", "en": "University blue" } },
    { "hex": "#f59e0b", "group": "secondary", "name": { "da": "Rav", "en": "Amber" } }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `name` | Shown to admins next to the brand lock |
| `colors` | At least one. `hex` is a 6-digit hex code; `group` is `primary` or `secondary` (default `primary`) and only decides where the swatch is shown; `name` is shown in Danish and English |
| `defaultAccent` | The accent of new courses. Must be one of the colours; defaults to the first one |

The accent colour is also used for links and labels on white, so it needs a contrast of 4.5:1. Lighter secondary colours are still allowed: the editor shows them under "Light secondary colours" with a contrast warning, and under the brand lock they are only offered when the admin allows them.
